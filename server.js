/* Toerist in eigen land: server.
   Geen pakketten nodig, alleen Node 22.13 of nieuwer (SQLite zit in Node zelf).

   POORT          poort, standaard 8080
   ADRES          luisteradres, standaard 127.0.0.1 (in Docker 0.0.0.0)
   DATA           map voor de database, standaard ./data
   SITE           het adres van je site, bijv. https://toerist.voorbeeld.nl (verplicht achter HTTPS)
   PROXY          1 als er een proxy (Caddy, nginx) voor staat, zodat bezoekersadressen kloppen
   BEHEERDER      naam en e-mailadres voor de privacypagina
   REGISTREREN    open (standaard), dicht, of een zelfgekozen uitnodigingscode
   GASTEN         1 of 0: mag iemand zonder account zijn kaart in een sessie bewaren. Standaard 1 als registreren open is
   UMAMI_URL      adres van het script van je eigen Umami, bijv. https://stats.voorbeeld.nl/script.js. Leeg: geen statistieken
   UMAMI_ID       de website-id uit Umami */
"use strict";
process.removeAllListeners("warning");
process.on("warning", w => { if (w.name !== "ExperimentalWarning") console.warn(w.message); });
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto"), { promisify } = require("node:util");
const { DatabaseSync, backup } = require("node:sqlite");
const env = process.env, POORT = +(env.POORT || 8080), ADRES = env.ADRES || "127.0.0.1", DATA = path.resolve(env.DATA || path.join(__dirname, "data"));
const SITE = (env.SITE || `http://localhost:${POORT}`).replace(/\/+$/, ""), VEILIG = SITE.startsWith("https://"), PROXY = env.PROXY === "1", REG = env.REGISTREREN || "open", GASTEN = env.GASTEN ? env.GASTEN === "1" : REG === "open";
const PUB = path.join(__dirname, "publiek"), KOEK = VEILIG ? "__Host-sessie" : "sessie", DAG = 86400000, SESSIE = 180 * DAG;

