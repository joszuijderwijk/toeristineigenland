"use strict";
const { test, before, after } = require("node:test"), assert = require("node:assert/strict"), { spawn, execFileSync } = require("node:child_process"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const map = fs.mkdtempSync(path.join(os.tmpdir(), "toerist-")), POORT = 18000 + process.pid % 2000, B = `http://localhost:${POORT}`, hoofd = path.join(__dirname, "..", "server.js");
const omg = { ...process.env, POORT, DATA: map, SITE: B, REGISTREREN: "tulp", GASTEN: "1", BEHEERDER: "Test <x>" }; let p;
const start = () => new Promise(r => { p = spawn(process.execPath, [hoofd], { env: omg }); p.stdout.once("data", r); p.stderr.pipe(process.stderr); });
before(start); after(() => { p.kill(); fs.rmSync(map, { recursive: true, force: true }); });
function mens() { let koek = ""; const f = async (m, pad, d, kop = {}) => { const r = await fetch(`${B}/api/${pad}`, { method: m, headers: { ...(d ? { "Content-Type": "application/json", Origin: B } : {}), ...(koek ? { Cookie: koek } : {}), ...kop }, body: d && JSON.stringify(d) }); const c = r.headers.get("set-cookie"); if (c) koek = c.split(";")[0]; return { st: r.status, c, ...(await r.json()) }; }; f.koek = () => koek; return f; }
const jos = mens(), els = mens(), vreemd = mens(); let herstel, link;
test("registreren met code, regels en dubbele namen", async () => {
  assert.equal((await jos("POST", "registreren", { naam: "jos", ww: "lang genoeg wachtwoord", code: "fout" })).st, 403);
  assert.equal((await jos("POST", "registreren", { naam: "jos", ww: "kort", code: "tulp" })).st, 400);
  const r = await jos("POST", "registreren", { naam: "Jos", ww: "lang genoeg wachtwoord", code: "tulp" }); assert.equal(r.st, 200); herstel = r.herstelcode; assert.match(herstel, /^(\w{5}-){3}\w{5}$/); assert.match(r.c, /HttpOnly; SameSite=Lax/);
  assert.equal((await els("POST", "registreren", { naam: "jos", ww: "lang genoeg wachtwoord", code: "tulp" })).st, 409);
  assert.equal((await els("POST", "registreren", { naam: "els", ww: "ook een lang wachtwoord", code: "tulp" })).st, 200);
});
test("kaart bewaren, opschonen en teruglezen", async () => {
  const g = { utrecht: { s: "g", p: ["Utrecht", "Utrecht", 5], b: [{ i: "a", p: "Utrecht", d: "2025-08", t: "Geheim" }, { d: "2025-13" }] }, texel: { s: "w", p: [], b: [] }, nergens: { s: "g" }, __proto__x: { s: "g" } };
  assert.equal((await jos("POST", "kaart", { g, profiel: { naam: "Jos", thuis: { n: "Gorinchem", g: "gorinchem" }, klaar: true, admin: 1 } })).st, 200);
  const r = await jos("GET", "ik"); assert.deepEqual(Object.keys(r.g).sort(), ["texel", "utrecht"]); assert.deepEqual(r.g.utrecht.p, ["Utrecht"]); assert.equal(r.g.utrecht.b[1].d, ""); assert.equal(r.profiel.admin, undefined);
  assert.equal((await jos("GET", "ik?merk=" + r.merk)).zelfde, true);
  await jos("POST", "kaart", { g: { texel: { s: "", p: [], b: [] } } }); assert.equal((await jos("GET", "ik")).g.texel, undefined); await jos("POST", "kaart", { g: { texel: { s: "w" } } });
});
test("geen toegang zonder inlog of vanaf een andere site", async () => {
  assert.equal((await vreemd("POST", "kaart", { g: {} })).st, 401); assert.equal((await vreemd("GET", "ik")).in, false);
  assert.equal((await jos("POST", "kaart", { g: {} }, { Origin: "https://kwaad.nl" })).st, 403);
});
test("delen toont geen privégegevens en is in te trekken", async () => {
  assert.equal((await vreemd("GET", "kijk?code=aaaaaaaaaaaa")).st, 404); link = (await jos("POST", "deel", { aan: true })).deelcode; assert.equal((await jos("POST", "deel", { aan: true })).deelcode, link);
  const k = await vreemd("GET", "kijk?code=" + link); assert.deepEqual([k.naam, k.g, k.w, k.n], ["Jos", ["utrecht"], ["texel"], 1]); assert.ok(!/Geheim|Gorinchem|2025/.test(JSON.stringify(k)));
  assert.equal((await jos("POST", "vriend", { code: link })).st, 400); const { id } = await els("POST", "vriend", { code: link });
  assert.equal((await els("GET", "ik")).vrienden[0].naam, "Jos"); const j = await jos("GET", "ik"); assert.equal(j.vrienden[0].naam, "els"); assert.ok(!JSON.stringify(j.vrienden).includes("Geheim"));
  const m = (await els("GET", "ik")).merk; await jos("POST", "kaart", { g: { ede: { s: "g" } } }); assert.notEqual((await els("GET", "ik?merk=" + m)).zelfde, true);
  await jos("POST", "deel", { aan: false }); assert.equal((await vreemd("GET", "kijk?code=" + link)).st, 404); assert.equal((await els("GET", "ik")).vrienden.length, 1);
  await els("POST", "ontvriend", { id }); assert.equal((await jos("GET", "ik")).vrienden.length, 0);
});
test("herstelcode werkt één keer en logt andere apparaten uit", async () => {
  const nieuw = mens(); assert.equal((await nieuw("POST", "herstel", { naam: "jos", herstelcode: "aaaaa", ww: "heel nieuw wachtwoord" })).st, 401);
  assert.equal((await nieuw("POST", "herstel", { naam: "jos", herstelcode: herstel.toUpperCase().replaceAll("-", " "), ww: "heel nieuw wachtwoord" })).st, 200); assert.equal((await jos("GET", "ik")).in, false);
  assert.equal((await mens()("POST", "herstel", { naam: "jos", herstelcode: herstel, ww: "heel nieuw wachtwoord" })).st, 401);
  assert.equal((await jos("POST", "inloggen", { naam: "jos", ww: "lang genoeg wachtwoord" })).st, 401); assert.equal((await jos("POST", "inloggen", { naam: "jos", ww: "heel nieuw wachtwoord" })).st, 200);
});
test("gegevens overleven een herstart en de back-up is leesbaar", async () => {
  p.kill(); await new Promise(r => p.once("exit", r)); await start(); assert.ok((await jos("GET", "ik")).g.utrecht);
  const f = path.join(map, "kopie.db"); execFileSync(process.execPath, [hoofd, "backup", f], { env: omg }); const { DatabaseSync } = require("node:sqlite"), d = new DatabaseSync(f); assert.equal(d.prepare("SELECT count(*) n FROM gebruiker").get().n, 2); d.close();
});
test("uitnodiging op naam: één keer te gebruiken, zichtbaar en in te trekken", async () => {
  const a = mens(), b = mens(), c = mens(); for (const m of [a, b, c]) await m("POST", "gast", {}); await a("POST", "kaart", { g: { goes: { s: "g" } }, profiel: { naam: "An" } });
  assert.equal((await vreemd("POST", "nodig", { voor: "Bo" })).st, 401); assert.equal((await a("POST", "nodig", { voor: " " })).st, 400);
  const { code } = await a("POST", "nodig", { voor: "Bo" }); let i = await a("GET", "ik"); assert.deepEqual(i.wacht, [{ code, voor: "Bo", geopend: false }]); assert.equal(i.deelcode, null);
  await a("GET", "kijk?code=" + code); assert.equal((await a("GET", "ik")).wacht[0].geopend, false); const k = await b("GET", "kijk?code=" + code); assert.deepEqual([k.naam, k.voor, k.g], ["An", "Bo", ["goes"]]);
  const m = i.merk; i = await a("GET", "ik?merk=" + m); assert.equal(i.wacht[0].geopend, true); await b("POST", "nodigweg", { code }); assert.equal((await a("GET", "ik")).wacht.length, 1);
  assert.equal((await b("POST", "vriend", { code })).st, 200); i = await a("GET", "ik"); assert.deepEqual([i.wacht.length, i.vrienden.length], [0, 1]);
  assert.equal((await c("GET", "kijk?code=" + code)).st, 404); assert.equal((await c("POST", "vriend", { code })).st, 404);
  const n = (await a("POST", "nodig", { voor: "Cé" })).code; await a("POST", "nodigweg", { code: n }); assert.equal((await c("GET", "kijk?code=" + n)).st, 404);
});
test("bestanden, veiligheidskoppen en te grote verzoeken", async () => {
  for (const u of ["/", "/met/abcdefghjkmn", "/app.js", "/privacy", "/gezond"]) assert.equal((await fetch(B + u)).status, 200, u);
  for (const u of ["/../server.js", "/%2e%2e/server.js", "/data/toerist.db", "/api/niets", "/api/constructor"]) assert.equal((await fetch(B + u)).status, 404, u);
  const r = await fetch(B + "/privacy"); assert.match(r.headers.get("content-security-policy"), /script-src 'self'/); assert.match(await r.text(), /Test x/);
  assert.equal((await jos("POST", "deel", { x: "a".repeat(30000) })).st, 413);
});
test("gast bewaart zonder account en houdt alles bij het maken van een account", async () => {
  const g = mens(); assert.equal((await g("POST", "gast", {})).st, 200); await g("POST", "kaart", { g: { sluis: { s: "g", t: "2026-12-26", e: true } }, profiel: { naam: "Gijs", klaar: true } });
  let r = await g("GET", "ik"); assert.deepEqual([r.gast, r.naam, r.g.sluis.t, r.g.sluis.e], [true, "", "2026-12-26", true]); const c = (await g("POST", "deel", { aan: true })).deelcode; assert.equal((await vreemd("GET", "kijk?code=" + c)).naam, "Gijs");
  assert.equal((await mens()("POST", "inloggen", { naam: "gast:x", ww: "" })).st, 401);
  assert.equal((await g("POST", "registreren", { naam: "gijs", ww: "wachtwoord van gijs", code: "tulp" })).st, 200); r = await g("GET", "ik"); assert.deepEqual([r.gast, r.naam, r.deelcode, !!r.g.sluis], [false, "gijs", c, true]);
  const h = mens(); await h("POST", "gast", {}); await h("POST", "kaart", { g: { sluis: { s: "w", p: ["Cadzand"] }, urk: { s: "g" } } }); const { id } = await h("POST", "samennieuw", { naam: "Los" });
  assert.equal((await h("POST", "inloggen", { naam: "gijs", ww: "wachtwoord van gijs" })).meegenomen, true); r = await h("GET", "ik"); assert.deepEqual([r.g.sluis.s, r.g.sluis.p, r.g.urk.s, r.samen[0].id], ["g", ["Cadzand"], "g", id]);
});
test("gedeelde kaart: samen bewerken, live seintje en afgeschermd voor anderen", async () => {
  const a = mens(), b = mens(), x = mens(); for (const m of [a, b, x]) await m("POST", "gast", {}); await a("POST", "kaart", { g: { goes: { s: "g" }, sluis: { s: "g" } }, profiel: { naam: "An" } }); await b("POST", "kaart", { g: { goes: { s: "g" } }, profiel: { naam: "Bo" } });
  await b("POST", "vriend", { code: (await a("POST", "deel", { aan: true })).deelcode }); const bo = (await a("GET", "ik")).vrienden[0].id, { id } = await a("POST", "samennieuw", { naam: "Zeeland", vrienden: [bo], overlap: true });
  let k = await b("GET", "samen?id=" + id); assert.deepEqual([k.naam, Object.keys(k.g), k.leden.map(l => l.naam), k.g.goes.door, k.g.goes.e], ["Zeeland", ["goes"], ["An", "Bo"], "An", true]);
  const ac = new AbortController(), koek = b.koek(), live = await fetch(`${B}/api/live?k=b1&kaart=${id}`, { headers: { Cookie: koek }, signal: ac.signal }), lezer = live.body.getReader(); assert.match(live.headers.get("content-type"), /event-stream/); await lezer.read();
  assert.equal((await a("GET", "samen?id=" + id)).leden[1].hier, true);
  const va = (await a("GET", "samen?id=" + id)).g.goes.v; await a("POST", "kaart", { kaart: id, klant: "a1", g: { goes: { s: "g", p: ["Goes"], v: va }, veere: { s: "w", v: 0 } } }); assert.match(new TextDecoder().decode((await lezer.read()).value), /nieuw/); ac.abort();
  const m = await b("POST", "kaart", { kaart: id, g: { goes: { s: "g", p: ["Kloetinge"], v: va } } }); assert.deepEqual(m.samengevoegd.goes.p.sort(), ["Goes", "Kloetinge"]);
  assert.equal((await b("GET", "ik")).g.veere, undefined); for (const pad of ["samen?id=" + id]) assert.equal((await x("GET", pad)).st, 404); assert.equal((await x("POST", "kaart", { kaart: id, g: { goes: { s: "" } } })).st, 404); assert.equal((await x("POST", "samenweg", { id })).st, 404);
  k = await a("GET", "samen?id=" + id); assert.equal((await vreemd("GET", "samenkijk?code=" + k.code)).naam, "Zeeland"); await x("POST", "samenmee", { code: k.code }); assert.equal((await x("GET", "samen?id=" + id)).leden.length, 3);
  await a("POST", "samenlink", { id, aan: false }); assert.equal((await vreemd("GET", "samenkijk?code=" + k.code)).st, 404); await a("POST", "verwijderen", {}); k = await b("GET", "samen?id=" + id); assert.equal(k.g.veere.door, ""); assert.equal(k.leden.length, 2);
  await b("POST", "samenweg", { id }); await x("POST", "samenweg", { id }); assert.equal((await x("GET", "samen?id=" + id)).st, 404);
});
test("raden van wachtwoorden wordt afgeremd", async () => { const m = mens(); let st; for (let i = 0; i < 10; i++) st = (await m("POST", "inloggen", { naam: "els", ww: "fout fout fout" })).st; assert.equal(st, 429); });
test("account verwijderen wist alles", async () => {
  assert.equal((await jos("POST", "verwijderen", { ww: "fout" })).st, 403); assert.equal((await jos("POST", "verwijderen", { ww: "heel nieuw wachtwoord" })).st, 200);
  const uit = execFileSync(process.execPath, [hoofd, "gebruikers"], { env: omg }).toString(); assert.ok(!uit.includes("jos") && uit.includes("els"));
});
test("Umami staat standaard uit en is met twee instellingen aan te zetten", async () => {
  const los = await fetch(B + "/"); assert.ok(!(await los.text()).includes("meting.js")); assert.match(los.headers.get("content-security-policy"), /connect-src 'self';/); assert.match(await (await fetch(B + "/privacy")).text(), /geen statistieken/);
  const m2 = fs.mkdtempSync(path.join(os.tmpdir(), "toerist-")), U = `http://localhost:${POORT + 2000}`, proef = async (e, f) => { const q = spawn(process.execPath, [hoofd], { env: { ...omg, POORT: POORT + 2000, DATA: m2, SITE: U, ...e }, stdio: ["ignore", "pipe", "ignore"] }); try { await new Promise(r => q.stdout.once("data", r)); await f(); } finally { q.kill(); await new Promise(r => q.once("exit", r)); } };
  try {
    await proef({ UMAMI_URL: "https://stats.voorbeeld.nl/script.js", UMAMI_ID: "52dd-ab" }, async () => { const r = await fetch(U + "/met/abcdefghjkmn"), t = await r.text(), k = r.headers.get("content-security-policy"), v = await (await fetch(U + "/privacy")).text();
      assert.match(t, /src="https:\/\/stats\.voorbeeld\.nl\/script\.js" data-website-id="52dd-ab" data-auto-track="false"/); assert.match(k, /script-src 'self' https:\/\/stats\.voorbeeld\.nl;/); assert.match(k, /connect-src 'self' https:\/\/stats\.voorbeeld\.nl;/); assert.match(v, /Umami, op stats\.voorbeeld\.nl/); assert.ok(!v.includes("{{")); });
    await proef({ UMAMI_URL: "https://stats.voorbeeld.nl", UMAMI_ID: '"><script>' }, async () => assert.ok(!(await (await fetch(U + "/")).text()).includes("umami")));
  } finally { fs.rmSync(m2, { recursive: true, force: true }); }
});
test("highlights: elke gemeente heeft er, met bestaande plaatsen en unieke sleutels", () => {
  const lees = f => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "publiek", f), "utf8")), { h, w, p, r } = lees("ontdek.json"), gem = lees("gemeenten.json"), ids = gem.map(g => g.id), pl = new Set(lees("plaatsen.json").map(x => x[1] + "|" + x[0]));
  assert.deepEqual(Object.keys(h).sort(), [...ids].sort()); assert.deepEqual(Object.keys(w).sort(), [...ids].sort());
  for (const [id, l] of Object.entries(h)) { const s = new Set(); assert.ok(l.filter(x => x[0] !== "z").length >= 2, id);
    for (const [c, n, p, t] of l) { assert.match(c, /^[mcnebz]$/, id + n); assert.ok(n && t && t.length < 90, `${id}: ${n}`); assert.ok(!p || pl.has(id + "|" + p), `${id}: ${n} staat in ${p}`); const k = n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); assert.ok(k && k.length <= 60 && !s.has(k), `${id}: ${n} is dubbel of te lang`); s.add(k); } }
  assert.ok(Object.keys(p).every(x => gem.some(g => g.p === x))); for (const z of [...Object.values(p), ...r.map(x => x.z).filter(Boolean)]) assert.ok(z[0] && z[1] && z[1].length < 90, z[0]);
  for (const x of r) assert.ok(x.id && x.n && x.t && x.g.length > 2 && x.g.every(i => ids.includes(i)), x.id);
});
test("highlights bewaren en samenvoegen, gezien wint van bewaard", async () => {
  const g = mens(); await g("POST", "gast", {}); await g("POST", "kaart", { g: { goes: { s: "g", h: ["w:grote-kerk", "g:grote-kerk", "g:Fout!", 5] } } }); let r = (await g("GET", "ik")).g.goes; assert.deepEqual(r.h, ["g:grote-kerk"]);
  await g("POST", "kaart", { g: { goes: { s: "g", h: ["w:grote-kerk", "w:haven"], v: 1 } } }); r = (await g("GET", "ik")).g.goes; assert.deepEqual(r.h.sort(), ["g:grote-kerk", "w:haven"]);
  await g("POST", "kaart", { g: { goes: { s: "g", h: [], v: r.v } } }); assert.deepEqual((await g("GET", "ik")).g.goes.h, []);
});