/* ---------- database ---------- */
fs.mkdirSync(DATA, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(path.join(DATA, "toerist.db"));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000; PRAGMA synchronous=NORMAL;
CREATE TABLE IF NOT EXISTS gebruiker (id INTEGER PRIMARY KEY, naam TEXT NOT NULL UNIQUE, wachtwoord TEXT NOT NULL, herstel TEXT NOT NULL,
  profiel TEXT NOT NULL DEFAULT '{}', deelcode TEXT UNIQUE, versie INTEGER NOT NULL DEFAULT 0, gemaakt INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessie (sleutel TEXT PRIMARY KEY, gebruiker INTEGER NOT NULL REFERENCES gebruiker ON DELETE CASCADE, verloopt INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS gemeente (gebruiker INTEGER NOT NULL REFERENCES gebruiker ON DELETE CASCADE, id TEXT NOT NULL,
  status TEXT NOT NULL, plaatsen TEXT NOT NULL, bezoeken TEXT NOT NULL, gewijzigd INTEGER NOT NULL, PRIMARY KEY (gebruiker, id)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS vriend (a INTEGER NOT NULL REFERENCES gebruiker ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES gebruiker ON DELETE CASCADE,
  sinds INTEGER NOT NULL, PRIMARY KEY (a, b), CHECK (a < b)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS vriend_b ON vriend(b); CREATE INDEX IF NOT EXISTS sessie_g ON sessie(gebruiker);`);
db.exec(`CREATE TABLE IF NOT EXISTS samenkaart (id TEXT PRIMARY KEY, naam TEXT NOT NULL, code TEXT UNIQUE, versie INTEGER NOT NULL DEFAULT 0, gemaakt INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS samenlid (kaart TEXT NOT NULL REFERENCES samenkaart ON DELETE CASCADE, gebruiker INTEGER NOT NULL REFERENCES gebruiker ON DELETE CASCADE, sinds INTEGER NOT NULL, PRIMARY KEY (kaart, gebruiker)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS samengemeente (kaart TEXT NOT NULL REFERENCES samenkaart ON DELETE CASCADE, id TEXT NOT NULL, status TEXT NOT NULL, plaatsen TEXT NOT NULL, bezoeken TEXT NOT NULL, gewijzigd INTEGER NOT NULL,
  door INTEGER REFERENCES gebruiker ON DELETE SET NULL, PRIMARY KEY (kaart, id)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS uitnodiging (code TEXT PRIMARY KEY, van INTEGER NOT NULL REFERENCES gebruiker ON DELETE CASCADE, voor TEXT NOT NULL, gemaakt INTEGER NOT NULL, geopend INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS uitnodiging_v ON uitnodiging(van); CREATE INDEX IF NOT EXISTS samenlid_g ON samenlid(gebruiker); CREATE INDEX IF NOT EXISTS samengemeente_d ON samengemeente(door);`);
/* kolommen die er later bij kwamen */
for (const [t, k, d] of [["gebruiker", "gast", "INTEGER NOT NULL DEFAULT 0"], ["gebruiker", "gezien", "INTEGER NOT NULL DEFAULT 0"], ...["gemeente", "samengemeente"].flatMap(t => [[t, "ingevoerd", "TEXT NOT NULL DEFAULT ''"], [t, "eerder", "INTEGER NOT NULL DEFAULT 0"], [t, "gezien", "TEXT NOT NULL DEFAULT '[]'"], [t, "v", "INTEGER NOT NULL DEFAULT 1"]])])
  if (!db.prepare(`PRAGMA table_info(${t})`).all().some(x => x.name === k)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${k} ${d}`);
const q = new Map(), sql = s => q.get(s) || q.set(s, db.prepare(s)).get(s);
const een = (s, ...a) => sql(s).get(...a), alle = (s, ...a) => sql(s).all(...a), doe = (s, ...a) => sql(s).run(...a);
const samen = fn => { db.exec("BEGIN IMMEDIATE"); try { const r = fn(); db.exec("COMMIT"); return r; } catch (x) { db.exec("ROLLBACK"); throw x; } };

/* ---------- wachtwoorden en codes ---------- */
const scrypt = promisify(crypto.scrypt), OPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
let bezig = 0; const rij = [];
async function reken(ww, zout) {       // hooguit vier tegelijk, elke berekening kost 32 MB
  if (bezig >= 4) { if (rij.length > 50) throw fout(503, "Het is even druk, probeer het zo opnieuw."); await new Promise(r => rij.push(r)); }
  bezig++; try { return await scrypt(ww.normalize("NFKC"), zout, 32, OPT); } finally { bezig--; rij.shift()?.(); }
}
const versleutel = async ww => { const z = crypto.randomBytes(16); return z.toString("hex") + ":" + (await reken(ww, z)).toString("hex"); };
const NEP = "00".repeat(16) + ":" + "00".repeat(32);
async function klopt(ww, op) { const [z, h] = (op || NEP).split(":"); return crypto.timingSafeEqual(await reken(ww, Buffer.from(z, "hex")), Buffer.from(h, "hex")) && !!op; }
const hash = s => crypto.createHash("sha256").update(s).digest("hex");
const LET = "abcdefghjkmnpqrstuvwxyz23456789";
const code = n => Array.from({ length: n }, () => LET[crypto.randomInt(LET.length)]).join("");
const herstelcode = () => [5, 5, 5, 5].map(code).join("-");
const schoonHerstel = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

/* ---------- invoer nakijken ---------- */
const GEM = new Map(JSON.parse(fs.readFileSync(path.join(PUB, "gemeenten.json"), "utf8")).map(g => [g.id, g.n]));
const tekst = (v, n) => typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, n) : "";
const datum = v => typeof v === "string" && /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/.test(v) ? v : "";
/* highlights: "g:sleutel" is gezien, "w:sleutel" is bewaard. Staat iets er dubbel in, dan wint gezien */
const schoonH = h => { const m = new Map(); for (const x of (Array.isArray(h) ? h : []).slice(0, 200)) if (typeof x === "string" && /^[gw]:[a-z0-9-]{1,60}$/.test(x)) { const k = x.slice(2); if (m.get(k) !== "g") m.set(k, x[0]); } return [...m].slice(0, 60).map(([k, v]) => v + ":" + k); };
function schoon(r) {
  if (!r || typeof r !== "object") return null;
  return { s: r.s === "g" || r.s === "w" ? r.s : "", p: [...new Set((Array.isArray(r.p) ? r.p : []).slice(0, 300).map(x => tekst(x, 80)).filter(Boolean))],
    b: (Array.isArray(r.b) ? r.b : []).slice(0, 1000).filter(b => b && typeof b === "object").map(b => ({ i: tekst(b.i, 20) || code(8), p: tekst(b.p, 80), d: datum(b.d), t: tekst(b.t, 2000) })),
    t: r.s === "g" && datum(r.t).length === 10 ? r.t : "", e: r.s === "g" && r.e === true, h: schoonH(r.h) };
}
const unie = (a, b) => ({ s: a.s === "g" || b.s === "g" ? "g" : a.s || b.s, p: [...new Set([...a.p, ...b.p])], b: [...a.b.filter(x => !b.b.some(y => y.i === x.i)), ...b.b], t: [a.t, b.t].filter(Boolean).sort()[0] || "", e: !!(a.t && a.e || b.t && b.e), h: schoonH([...a.h, ...b.h]) });
function schoonProfiel(p) {
  const uit = { naam: tekst(p?.naam, 40).trim(), klaar: p?.klaar === true, thuis: null, sinds: datum(p?.sinds) };
  if (p?.thuis && GEM.has(p.thuis.g)) uit.thuis = { n: tekst(p.thuis.n, 80), g: p.thuis.g };
  return uit;
}

/* ---------- gegevens lezen ---------- */
const uitRij = r => ({ s: r.status, p: JSON.parse(r.plaatsen), b: JSON.parse(r.bezoeken), t: r.ingevoerd, e: !!r.eerder, h: JSON.parse(r.gezien), v: r.v });
const stand = id => Object.fromEntries(alle("SELECT * FROM gemeente WHERE gebruiker=?", id).map(r => [r.id, uitRij(r)]));
const KOL = "status, plaatsen, bezoeken, gewijzigd, ingevoerd, eerder, gezien, v";
/* Schrijft gemeenten weg. Kent de afzender niet de laatste versie, dan worden beide samengevoegd in plaats van overschreven. */
function schrijf(lijst, eig, kaart, door) {
  const T = kaart ? "samengemeente" : "gemeente", K = kaart ? "kaart" : "gebruiker", E = kaart || eig, v = {}, samengevoegd = {}; let nieuw = Date.now();
  for (const [id, r0] of lijst) {
    if (!GEM.has(id)) continue; let r = schoon(r0); if (!r) continue; const oud = een(`SELECT * FROM ${T} WHERE ${K}=? AND id=?`, E, id);
    if (oud && r0.v !== undefined && r0.v !== oud.v) { r = unie(uitRij(oud), r); samengevoegd[id] = r; }
    if (!r.s && !r.p.length && !r.b.length) { if (oud) doe(`DELETE FROM ${T} WHERE ${K}=? AND id=?`, E, id); v[id] = 0; continue; }
    nieuw = Math.max(nieuw, (oud?.v || 0) + 1); v[id] = nieuw; const w = [r.s, JSON.stringify(r.p), JSON.stringify(r.b), Date.now(), r.t, r.e ? 1 : 0, JSON.stringify(r.h), nieuw];
    if (JSON.stringify([w[1], w[2]]).length > 400000) throw fout(413, "Bij deze gemeente staat te veel tekst.");
    if (oud) doe(`UPDATE ${T} SET status=?, plaatsen=?, bezoeken=?, gewijzigd=?, ingevoerd=?, eerder=?, gezien=?, v=?${kaart && oud.status !== r.s ? ", door=?" : ""} WHERE ${K}=? AND id=?`, ...w, ...(kaart && oud.status !== r.s ? [door] : []), E, id);
    else doe(`INSERT INTO ${T} (${KOL}, ${K}, id${kaart ? ", door" : ""}) VALUES (?,?,?,?,?,?,?,?,?,?${kaart ? ",?" : ""})`, ...w, E, id, ...(kaart ? [door] : []));
  }
  return { v, samengevoegd };
}
const naamVan = u => JSON.parse(u.profiel).naam || (u.gast ? "Een gast" : u.naam);
/* wat een ander te zien krijgt: nooit welke plaatsen, datums, notities of de woonplaats */
function openbaar(u, id) {
  const r = alle("SELECT id, status, json_array_length(plaatsen) n FROM gemeente WHERE gebruiker=?", u.id);
  return { id, naam: naamVan(u), g: r.filter(x => x.status === "g").map(x => x.id), w: r.filter(x => x.status === "w").map(x => x.id), n: r.reduce((t, x) => t + x.n, 0) };
}
const vrienden = id => alle("SELECT u.* FROM vriend v JOIN gebruiker u ON u.id = CASE WHEN v.a=?1 THEN v.b ELSE v.a END WHERE v.a=?1 OR v.b=?1 LIMIT 200", id).map(u => openbaar(u, "v" + u.id));
const merk = id => alle("SELECT u.id, u.versie FROM vriend v JOIN gebruiker u ON u.id = CASE WHEN v.a=?1 THEN v.b ELSE v.a END WHERE v.a=?1 OR v.b=?1", id).map(x => x.id + "." + x.versie).join();
const leden = k => alle("SELECT u.* FROM samenlid l JOIN gebruiker u ON u.id=l.gebruiker WHERE l.kaart=? ORDER BY l.sinds, u.id", k);
const kaartenVan = id => alle("SELECT k.* FROM samenlid l JOIN samenkaart k ON k.id=l.kaart WHERE l.gebruiker=? ORDER BY k.gemaakt", id).map(k => ({ id: k.id, naam: k.naam, leden: leden(k.id).map(naamVan), n: een("SELECT count(*) n FROM samengemeente WHERE kaart=? AND status='g'", k.id).n, versie: k.versie }));
const genodigd = id => alle("SELECT code, voor, geopend FROM uitnodiging WHERE van=? ORDER BY gemaakt", id).map(x => ({ ...x, geopend: !!x.geopend }));
const ik = u => { const samen = kaartenVan(u.id), wacht = genodigd(u.id), uit = { in: true, id: "v" + u.id, gast: !!u.gast, naam: u.gast ? "" : u.naam, registreren: SOORT, profiel: JSON.parse(u.profiel), deelcode: u.deelcode, g: stand(u.id), vrienden: vrienden(u.id), wacht, samen };
  return { ...uit, merk: hash(u.versie + "|" + (u.deelcode || "") + "|" + merk(u.id) + JSON.stringify([samen, wacht])).slice(0, 16) }; };
const SOORT = REG === "open" ? "open" : REG === "dicht" ? "dicht" : "code";
/* ---------- live: open verbindingen krijgen een seintje, de pagina haalt dan zelf de nieuwe stand op ---------- */
const lijnen = new Set();
const sein = (ids, behalve) => { const s = new Set(ids); for (const l of lijnen) if (s.has(l.u) && l.klant !== behalve) l.res.write("data: nieuw\n\n"); };
const kring = id => [id, ...alle("SELECT CASE WHEN a=?1 THEN b ELSE a END x FROM vriend WHERE a=?1 OR b=?1", id).map(x => x.x), ...alle("SELECT DISTINCT m.gebruiker x FROM samenlid l JOIN samenlid m ON m.kaart=l.kaart WHERE l.gebruiker=?", id).map(x => x.x)];
const ledenIds = k => alle("SELECT gebruiker x FROM samenlid WHERE kaart=?", k).map(x => x.x);
const isLid = (k, u) => typeof k === "string" && een("SELECT k.* FROM samenlid l JOIN samenkaart k ON k.id=l.kaart WHERE l.kaart=? AND l.gebruiker=?", k, u) || null;
const lidVan = (k, u) => { const x = isLid(k, u.id); if (!x) throw fout(404, "Deze gedeelde kaart is er niet meer, of je bent geen lid."); return x; };
function open(req, res, u, url) {
  const eigen = [...lijnen].filter(l => l.u === u.id); if (eigen.length >= 12) eigen[0].res.end();
  const k = url.searchParams.get("kaart"), l = { u: u.id, res, klant: (url.searchParams.get("k") || "").slice(0, 20), kaart: k && isLid(k, u.id) ? k : null };
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Accel-Buffering": "no", Connection: "keep-alive" }); res.write("retry: 4000\n\n"); lijnen.add(l);
  if (l.kaart) sein(ledenIds(l.kaart), l.klant); const dicht = () => { if (lijnen.delete(l) && l.kaart) try { sein(ledenIds(l.kaart), l.klant); } catch {} }; res.on("close", dicht); res.on("error", dicht);
}
const gebruiker = id => een("SELECT * FROM gebruiker WHERE id=?", id);

/* ---------- verzoeken ---------- */
class Fout extends Error { constructor(st, t) { super(t); this.st = st; } }
const fout = (st, t) => new Fout(st, t);
const tellers = new Map();
function rem(sleutel, max, ms) {       // te vaak proberen afremmen
  const nu = Date.now(), t = tellers.get(sleutel); if (tellers.size > 200000) tellers.clear(); if (!t || t.tot < nu) { tellers.set(sleutel, { n: 1, tot: nu + ms }); return; }
  if (++t.n > max) throw fout(429, "Te veel pogingen. Wacht even en probeer het dan opnieuw.");
}
const adres = req => PROXY ? (req.headers["x-forwarded-for"] || "").split(",").at(-1).trim() || req.socket.remoteAddress : req.socket.remoteAddress;
const koek = req => (req.headers.cookie || "").split(/;\s*/).find(c => c.startsWith(KOEK + "="))?.slice(KOEK.length + 1);
function wie(req) {
  const k = koek(req); if (!k) return null; const s = een("SELECT * FROM sessie WHERE sleutel=?", hash(k)); if (!s) return null;
  if (s.verloopt < Date.now()) { doe("DELETE FROM sessie WHERE sleutel=?", s.sleutel); return null; }
  return { ...gebruiker(s.gebruiker), sessie: s.sleutel, verloopt: s.verloopt, koek: k };
}
const zetKoek = (res, w, ms) => res.setHeader("Set-Cookie", `${KOEK}=${w}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ms / 1000)}${VEILIG ? "; Secure" : ""}`);
function logIn(res, id) { const k = crypto.randomBytes(32).toString("base64url"); doe("INSERT INTO sessie VALUES (?,?,?)", hash(k), id, Date.now() + SESSIE); zetKoek(res, k, SESSIE); }
function lijf(req, max) {
  if (!(req.headers["content-type"] || "").startsWith("application/json")) throw fout(415, "Onverwacht verzoek.");
  return new Promise((ja, nee) => { let n = 0; const d = [];
    req.on("data", c => { n += c.length; if (n > max) { nee(fout(413, "Dit is te veel in één keer.")); req.pause(); } else d.push(c); });
    req.on("end", () => { try { const j = JSON.parse(Buffer.concat(d).toString("utf8")); if (!j || typeof j !== "object" || Array.isArray(j)) throw 0; ja(j); } catch { nee(fout(400, "Onleesbaar verzoek.")); } }); req.on("error", nee); });
}
const keurWw = w => { if (typeof w !== "string" || w.length < 10) throw fout(400, "Kies een wachtwoord van minstens 10 tekens."); if (w.length > 200) throw fout(400, "Dat wachtwoord is te lang."); return w; };
const loginNaam = n => typeof n === "string" ? n.trim().toLowerCase() : "";
const kort = w => typeof w === "string" ? w.slice(0, 200) : "";
/* wie de site blijft gebruiken blijft ingelogd, ook als gast */
function verleng(res, u) { const nu = Date.now(); if (u.verloopt - nu < SESSIE - DAG) { doe("UPDATE sessie SET verloopt=? WHERE sleutel=?", nu + SESSIE, u.sessie); zetKoek(res, u.koek, SESSIE); } if (nu - u.gezien > DAG) doe("UPDATE gebruiker SET gezien=? WHERE id=?", nu, u.id); }
/* een gast die inlogt neemt kaart, reisgenoten en gedeelde kaarten mee naar het account */
function neemMee(gast, naar) {
  if (!gast?.gast || gast.id === naar) return false; const g = stand(gast.id);
  schrijf(Object.entries(g).map(([i, x]) => [i, { ...x, v: 0 }]), naar);
  for (const v of alle("SELECT * FROM vriend WHERE a=?1 OR b=?1", gast.id)) { const x = v.a === gast.id ? v.b : v.a; if (x !== naar) doe("INSERT OR IGNORE INTO vriend VALUES (?,?,?)", Math.min(x, naar), Math.max(x, naar), v.sinds); }
  doe("INSERT OR IGNORE INTO samenlid SELECT kaart, ?, sinds FROM samenlid WHERE gebruiker=?", naar, gast.id); doe("UPDATE samengemeente SET door=? WHERE door=?", naar, gast.id); doe("UPDATE uitnodiging SET van=? WHERE van=?", naar, gast.id);
  doe("DELETE FROM gebruiker WHERE id=?", gast.id); optel(naar); return Object.keys(g).length > 0;
}
const optel = id => doe("UPDATE gebruiker SET versie=versie+1 WHERE id=?", id);
const nodig = u => { if (!u) throw fout(401, "Log eerst in."); return u; };
const uitnodiging = c => { const k = /^[a-z0-9]{12}$/.test(c || "") && een("SELECT * FROM samenkaart WHERE code=?", c); if (!k) throw fout(404, "Deze uitnodiging werkt niet meer. Vraag om een nieuwe."); return k; };
function voegLid(k, g) { if (een("SELECT count(*) n FROM samenlid WHERE kaart=?", k).n >= 30) throw fout(400, "Er kunnen hooguit 30 mensen in een gedeelde kaart."); doe("INSERT OR IGNORE INTO samenlid VALUES (?,?,?)", k, g, Date.now()); sein(ledenIds(k)); }
/* een code is de openbare link van iemand, of een uitnodiging voor één persoon */
const deler = c => /^[a-z0-9]{12}$/.test(c || "") && een("SELECT * FROM gebruiker WHERE deelcode=?", c) || null;
const genode = c => /^[a-z0-9]{12}$/.test(c || "") && een("SELECT * FROM uitnodiging WHERE code=?", c) || null;

const api = {
  "GET ik": (req, res, u, _, url) => { if (!u) return { in: false, registreren: SOORT, gasten: GASTEN }; verleng(res, u); const v = ik(u); return url.searchParams.get("merk") === v.merk ? { in: true, zelfde: true } : v; },
  "POST gast": (req, res, u) => { if (u) return {}; if (!GASTEN) throw fout(403, "Bewaren zonder account staat hier uit."); rem("gast" + adres(req), 30, 3600000);
    logIn(res, Number(doe("INSERT INTO gebruiker (naam, wachtwoord, herstel, profiel, gemaakt, gast, gezien) VALUES (?,'','','{}',?,1,?)", "gast:" + code(20), Date.now(), Date.now()).lastInsertRowid)); return {}; },
  "POST registreren": async (req, res, u, b) => {
    rem("reg" + adres(req), 10, 3600000); if (REG === "dicht") throw fout(403, "Nieuwe accounts maken staat hier uit.");
    if (REG !== "open" && !crypto.timingSafeEqual(Buffer.from(hash(kort(b.code).trim())), Buffer.from(hash(REG)))) throw fout(403, "Die uitnodigingscode klopt niet.");
    const naam = loginNaam(b.naam); if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(naam)) throw fout(400, "Kies een gebruikersnaam van 3 tot 30 tekens: letters, cijfers, punt of streepje.");
    keurWw(b.ww); if (een("SELECT 1 FROM gebruiker WHERE naam=?", naam)) throw fout(409, "Die gebruikersnaam is al bezet.");
    if (u && !u.gast) throw fout(400, "Je bent al ingelogd.");
    const h = herstelcode(), ww = await versleutel(b.ww); let id;
    if (u) { try { const p = JSON.parse(u.profiel); doe("UPDATE gebruiker SET naam=?, wachtwoord=?, herstel=?, gast=0, profiel=? WHERE id=?", naam, ww, hash(schoonHerstel(h)), JSON.stringify({ ...p, naam: p.naam || tekst(b.naam, 40) }), u.id); } catch (x) { if (/UNIQUE/.test(x.message)) throw fout(409, "Die gebruikersnaam is al bezet."); throw x; } optel(u.id); return { herstelcode: h }; }
    try { id = Number(doe("INSERT INTO gebruiker (naam, wachtwoord, herstel, profiel, gemaakt, gezien) VALUES (?,?,?,?,?,?)", naam, ww, hash(schoonHerstel(h)), JSON.stringify(schoonProfiel({ naam: tekst(b.naam, 40) })), Date.now(), Date.now()).lastInsertRowid); }
    catch (x) { if (/UNIQUE/.test(x.message)) throw fout(409, "Die gebruikersnaam is al bezet."); throw x; }
    logIn(res, id); return { herstelcode: h };
  },
  "POST inloggen": async (req, res, u, b) => {
    const naam = loginNaam(b.naam).slice(0, 40); rem("in" + adres(req), 30, 900000); rem("in" + adres(req) + naam, 8, 900000); rem("naam" + naam, 60, 900000);
    const g = een("SELECT * FROM gebruiker WHERE naam=?", naam); if (!await klopt(kort(b.ww), g?.wachtwoord)) throw fout(401, "Gebruikersnaam of wachtwoord klopt niet.");
    const mee = samen(() => neemMee(u, g.id)); logIn(res, g.id); return { meegenomen: mee };
  },
  "POST herstel": async (req, res, u, b) => {
    rem("her" + adres(req), 10, 3600000); const g = een("SELECT * FROM gebruiker WHERE naam=?", loginNaam(b.naam)); keurWw(b.ww);
    if (!crypto.timingSafeEqual(Buffer.from(hash(schoonHerstel(kort(b.herstelcode)))), Buffer.from(g?.herstel || hash("-")))) throw fout(401, "Gebruikersnaam of herstelcode klopt niet.");
    const h = herstelcode(), ww = await versleutel(b.ww); samen(() => { doe("UPDATE gebruiker SET wachtwoord=?, herstel=? WHERE id=?", ww, hash(schoonHerstel(h)), g.id); doe("DELETE FROM sessie WHERE gebruiker=?", g.id); });
    logIn(res, g.id); return { herstelcode: h };
  },
  "POST uitloggen": (req, res, u) => { if (u) doe("DELETE FROM sessie WHERE sleutel=?", u.sessie); zetKoek(res, "", 0); return {}; },
  "POST wachtwoord": async (req, res, u, b) => {
    nodig(u); if (u.gast) throw fout(400, "Maak eerst een account."); rem("ww" + u.id, 8, 900000); keurWw(b.nieuw); if (!await klopt(kort(b.oud), u.wachtwoord)) throw fout(403, "Je huidige wachtwoord klopt niet.");
    const h = herstelcode(), ww = await versleutel(b.nieuw); samen(() => { doe("UPDATE gebruiker SET wachtwoord=?, herstel=? WHERE id=?", ww, hash(schoonHerstel(h)), u.id); doe("DELETE FROM sessie WHERE gebruiker=? AND sleutel<>?", u.id, u.sessie); }); return { herstelcode: h };
  },
  "POST verwijderen": async (req, res, u, b) => { nodig(u); rem("ww" + u.id, 8, 900000); if (!u.gast && !await klopt(kort(b.ww), u.wachtwoord)) throw fout(403, "Je wachtwoord klopt niet."); const rond = kring(u.id);
    samen(() => { doe("UPDATE gebruiker SET versie=versie+1 WHERE id IN (SELECT CASE WHEN a=?1 THEN b ELSE a END FROM vriend WHERE a=?1 OR b=?1)", u.id); doe("DELETE FROM gebruiker WHERE id=?", u.id); doe("DELETE FROM samenkaart WHERE id NOT IN (SELECT kaart FROM samenlid)"); }); zetKoek(res, "", 0); for (const l of lijnen) if (l.u === u.id) l.res.end(); sein(rond); return {}; },
  "POST kaart": (req, res, u, b) => {
    nodig(u); rem("kaart" + u.id, 900, 600000); const lijst = Object.entries(b.g && typeof b.g === "object" ? b.g : {}); if (lijst.length > 400) throw fout(400, "Te veel gemeenten."); if (b.kaart) lidVan(b.kaart, u);
    const uit = samen(() => { const x = schrijf(lijst, u.id, b.kaart || null, u.id); if (b.kaart) doe("UPDATE samenkaart SET versie=versie+1 WHERE id=?", b.kaart); if (b.profiel) doe("UPDATE gebruiker SET profiel=? WHERE id=?", JSON.stringify(schoonProfiel(b.profiel)), u.id); if (b.profiel || !b.kaart) optel(u.id); return x; });
    sein(b.kaart ? ledenIds(b.kaart) : kring(u.id), tekst(b.klant, 20)); return uit;
  },
  /* gedeelde kaarten: iedereen die lid is mag alles zien en wijzigen */
  "GET samen": (req, res, u, _, url) => { nodig(u); const k = lidVan(url.searchParams.get("id"), u), hier = new Set([...lijnen].filter(l => l.kaart === k.id).map(l => l.u)), l = leden(k.id), namen = Object.fromEntries(l.map(x => [x.id, naamVan(x)]));
    const uit = { id: k.id, naam: k.naam, code: k.code, leden: l.map(x => ({ id: "v" + x.id, naam: namen[x.id], ik: x.id === u.id, hier: hier.has(x.id) })) }, m = hash(k.versie + JSON.stringify(uit)).slice(0, 16); if (m === url.searchParams.get("merk")) return { zelfde: true };
    return { ...uit, merk: m, g: Object.fromEntries(alle("SELECT * FROM samengemeente WHERE kaart=?", k.id).map(r => [r.id, { ...uitRij(r), door: r.door === u.id ? "jij" : namen[r.door] || "" }])) }; },
  "POST samennieuw": (req, res, u, b) => { nodig(u); rem("sn" + u.id, 20, 3600000); const naam = tekst(b.naam, 30).trim(); if (!naam) throw fout(400, "Geef de kaart een naam."); if (een("SELECT count(*) n FROM samenlid WHERE gebruiker=?", u.id).n >= 30) throw fout(400, "Je zit al in 30 gedeelde kaarten.");
    const wie = [...new Set((Array.isArray(b.vrienden) ? b.vrienden : []).slice(0, 29).map(x => +String(x).slice(1)))].filter(v => Number.isInteger(v) && een("SELECT 1 FROM vriend WHERE a=? AND b=?", Math.min(u.id, v), Math.max(u.id, v))), id = code(10), nu = Date.now();
    samen(() => { doe("INSERT INTO samenkaart VALUES (?,?,?,0,?)", id, naam, code(12), nu); for (const x of [u.id, ...wie]) doe("INSERT INTO samenlid VALUES (?,?,?)", id, x, nu);
      if (b.overlap && wie.length) { const allen = [u.id, ...wie].map(x => new Set(alle("SELECT id FROM gemeente WHERE gebruiker=? AND status='g'", x).map(r => r.id))); schrijf([...allen[0]].filter(g => allen.every(a => a.has(g))).map(g => [g, { s: "g", t: new Date().toISOString().slice(0, 10), e: true }]), null, id, u.id); } });
    sein(wie); return { id }; },
  "POST samenlid": (req, res, u, b) => { nodig(u); const k = lidVan(b.id, u), v = +String(b.vriend || "").slice(1); if (!Number.isInteger(v) || !een("SELECT 1 FROM vriend WHERE a=? AND b=?", Math.min(u.id, v), Math.max(u.id, v))) throw fout(400, "Die persoon staat niet bij je reisgenoten.");
    voegLid(k.id, v); return {}; },
  "POST samennaam": (req, res, u, b) => { nodig(u); const k = lidVan(b.id, u), naam = tekst(b.naam, 30).trim(); if (!naam) throw fout(400, "Geef de kaart een naam."); doe("UPDATE samenkaart SET naam=? WHERE id=?", naam, k.id); sein(ledenIds(k.id)); return {}; },
  "POST samenlink": (req, res, u, b) => { nodig(u); rem("deel" + u.id, 30, 3600000); const k = lidVan(b.id, u); doe("UPDATE samenkaart SET code=? WHERE id=?", b.aan ? code(12) : null, k.id); sein(ledenIds(k.id)); return {}; },
  "GET samenkijk": (req, res, u, _, url) => { rem("kijk" + adres(req), 120, 600000); const k = uitnodiging(url.searchParams.get("code")); return { id: k.id, naam: k.naam, leden: leden(k.id).map(naamVan), lid: !!u && !!isLid(k.id, u.id) }; },
  "POST samenmee": (req, res, u, b) => { nodig(u); rem("vr" + u.id, 60, 3600000); const k = uitnodiging(b.code); voegLid(k.id, u.id); return { id: k.id }; },
  "POST samenweg": (req, res, u, b) => { nodig(u); const k = lidVan(b.id, u); samen(() => { doe("DELETE FROM samenlid WHERE kaart=? AND gebruiker=?", k.id, u.id); doe("DELETE FROM samenkaart WHERE id=? AND id NOT IN (SELECT kaart FROM samenlid)", k.id); }); sein([u.id, ...ledenIds(k.id)]); return {}; },
  "POST deel": (req, res, u, b) => { nodig(u); rem("deel" + u.id, 30, 3600000); const c = b.aan ? !b.nieuw && u.deelcode || code(12) : null; doe("UPDATE gebruiker SET deelcode=? WHERE id=?", c, u.id); return { deelcode: c }; },
  "GET kijk": (req, res, u, _, url) => { rem("kijk" + adres(req), 120, 600000); const c = url.searchParams.get("code"), n = genode(c), d = n ? gebruiker(n.van) : deler(c); if (!d) throw fout(404, "Deze link werkt niet meer. Vraag om een nieuwe."); const [a, b] = u ? [Math.min(u.id, d.id), Math.max(u.id, d.id)] : [];
    if (n && !n.geopend && u?.id !== d.id) { doe("UPDATE uitnodiging SET geopend=1 WHERE code=?", c); sein([d.id]); }
    return { ...openbaar(d, "gast"), voor: n ? n.voor : "", zelf: u?.id === d.id, vriend: !!u && !!een("SELECT 1 FROM vriend WHERE a=? AND b=?", a, b), vriendId: "v" + d.id }; },
  "POST vriend": (req, res, u, b) => { nodig(u); rem("vr" + u.id, 60, 3600000); const n = genode(b.code), d = n ? gebruiker(n.van) : deler(b.code); if (!d) throw fout(404, "Deze link werkt niet meer. Vraag om een nieuwe."); if (d.id === u.id) throw fout(400, "Dit is je eigen link. Stuur hem naar iemand anders.");
    samen(() => { doe("INSERT OR IGNORE INTO vriend VALUES (?,?,?)", Math.min(u.id, d.id), Math.max(u.id, d.id), Date.now()); if (n) doe("DELETE FROM uitnodiging WHERE code=?", n.code); optel(d.id); }); sein([d.id]); return { id: "v" + d.id }; },
  "POST nodig": (req, res, u, b) => { nodig(u); rem("deel" + u.id, 30, 3600000); const voor = tekst(b.voor, 40).trim(); if (!voor) throw fout(400, "Vul in wie je uitnodigt."); if (een("SELECT count(*) n FROM uitnodiging WHERE van=?", u.id).n >= 50) throw fout(400, "Er staan al 50 uitnodigingen open. Trek er eerst een paar in.");
    const c = code(12); doe("INSERT INTO uitnodiging VALUES (?,?,?,?,0)", c, u.id, voor, Date.now()); return { code: c }; },
  "POST nodigweg": (req, res, u, b) => { nodig(u); doe("DELETE FROM uitnodiging WHERE code=? AND van=?", tekst(b.code, 12), u.id); return {}; },
  "POST ontvriend": (req, res, u, b) => { nodig(u); const v = +String(b.id || "").slice(1); if (!Number.isInteger(v)) throw fout(400, "Onbekend."); doe("DELETE FROM vriend WHERE a=? AND b=?", Math.min(u.id, v), Math.max(u.id, v)); sein([v]); return {}; },
};
const GROOT = { "POST kaart": 8 * 1024 * 1024 };

/* ---------- statistieken ---------- */
const UMAMI = (() => {
  const adres = (env.UMAMI_URL || "").trim(), id = (env.UMAMI_ID || "").trim(); if (!adres && !id) return null;
  let u; try { u = new URL(adres); } catch {} if (!u || !/^https?:$/.test(u.protocol) || !/^[\w-]+$/.test(id)) { console.warn("Umami staat uit: vul bij UMAMI_URL het hele adres van script.js in en bij UMAMI_ID de website-id."); return null; }
  if (u.pathname === "/") u.pathname = "/script.js"; return { url: u.href.replace(/&/g, "&amp;").replace(/"/g, "%22"), van: u.origin, host: u.host, id };
})();
const INVUL = {
  "/index.html": d => UMAMI ? d.replace("</body>", `<script defer src="${UMAMI.url}" data-website-id="${UMAMI.id}" data-auto-track="false" data-do-not-track="true"></script>\n<script defer src="meting.js"></script>\n</body>`) : d,
  "/privacy.html": d => d.replaceAll("{{BEHEERDER}}", () => (env.BEHEERDER || "Nog niet ingevuld").replace(/[<>&]/g, "")).replace("{{STATISTIEK}}", () => UMAMI
    ? `We tellen bezoeken met Umami, op ${UMAMI.host}. Dat krijgt door welk onderdeel van de app je opent, via welke site je kwam, en je taal, schermformaat, browser en besturingssysteem. Uit je internetadres leidt het je land of regio af en welke bezoeken bij elkaar horen. Het plaatst geen cookies. Je naam, je gemeenten en de codes uit uitnodigingen sturen we niet mee. Staat Do Not Track aan in je browser, dan tellen we je niet. We tonen geen advertenties.`
    : "We gebruiken geen statistieken of advertenties, en je gegevens gaan niet naar derden.") };

/* ---------- bestanden ---------- */
const TYPE = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json", ".txt": "text/plain; charset=utf-8" };
const zlib = require("node:zlib"), bestand = new Map();
(function lees(map) { for (const f of fs.readdirSync(map, { withFileTypes: true })) { const p = path.join(map, f.name); if (f.isDirectory()) lees(p); else if (TYPE[path.extname(p)]) { const naam = "/" + path.relative(PUB, p).split(path.sep).join("/"); let d = fs.readFileSync(p); if (INVUL[naam]) d = Buffer.from(INVUL[naam](d.toString())); bestand.set(naam, { d, t: TYPE[path.extname(p)], e: `"${hash(d).slice(0, 20)}"`, br: /woff2|png$/.test(p) ? null : zlib.brotliCompressSync(d, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }) }); } } })(PUB);
function kop(res) {
  res.setHeader("X-Content-Type-Options", "nosniff"); res.setHeader("Referrer-Policy", "same-origin"); res.setHeader("Cross-Origin-Opener-Policy", "same-origin"); res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
  res.setHeader("Content-Security-Policy", `default-src 'none'; script-src 'self'${UMAMI ? " " + UMAMI.van : ""}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'${UMAMI ? " " + UMAMI.van : ""}; manifest-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`);
  if (VEILIG) res.setHeader("Strict-Transport-Security", "max-age=31536000");
}
function stuurBestand(req, res, naam, st = 200) {
  const f = bestand.get(naam); res.setHeader("Content-Type", f.t); res.setHeader("ETag", f.e); res.setHeader("Cache-Control", naam.endsWith(".woff2") ? "public, max-age=31536000" : "no-cache"); res.setHeader("Vary", "Accept-Encoding");
  if (st === 200 && req.headers["if-none-match"] === f.e) { res.writeHead(304).end(); return; }
  const br = f.br && /\bbr\b/.test(req.headers["accept-encoding"] || ""); if (br) res.setHeader("Content-Encoding", "br"); const d = br ? f.br : f.d; res.writeHead(st, { "Content-Length": d.length }).end(req.method === "HEAD" ? undefined : d);
}
const json = (res, st, d) => { const b = Buffer.from(JSON.stringify(d)); res.writeHead(st, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Content-Length": b.length }).end(b); };

const server = http.createServer(async (req, res) => {
  kop(res); let url; try { url = new URL(req.url, "http://x"); } catch { res.writeHead(400).end(); return; } const p = url.pathname;
  if (p === "/gezond") { try { een("SELECT 1"); res.writeHead(200).end("goed"); } catch { res.writeHead(500).end(); } return; }
  if (p.startsWith("/api/")) try {
    const naam = req.method + " " + p.slice(5), fn = Object.hasOwn(api, naam) && api[naam]; if (naam === "GET live") { const u = nodig(wie(req)); rem("live" + u.id, 300, 600000); return open(req, res, u, url); } if (!fn) throw fout(404, "Onbekend verzoek.");
    if (req.method === "POST" && req.headers.origin !== SITE) throw fout(403, `Dit verzoek komt niet van ${SITE}. Controleer de instelling SITE op de server.`);
    const b = req.method === "POST" ? await lijf(req, GROOT[naam] || 20000) : null; json(res, 200, await fn(req, res, wie(req), b, url) || {});
  } catch (x) { if (!(x instanceof Fout)) console.error(new Date().toISOString(), req.method, p, x); if (!res.headersSent) { if (x.st === 413) res.setHeader("Connection", "close"); json(res, x.st || 500, { fout: x.st ? x.message : "Er ging iets mis op de server." }); } }
  else if (req.method !== "GET" && req.method !== "HEAD") res.writeHead(405).end();
  else if (p === "/" || /^\/(met|samen)\/[a-z0-9]{12}$/.test(p)) { if (p !== "/") res.setHeader("X-Robots-Tag", "noindex"); stuurBestand(req, res, "/index.html"); }
  else if (bestand.has(p) && p !== "/index.html") stuurBestand(req, res, p);
  else if (p === "/privacy") stuurBestand(req, res, "/privacy.html");
  else { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Deze pagina bestaat niet."); }
});
server.requestTimeout = 30000; server.headersTimeout = 15000;

/* ---------- beheer: node server.js <opdracht> ---------- */
async function beheer([op, arg]) {
  if (op === "gebruikers") { for (const u of alle("SELECT naam, gemaakt, (SELECT count(*) FROM gemeente WHERE gebruiker=g.id AND status='g') n FROM gebruiker g ORDER BY gemaakt")) if (!u.naam.startsWith("gast:")) console.log(new Date(u.gemaakt).toISOString().slice(0, 10), u.naam.padEnd(30), u.n, "gemeenten"); console.log(een("SELECT count(*) n FROM gebruiker WHERE gast=1").n, "gasten zonder account"); }
  else if (op === "nieuw-wachtwoord" && arg) { const w = code(14), n = doe("UPDATE gebruiker SET wachtwoord=? WHERE naam=? AND gast=0", await versleutel(w), loginNaam(arg)).changes; if (n) doe("DELETE FROM sessie WHERE gebruiker=(SELECT id FROM gebruiker WHERE naam=?)", loginNaam(arg)); console.log(n ? `Tijdelijk wachtwoord voor ${arg}: ${w}` : "Die gebruiker bestaat niet."); }
  else if (op === "verwijder" && arg) console.log(doe("DELETE FROM gebruiker WHERE naam=?", loginNaam(arg)).changes ? "Verwijderd." : "Die gebruiker bestaat niet.");
  else if (op === "backup") { const doel = path.resolve(arg || path.join(DATA, `backup-${new Date().toISOString().slice(0, 10)}.db`)); fs.rmSync(doel, { force: true }); if (backup) await backup(db, doel); else sql("VACUUM INTO ?").run(doel); fs.chmodSync(doel, 0o600); console.log("Back-up staat in", doel); }
  else { console.log("Opdrachten: gebruikers | nieuw-wachtwoord <naam> | verwijder <naam> | backup [bestand]"); process.exitCode = 1; }
  db.close();
}
if (process.argv.length > 2) beheer(process.argv.slice(2));
else {
  if (env.SITE && !/^https?:\/\/[^/]+$/.test(SITE)) { console.error("SITE moet een adres zonder pad zijn, zoals https://toerist.voorbeeld.nl"); process.exit(1); }
  if (!env.BEHEERDER) console.warn("Let op: BEHEERDER is leeg, de privacypagina heeft een naam en contactadres nodig.");
  const ruim = () => { const nu = Date.now(); doe("DELETE FROM sessie WHERE verloopt<?", nu); doe("DELETE FROM gebruiker WHERE gast=1 AND gezien<?", nu - SESSIE); doe("DELETE FROM samenkaart WHERE id NOT IN (SELECT kaart FROM samenlid)"); for (const [k, t] of tellers) if (t.tot < nu) tellers.delete(k); }; ruim(); setInterval(ruim, 600000).unref(); setInterval(() => { for (const l of lijnen) l.res.write(": hier\n\n"); }, 25000).unref();
  server.listen(POORT, ADRES, () => console.log(`Toerist in eigen land draait op ${ADRES}:${POORT}, site ${SITE}, registreren: ${REG === "open" || REG === "dicht" ? REG : "met code"}`));
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { for (const l of lijnen) l.res.end(); server.close(() => { db.close(); process.exit(0); }); server.closeIdleConnections(); setTimeout(() => process.exit(0), 4000).unref(); });
}
