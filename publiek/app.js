/* Toerist in eigen land
   Onderdelen: hulpjes, gegevens laden, toestand en opslag, kaart, schermen, import, bediening. */
{
/* ---------- hulpjes ---------- */
const $ = s => document.querySelector(s);
const e = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const plat = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’`]/g, "'").toLowerCase();
const nl = (a, b) => a.localeCompare(b, "nl");
const uid = () => Math.random().toString(36).slice(2, 10);
const mv = (n, een, meer) => `${n} ${n === 1 ? een : meer}`;
const MAANDEN = ["januari","februari","maart","april","mei","juni","juli","augustus","september","oktober","november","december"];
const vandaag = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-"); };
/* datums mogen onvolledig zijn: "2019", "2019-07" of "2019-07-14" */
const datumTekst = d => { if (!d) return "Datum onbekend"; const [j, m, g] = d.split("-"); return [g && +g, m && MAANDEN[m - 1], j].filter(Boolean).join(" "); };
const afstand = (a, b) => Math.hypot((a.lat - b.lat) * 111.2, (a.lon - b.lon) * 111.2 * Math.cos(a.lat * Math.PI / 180));
const VINK = '<i><svg viewBox="0 0 24 24"><path d="M5 12.500l5 5L19 7"/></svg></i>';

/* ---------- vaste gegevens ---------- */
let G = [], P = [];                    // gemeenten en plaatsen
const gem = new Map();                 // id -> gemeente
const PROV = ["Groningen","Fryslân","Drenthe","Overijssel","Flevoland","Gelderland","Utrecht","Noord-Holland","Zuid-Holland","Zeeland","Noord-Brabant","Limburg"];
/* Wijdemeren gaat op 1 januari 2027 op in Hilversum */
const FUSIES = vandaag() >= "2027-01-01" ? { wijdemeren: "hilversum" } : {};
const pl = (naam, g, label) => ({ naam, g, label: label || naam });
const ge = (g, label) => ({ g, label });
const LIJSTJES = [
  { id:"wadden", titel:"Waddeneilanden", items:[ge("texel","Texel"),ge("vlieland","Vlieland"),ge("terschelling","Terschelling"),ge("ameland","Ameland"),ge("schiermonnikoog","Schiermonnikoog")] },
  { id:"elfsteden", titel:"Elf Friese steden", items:[pl("Leeuwarden","leeuwarden"),pl("Sneek","sudwest-fryslan"),pl("IJlst","sudwest-fryslan"),pl("Sloten","de-fryske-marren"),pl("Stavoren","sudwest-fryslan"),pl("Hindeloopen","sudwest-fryslan"),pl("Workum","sudwest-fryslan"),pl("Bolsward","sudwest-fryslan"),pl("Harlingen","harlingen"),pl("Franeker","waadhoeke"),pl("Dokkum","noardeast-fryslan")] },
  { id:"hoofdsteden", titel:"Provinciehoofdsteden", items:[pl("Groningen","groningen"),pl("Leeuwarden","leeuwarden"),pl("Assen","assen"),pl("Zwolle","zwolle"),pl("Lelystad","lelystad"),pl("Arnhem","arnhem"),pl("Utrecht","utrecht"),pl("Haarlem","haarlem"),pl("Den Haag","den-haag"),pl("Middelburg","middelburg"),pl("'s-Hertogenbosch","s-hertogenbosch","Den Bosch"),pl("Maastricht","maastricht")] },
  { id:"hanze", titel:"Hanzesteden", items:[pl("Doesburg","doesburg"),pl("Zutphen","zutphen"),pl("Deventer","deventer"),pl("Hattem","hattem"),pl("Zwolle","zwolle"),pl("Hasselt","zwartewaterland"),pl("Kampen","kampen"),pl("Elburg","elburg"),pl("Harderwijk","harderwijk")] },
  { id:"uitjes", titel:"Bekende uitjes", items:[pl("Volendam","edam-volendam"),pl("Marken","waterland"),pl("Zaandam","zaanstad","Zaanse Schans"),pl("Kinderdijk","molenlanden"),pl("Giethoorn","steenwijkerland"),pl("Lisse","lisse","Keukenhof"),pl("Kaatsheuvel","loon-op-zand","Efteling"),pl("Zandvoort","zandvoort"),pl("Delft","delft"),pl("Gouda","gouda"),pl("Valkenburg","valkenburg-aan-de-geul"),pl("Vaals","vaals","Drielandenpunt"),pl("Domburg","veere"),pl("Thorn","maasgouw"),pl("Orvelte","midden-drenthe")] },
  { id:"vesting", titel:"Vestingsteden", items:[pl("Naarden","gooise-meren"),pl("Bourtange","westerwolde"),pl("Heusden","heusden"),pl("Willemstad","moerdijk"),pl("Elburg","elburg"),pl("Hulst","hulst"),pl("Brielle","voorne-aan-zee"),pl("Gorinchem","gorinchem"),pl("Woudrichem","altena"),pl("Zaltbommel","zaltbommel")] },
];

/* ---------- highlights, regio's en Wikipedia ---------- */
let H = {}, W = {}, REGIO = [], PZ = {};   // gemeente-id -> highlights, gemeente-id -> Wikipedia, regio's, provincie -> muziek
const SOORT = { m: ["Musea", '<path d="M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16"/>', "#7b4bd1"], c: ["Cultuur en historie", '<path d="M5 20V8l2 1.500L9 8l3 2 3-2 2 1.500L19 8v12zM10 20v-5h4v5"/>', "#0b62bd"], n: ["Natuur", '<path d="M12 21v-7M12 14c-5 0-7-3-7-5.500S8 3 12 3s7 3 7 5.500S17 14 12 14z"/>', "#1c8a43"], e: ["Eten en drinken", '<path d="M7 3v8M4.500 3v5a2.500 2.500 0 005 0V3M7 11v10M17 21v-7c-2.500 0-3-2-3-5s1-6 3-6z"/>', "#c23b22"], b: ["Uitjes", '<path d="M4 8h16v3a2 2 0 000 4v3H4v-3a2 2 0 000-4zM14 8v10"/>', "#d17a00"], z: ["Muziek", '<path d="M9 18V6l10-2v11"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="15" r="2.500"/>', "#17a899"] };
const soortBeeld = c => `<span class="soort s-${c}" title="${SOORT[c][0]}"><svg viewBox="0 0 24 24" aria-hidden="true">${SOORT[c][1]}</svg></span>`;
/* Speciaal:Zoeken springt meteen naar het artikel als de titel klopt en toont anders de beste treffers, dus nooit een dode link */
const wikiZoek = t => "https://nl.wikipedia.org/w/index.php?title=Speciaal:Zoeken&go=Artikel&search=" + encodeURIComponent(t);
const wikiVan = id => { const w = W[id]; return /^Q\d+$/.test(w || "") ? "https://www.wikidata.org/wiki/Special:GoToLinkedPage/nlwiki/" + w : wikiZoek(w || gem.get(id).n); };
const luister = t => "https://www.youtube.com/results?search_query=" + encodeURIComponent(t.replace(",", ""));
const uitLink = (h, t, kl = "") => `<a class="${kl}" href="${e(h)}" target="_blank" rel="noopener">${t}</a>`;
function zetHighlights(o) {
  W = o.w || {}; PZ = o.p || {}; REGIO = (o.r || []).map(x => ({ ...x, g: [...new Set(x.g.map(i => FUSIES[i] || i))].filter(i => gem.has(i)) })); H = {};
  for (const [id0, l] of Object.entries(o.h || {})) { const id = FUSIES[id0] || id0, g = gem.get(id); if (!g) continue;
    for (const [c, n, p, t, w, lat, lon] of l) { const q = lat ? { lat, lon } : g.opNaam.get(p) || g.opNaam.get(g.n) || g; (H[id] ||= []).push({ c, n, p, t, g: id, k: plat(n).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60), w: w || n.split(",")[0], lat: q.lat, lon: q.lon, eigen: !!lat, r: H[id]?.length || 0 }); } }
}
const hl = id => (H[id] || []).filter(x => x.c !== "z"), muziek = id => (H[id] || []).filter(x => x.c === "z");
const hStand = x => rec(x.g).h.includes("g:" + x.k) ? "g" : rec(x.g).h.includes("w:" + x.k) ? "w" : "";
const regiosVan = id => REGIO.filter(x => x.g.includes(id));
const muziekVoor = id => {            // eigen liedjes, anders een van de regio, anders het lied van de provincie
  const l = muziek(id), g = gem.get(id), x = regiosVan(id).find(x => x.z && !x.z[2]); if (l.length) return l;
  return x ? [{ n: x.z[0], t: x.z[1], van: x.n }] : PZ[g.p] ? [{ n: PZ[g.p][0], t: PZ[g.p][1], van: g.p }] : [];
};
const zetH = (id, k, naar) => {        // bewaren of afvinken; de gemeente gaat mee
  const x = (H[id] || []).find(y => y.k === k); if (!x) return; const r = rec(id), was = hStand(x), nu = was === naar ? "" : naar, h = r.h.filter(y => y.slice(2) !== k); if (nu) h.push(nu + ":" + k);
  const n = { ...r, h }; if (nu === "g") { n.s = "g"; if (x.p && !n.p.includes(x.p)) n.p = [...n.p, x.p]; } else if (nu === "w" && !n.s) n.s = "w"; else if (!nu && n.s === "w" && !h.length) n.s = "";
  wijzig({ [id]: n }, nu === "g" ? r.s === "g" ? `${x.n} gezien` : `${x.n} gezien. ${gem.get(id).n} staat op je kaart` : nu === "w" ? `${x.n} bewaard` : `${x.n} weggehaald`);
};

/* ---------- toestand ---------- */
let S = {};                            // gemeente-id -> { s:"g"|"w"|"", p:[plaatsnamen], b:[{i,p,d,t}], t:dag van invoer, e:was eerder, h:["g:sleutel"|"w:sleutel"] }
let prof = {};                         // { thuis:{n,g}, naam, delen, klaar }
let klaar = false;                     // eigen gegevens zijn binnen, bewerken mag
let modus = "laden";                   // laden | account | lokaal
let sync = "";                         // tekst onderaan
let kaarten = [];                      // gedeelde kaarten van anderen
const LEEG = { s:"", p:[], b:[], t:"", e:false, h:[] };
const rec = id => S[id] || LEEG;
const geweest = id => rec(id).s === "g";
const heeftPlaats = (id, n) => rec(id).p.includes(n);
const itemKlaar = it => it.naam ? heeftPlaats(it.g, it.naam) : geweest(it.g);
const alleG = () => G.filter(g => geweest(g.id));
const alleW = () => G.filter(g => rec(g.id).s === "w");
const telP = () => Object.values(S).reduce((n, r) => n + r.p.length, 0);
const alleB = () => Object.entries(S).flatMap(([g, r]) => [...r.b.map(b => ({ ...b, g })), ...(invoerDag(r) ? [{ i: "", p: r.p.length === 1 ? r.p[0] : "", d: r.t, t: "", g, auto: true }] : [])]);
const isLeeg = () => !Object.values(S).some(r => r.s || r.p.length || r.b.length);

/* periode: null is altijd, "12" is de afgelopen 12 maanden, anders een jaartal */
const jaarTerug = () => { const v = vandaag(); return v.slice(0, 4) - 1 + v.slice(4); };
function inPer(d) {
  if (!ui.per) return true; if (!d) return false; if (ui.per !== "12") return d.startsWith(ui.per);
  const [j, m, g] = d.split("-"); return [j, m || "07", g || (m ? "15" : "01")].join("-") >= jaarTerug();   // onvolledige datum: reken met het midden
}
/* zonder jaartal geldt de dag van invoer, behalve voor wat je bij het eerste invullen of als "eerder" aangaf */
const invoerDag = r => r.s === "g" && r.t && !r.e && !r.b.some(b => b.d) ? r.t : "";
const bezocht = id => { const r = rec(id); return r.s === "g" && (!ui.per || r.b.some(b => inPer(b.d)) || inPer(invoerDag(r))); };
const perG = () => G.filter(g => bezocht(g.id));
const inPeriode = () => ui.per === "12" ? "in de afgelopen 12 maanden" : "in " + ui.per;
/* anderen met wie je nu vergelijkt */
const met = () => ui.met ? kaarten.filter(k => ui.met.includes(k.id)) : [];
const niemand = (id, wie = met()) => !geweest(id) && !wie.some(k => k.g.includes(id));
const thuisPlek = () => prof.thuis && gem.get(prof.thuis.g)?.opNaam.get(prof.thuis.n);
const namen = l => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " en " + l.at(-1);
const zonderDatum = () => G.filter(g => geweest(g.id) && !rec(g.id).b.some(b => b.d) && !invoerDag(rec(g.id)));

const schoonH = h => { const m = new Map(); for (const x of Array.isArray(h) ? h : []) if (typeof x === "string" && /^[gw]:[a-z0-9-]{1,60}$/.test(x)) { const k = x.slice(2); if (m.get(k) !== "g") m.set(k, x[0]); } return [...m].slice(0, 60).map(([k, v]) => v + ":" + k); };
function schoon(r) {                   // alles van buiten eerst nakijken
  if (!r || typeof r !== "object") return { ...LEEG };
  return {
    s: r.s === "g" || r.s === "w" ? r.s : "",
    p: [...new Set((Array.isArray(r.p) ? r.p : []).filter(x => typeof x === "string" && x).map(x => x.slice(0, 80)))],
    b: (Array.isArray(r.b) ? r.b : []).filter(b => b && typeof b === "object").map(b => ({
      i: String(b.i || uid()).slice(0, 20), p: String(b.p || "").slice(0, 80),
      d: /^\d{4}(-\d{2}(-\d{2})?)?$/.test(b.d) ? b.d : "", t: String(b.t || "").slice(0, 2000) })),
    t: r.s === "g" && /^\d{4}-\d{2}-\d{2}$/.test(r.t) ? r.t : "", e: r.s === "g" && r.e === true, h: schoonH(r.h),
  };
}
const voegSamen = (a, b) => ({
  s: a.s === "g" || b.s === "g" ? "g" : a.s || b.s,
  t: [a.t, b.t].filter(Boolean).sort()[0] || "", e: !!(a.t && a.e || b.t && b.e),
  p: [...new Set([...a.p, ...b.p])], h: schoonH([...a.h, ...b.h]),
  b: [...a.b, ...b.b.filter(x => !a.b.some(y => y.i === x.i || (y.p === x.p && y.d === x.d && y.t === x.t)))],
});
function neemOver(bron) {              // { id: rec } -> S, inclusief gefuseerde gemeenten
  const uit = {};
  for (const [id0, r0] of Object.entries(bron || {})) {
    const id = FUSIES[id0] || id0, r = schoon(r0);
    if (gem.has(id) && (r.s || r.p.length || r.b.length)) uit[id] = uit[id] ? voegSamen(uit[id], r) : r;
  }
  return uit;
}

/* Op een eigen server levert koppeling.js accounts en opslag. In een artefact doet de db van Claude dat,
   en als losse pagina blijft alles in de browser. */
let KOP = null;
/* ---------- opslag ---------- */
const LS = "toerist:v2";
const lees = () => { try { return JSON.parse(localStorage.getItem(LS)); } catch { return null; } };
const schrijf = () => { try { localStorage.setItem(LS, JSON.stringify({ g: S, prof, t: terugval })); return true; } catch { return false; } };
let db = null, mij = null, tijdOp = false, terugval = false;
const vuil = new Set(), bezig = new Set(), bestaat = new Set();
let profVuil = false, spoel = null, spoelt = false, laatstGedeeld = null;
const docId = prov => "p-" + plat(prov).replace(/[^a-z]+/g, "-");
const wacht = ms => new Promise(r => setTimeout(r, ms));

/* na een fusie staat alles onder de nieuwe gemeente, dus het oude deel gaat leeg mee */
const metFusie = g => { for (const [van, naar] of Object.entries(FUSIES)) if (g[naar]) g[van] = { ...LEEG }; return g; };
async function probeer(fn) {           // tijdelijke fouten opnieuw proberen
  for (let n = 0; ; n++) try { return await fn(); }
  catch (x) { if (n > 4 || !["unavailable", "resource_exhausted"].includes(x?.code)) throw x; await wacht(700 * 2 ** n * (1 + Math.random() / 2)); }
}
function bewaar(ids, ookProfiel) {
  if (modus === "lokaal") { sync = schrijf() ? "Bewaard in deze browser" : "Bewaren lukt niet in deze browser"; toonSync(); return; }
  ids.forEach(i => vuil.add(i)); if (ookProfiel) profVuil = true;
  sync = "Opslaan"; toonSync(); if (KOP && !ui.kaart) KOP.onthoud(Object.fromEntries([...vuil, ...bezig].map(i => [i, rec(i)])), profVuil ? prof : null);
  clearTimeout(spoel); spoel = setTimeout(spoelDoor, 450);
}
async function spoelDoor() {
  if (KOP) return spoelNaarServer();
  if (spoelt || !db) return;
  spoelt = true; let goed = false;
  const col = db.collection("data/users/" + mij);
  try {
    while (vuil.size || profVuil) {
      if (profVuil) { profVuil = false; try { await probeer(() => col.doc("profiel").set(JSON.parse(JSON.stringify(prof)))); } catch (x) { profVuil = true; throw x; } }
      const perProv = {};
      for (const id of vuil) (perProv[gem.get(id).p] ||= []).push(id);
      vuil.clear();
      for (const ids of Object.values(perProv)) ids.forEach(i => bezig.add(i));
      const werk = Object.entries(perProv);
      while (werk.length) {
        const [prov, ids] = werk[0], d = docId(prov), g = {};
        ids.forEach(i => { g[i] = rec(i); }); metFusie(g);
        /* update voegt samen, zodat een tweede apparaat niets van de rest overschrijft */
        try { await probeer(() => bestaat.has(d) ? col.doc(d).update({ g }) : col.doc(d).set({ g })); }
        catch (x) { werk.forEach(([, l]) => l.forEach(i => { bezig.delete(i); vuil.add(i); })); throw x; }
        bestaat.add(d); ids.forEach(i => bezig.delete(i)); werk.shift();
      }
    }
    sync = "Opgeslagen in je account"; toonSync();
    await deelKaart(); goed = true;
  } catch (x) {
    if (x?.code === "invalid_argument" || x?.code === "not_granted") naarLokaal("Je hebt hier geen schrijfrechten, dus je kaart wordt in deze browser bewaard.");
    else sync = x?.code === "quota_exceeded" ? "De opslag is vol, niet opgeslagen" : "Niet opgeslagen, controleer je verbinding";
    toonSync();
  } finally { spoelt = false; if (modus === "account" && (vuil.size || profVuil)) { clearTimeout(spoel); spoel = setTimeout(spoelDoor, goed ? 50 : 15000); } }
}
async function spoelNaarServer() {
  if (spoelt || modus !== "account") return; spoelt = true; let goed = false;
  try {
    while (vuil.size || profVuil) {
      const ids = [...vuil], p = profVuil, g = {}; vuil.clear(); profVuil = false; ids.forEach(i => { bezig.add(i); g[i] = rec(i); });
      try { await probeer(() => KOP.stuur(metFusie(g), p ? prof : null, ui.kaart)); KOP.verstuurd(); } catch (x) { ids.forEach(i => vuil.add(i)); profVuil ||= p; throw x; } finally { ids.forEach(i => bezig.delete(i)); }
    }
    goed = true; sync = KOP.syncTekst();
  } catch (x) { sync = x?.code === "uitgelogd" ? "Niet opgeslagen, log opnieuw in" : x?.code === "fout" ? x.message : "Geen verbinding, we proberen het zo opnieuw"; if (!ui.kaart) KOP.onthoud(Object.fromEntries([...vuil].map(i => [i, rec(i)])), profVuil ? prof : null); if (x?.code === "uitgelogd") KOP.verlopen(true); }
  finally { spoelt = false; toonSync(); if (vuil.size || profVuil) { clearTimeout(spoel); spoel = setTimeout(spoelDoor, goed ? 50 : 15000); } }
}
async function deelKaart() {           // alleen namen van gemeenten, en alleen als delen aan staat
  if (modus !== "account") return;
  const doc = db.doc("kaarten/" + mij);
  if (!prof.delen) { if (laatstGedeeld !== "") { await probeer(() => doc.delete()); laatstGedeeld = ""; } return; }
  const inhoud = { naam: prof.naam || "Iemand", g: alleG().map(g => g.id), w: alleW().map(g => g.id), n: telP() }, j = JSON.stringify(inhoud);
  if (j !== laatstGedeeld) { await probeer(() => doc.set(inhoud)); laatstGedeeld = j; }
}
function naarLokaal(waarom) {
  modus = "lokaal"; terugval = !!window.claude?.use && !KOP;
  if (!klaar) { const l = lees(); if (l) { S = neemOver(l.g); prof = l.prof || {}; } }
  klaar = true; vuil.clear(); bezig.clear(); profVuil = false; schrijf();
  sync = "Bewaard in deze browser"; toonSync(); teken();
  if (waarom) meld(waarom);
}
function neemStand(bron, p, zeker, klok) {   // stand uit het account, eigen onverzonden wijzigingen gaan voor
  const nieuw = neemOver(bron);
  for (const i of [...vuil, ...bezig]) if (S[i]) nieuw[i] = S[i]; else delete nieuw[i];
  const was = JSON.stringify([S, prof]), oudS = S;
  S = nieuw; if (klaar) for (const i of new Set([...Object.keys(oudS), ...Object.keys(S)])) vervaag(i, (oudS[i] || LEEG).s);
  if (!profVuil && (p || !klaar)) prof = JSON.parse(JSON.stringify(p || {}));
  if (zeker && !klaar) {
    klaar = true; modus = "account"; clearTimeout(klok); tijdOp = false;
    const l = lees();                  // eerder geweigerd door de server: lokale stand tonen en opnieuw proberen
    if (l?.t && isLeeg()) { S = neemOver(l.g); prof = { ...l.prof, delen: false }; try { localStorage.removeItem(LS); } catch {} bewaar(Object.keys(S), true); }
    if (!vuil.size && !profVuil) sync = KOP ? KOP.syncTekst() : "Opgeslagen in je account"; toonSync(); return teken();
  }
  if (was !== JSON.stringify([S, prof])) teken("extern");
}
const schoneKaart = k => ({ id: k.id, naam: String(k.naam || "Iemand").slice(0, 40), g: [...new Set(k.g.map(i => FUSIES[i] || i).filter(i => gem.has(i)))], w: (Array.isArray(k.w) ? k.w : []).map(i => FUSIES[i] || i).filter(i => gem.has(i)), n: +k.n || 0 });
const metOpschonen = () => { if (ui.met) { ui.met = ui.met.filter(i => kaarten.some(k => k.id === i)); if (!ui.met.length) ui.met = null; } };
async function verbind() {
  if (KOP) return KOP.verbind();
  const c = window.claude;
  if (!c?.use) return naarLokaal();
  const klok = setTimeout(() => { if (!klaar) { tijdOp = true; sync = "Verbinden duurt langer dan normaal"; toonSync(); teken(); } }, 10000);
  const [d, u] = await Promise.all([c.use("db"), c.use("user")].map(p => Promise.resolve(p).catch(() => null)));
  const id = d && u ? await u.id().catch(() => null) : null;
  if (!id) { clearTimeout(klok); return naarLokaal(); }
  if (await u.can("data.write").catch(() => null) === false) { clearTimeout(klok); return naarLokaal(); }
  db = d; mij = id;
  db.collection("data/users/" + mij).onSnapshot(snap => {
    const bron = {}; let p = null;
    for (const doc of snap.docs) { const v = doc.data() || {}; if (doc.id === "profiel") p = v; else if (doc.id.startsWith("p-")) { bestaat.add(doc.id); Object.assign(bron, v.g); } }
    neemStand(bron, p, !snap.metadata.fromCache, klok);
  }, () => { clearTimeout(klok); if (!klaar) naarLokaal("Je account is niet bereikbaar, dus je kaart wordt in deze browser bewaard."); else { sync = "Verbinding verloren, herlaad de pagina"; toonSync(); } });
  db.collection("kaarten").limit(300).onSnapshot(snap => {
    kaarten = snap.docs.map(x => ({ id: x.id, ...x.data() })).filter(k => {
      return k.id !== mij && Array.isArray(k.g);
    }).map(schoneKaart)
      .sort((a, b) => b.g.length - a.g.length);
    metOpschonen(); if (ui.tab === "samen") teken("extern");
  }, () => {});
}

/* ---------- wijzigen, met ongedaan maken ---------- */
let terug = null, meldKlok = null;
function meld(tekst, metTerug) {
  $("#melding span").textContent = tekst; $("#melding button").hidden = !metTerug; $("#melding").hidden = false;
  clearTimeout(meldKlok); meldKlok = setTimeout(() => { $("#melding").hidden = true; }, metTerug ? 7000 : 4000);
}
function magNog() { if (klaar) return true; meld("Je kaart wordt nog geladen, een ogenblik."); return false; }
function wijzig(nieuw, tekst, profiel) {   // nieuw: { id: rec }
  if (!magNog()) return false;
  const oud = {}, oudProf = { ...prof }; ui.beeld = null;
  if (!prof.sinds) { prof = { ...prof, sinds: vandaag() }; if (!profiel) profiel = {}; }
  const vroeger = ui.vroeger || !prof.klaar && !ui.kaart && ui.tab !== "toevoegen" || ui.stap > 0 || ui.snel && !ui.per || prof.sinds === vandaag();   // invullen achteraf
  for (const id in nieuw) { oud[id] = rec(id); const r = nieuw[id] = { ...LEEG, ...nieuw[id] };
    if (r.s !== "g") { r.t = ""; r.e = false; } else if (!r.t && oud[id].s !== "g") { r.t = vandaag(); r.e = vroeger; } if (r.s || r.p.length || r.b.length) S[id] = r; else delete S[id]; vervaag(id, oud[id].s); }
  if (profiel) prof = { ...prof, ...profiel };
  terug = { oud, prof: profiel ? oudProf : null };
  bewaar(Object.keys(nieuw), !!profiel); teken();
  if (tekst) meld(tekst, true);
  return true;
}
function draaiTerug() {
  if (!terug) return; const t = terug; terug = null; $("#melding").hidden = true;
  wijzig(t.oud, "", t.prof); if (t.prof) { prof = t.prof; bewaar([], true); teken(); } terug = null;
}
function zetStatus(id, s, stil) {
  const r = rec(id), g = gem.get(id);
  if (s !== "g" && (r.p.length || r.b.length)) return wijzig({ [id]: { ...LEEG, s } }, `${g.n} is van je kaart gehaald, met ${[r.p.length && mv(r.p.length, "plaats", "plaatsen"), r.b.length && mv(r.b.length, "bezoek", "bezoeken")].filter(Boolean).join(" en ")}`);
  return wijzig({ [id]: { ...r, s } }, stil ? "" : s === "g" ? `${g.n} staat op je kaart` : s === "w" ? `${g.n} staat op je verlanglijst` : `${g.n} is van je kaart gehaald`);
}
function zetPlaats(id, naam, stil) {
  const r = rec(id), aan = !r.p.includes(naam);
  return wijzig({ [id]: { ...r, s: aan ? "g" : r.s, p: aan ? [...r.p, naam] : r.p.filter(x => x !== naam) } }, stil ? "" : aan ? `${naam} staat op je kaart` : `${naam} is van je kaart gehaald`);
}
const zetItem = (it, stil) => it.naam ? zetPlaats(it.g, it.naam, stil) : zetStatus(it.g, geweest(it.g) ? "" : "g", stil);

/* ---------- kaart ---------- */
const cv = $("#kaart"), cx = cv.getContext("2d"), proef = document.createElement("canvas").getContext("2d");
const LO = 3.3, LA = 53.6, KX = 1000 * Math.cos(52.15 * Math.PI / 180);
const px = lon => (lon - LO) * KX, py = lat => (LA - lat) * 1000;
const naarGeo = (x, y) => ({ lon: x / KX + LO, lat: LA - y / 1000 });
let kijk = { x: 0, y: 0, s: 1 }, heel = null, K = {}, gemLijn, provLijn, alles, buren, vak = { w: 1, h: 1 }, dpr = 1, gepland = false;
const fades = new Map();
function kleuren() {
  const t = document.createElement("i"); document.body.append(t);
  for (const n of ["zee","buur","land","lijn","prov","oranje","geel","ander","half","ink","bg"]) { t.style.color = `var(--${n})`; K[n] = getComputedStyle(t).color; }
  t.remove(); K.nacht = matchMedia("(prefers-color-scheme:dark)").matches; const th = document.documentElement.dataset.theme; if (th) K.nacht = th === "dark";
}
function bouwKaart() {
  alles = new Path2D(); gemLijn = new Path2D(); provLijn = new Path2D();
  const randen = new Map();
  for (const g of G) {
    g.pad = new Path2D(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const r of g.r) {
      r.forEach(([lo, la], i) => { const x = px(lo), y = py(la); i ? g.pad.lineTo(x, y) : g.pad.moveTo(x, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
      g.pad.closePath();
      for (let i = 1; i < r.length; i++) { const a = r[i - 1].join(), b = r[i].join(), k = a < b ? a + "|" + b : b + "|" + a; (randen.get(k) || randen.set(k, [r[i - 1], r[i], new Set()]).get(k))[2].add(g); }
    }
    g.vak = [x0, y0, x1, y1]; g.x = px(g.l[0]); g.y = py(g.l[1]); g.lon = g.l[0]; g.lat = g.l[1]; alles.addPath(g.pad);
  }
  grenzen = [...randen.values()];
  for (const [a, b, wie] of randen.values()) {
    if (wie.size < 2) continue; const [p, q] = wie, doel = p.p === q.p ? gemLijn : provLijn;
    doel.moveTo(px(a[0]), py(a[1])); doel.lineTo(px(b[0]), py(b[1]));
  }
  /* buurlanden, grof: hun kust is een benadering, de grens zelf komt van de gemeenten */
  buren = new Path2D();
  [[3.37,51.37],[2.9,51.24],[2.4,51.05],[0,50.6],[0,47],[14,47],[14,54.6],[9,54.4],[8.6,53.88],[8.1,53.7],[7.2,53.67],[7.02,53.52],[7.05,53.36],[7.22,53.32],[7.2,53.24],[7,53.05],[6.7,52.75],[6.45,52.5],[6.35,52.1],[6,51.95],[5.75,51.75],[5.9,51.3],[5.5,51.45],[5.1,51.58],[4.7,51.55],[4.35,51.42],[4.26,51.37],[4.1,51.3],[3.8,51.26],[3.5,51.3]]
    .forEach(([lo, la], i) => i ? buren.lineTo(px(lo), py(la)) : buren.moveTo(px(lo), py(la)));
  buren.closePath();
}
const vakVan = gs => { const v = gs.map(g => g.vak); return [Math.min(...v.map(a => a[0])), Math.min(...v.map(a => a[1])), Math.max(...v.map(a => a[2])), Math.max(...v.map(a => a[3]))]; };
function past([x0, y0, x1, y1], w, h, m = .07, extra = 0) {
  const s = Math.min(w * (1 - 2 * m) / (x1 - x0), (h * (1 - 2 * m) - extra) / (y1 - y0));
  return { s, x: (x0 + x1) / 2 - w / 2 / s, y: (y0 + y1) / 2 - (h + extra) / 2 / s };
}
let vlucht = 0, wilHeel = true;        // wilHeel: heel Nederland blijft in beeld als de ruimte verandert
function vlieg(doel, direct, isHeel = false) {
  wilHeel = isHeel;
  const v = ++vlucht, a = { ...kijk }, t0 = performance.now(), duur = direct || matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 420;
  const w = vak.w, h = vak.h, mid = k => [k.x + w / 2 / k.s, k.y + h / 2 / k.s], [ax, ay] = mid(a), [bx, by] = mid(doel);
  const stap = t => {
    if (v !== vlucht) return; const f = duur ? Math.min(1, (t - t0) / duur) : 1, q = 1 - (1 - f) ** 3, s = a.s * (doel.s / a.s) ** q;
    kijk = { s, x: ax + (bx - ax) * q - w / 2 / s, y: ay + (by - ay) * q - h / 2 / s }; plan(); if (f < 1) requestAnimationFrame(stap);
  };
  duur ? requestAnimationFrame(stap) : stap(t0);
}
/* op een telefoon ligt het paneel als schuifblad over de kaart; dek is wat daardoor onderin wegvalt */
const smal = matchMedia("(max-width:660px)");
const dek = () => !smal.matches ? 56 : ui.blad === "half" ? vak.h * .55 : ui.snel ? 118 : 148;
const pasHeel = () => past(vakVan(G), vak.w, vak.h - dek(), .03);
const toonHeel = direct => { heel = pasHeel(); vlieg(heel, direct, true); };
const zoomOp = (gs, m = .2) => { if (!gs.length || !vak.w) return; const kop = smal.matches ? 58 : 0, h = vak.h - kop - (kop ? ui.sel ? 280 : dek() : 0), v = past(vakVan(gs), vak.w, h, m), s = Math.min(v.s, heel.s * 14); vlieg({ s, x: v.x + vak.w / 2 / v.s - vak.w / 2 / s, y: v.y + h / 2 / v.s - h / 2 / s - kop / s }); };
function schaal(f, sx = vak.w / 2, sy = vak.h / 2) {
  vlucht++; wilHeel = false; const s = Math.max(heel.s * .8, Math.min(heel.s * 40, kijk.s * f)), ux = kijk.x + sx / kijk.s, uy = kijk.y + sy / kijk.s;
  kijk = { s, x: ux - sx / s, y: uy - sy / s }; begrens(); plan();
}
function begrens() { const [x0, y0, x1, y1] = vakVan(G), w = vak.w / kijk.s, h = vak.h / kijk.s; kijk.x = Math.max(x0 - w * .7, Math.min(x1 - w * .3, kijk.x)); kijk.y = Math.max(y0 - h * .7, Math.min(y1 - h * .3, kijk.y)); }
function vervaag(id, was) { if (rec(id).s !== was) fades.set(id, performance.now()); }
function plan() { if (!gepland) { gepland = true; requestAnimationFrame(t => { gepland = false; tekenKaart(t); }); } }

function kleurVan(id) {                // null is nog niet geweest
  const wie = met();
  if (wie.length) {
    if (ui.zicht === "nieuw") return niemand(id, wie) ? tipIds.has(id) ? K.geel : null : K.half;
    const a = geweest(id), n = wie.filter(k => k.g.includes(id)).length; return a && n === wie.length ? K.oranje : a ? K.half : n ? K.ander : null;
  }
  const s = rec(id).s; if (ui.per) return s !== "g" ? null : bezocht(id) ? K.oranje : K.half;
  return s === "g" ? K.oranje : s === "w" ? K.geel : null;
}
/* tekent de kaart op elk canvas, ook voor de afbeelding */
const opOntdek = () => ui.tab === "ontdek" && ui.deel === "vind" && !ui.sel && !ui.lijst && !ui.prov;
let grenzen = [];                      // [punt, punt, gemeenten aan weerszijden]
const randVan = R => { if (!R.pad) { const in_ = new Set(R.g); R.pad = new Path2D(); for (const [a, b, wie] of grenzen) if ([...wie].filter(g => in_.has(g.id)).length === 1) { R.pad.moveTo(px(a[0]), py(a[1])); R.pad.lineTo(px(b[0]), py(b[1])); } } return R.pad; };
function schilder(c, w, h, k, r, o = {}) {
  const S1 = () => c.setTransform(r * k.s, 0, 0, r * k.s, -k.x * k.s * r, -k.y * k.s * r), S0 = () => c.setTransform(r, 0, 0, r, 0, 0);
  const X = x => (x - k.x) * k.s, Y = y => (y - k.y) * k.s, nu = performance.now(); let door = false;
  S0(); c.fillStyle = K.zee; c.fillRect(0, 0, w, h); S1(); c.lineJoin = c.lineCap = "round";
  const f = Math.min(2.2, Math.max(1, k.s / (heel?.s || k.s))) * (o.f || 1);
  for (const b of [34, 21, 10]) { c.strokeStyle = K.nacht ? "rgba(110,175,235,.09)" : "rgba(255,255,255,.12)"; c.lineWidth = b * f / k.s; c.stroke(alles); }
  c.fillStyle = K.buur; c.fill(buren);
  c.fillStyle = K.land; c.fill(alles);
  for (const g of G) {
    const kl = kleurVan(g.id), t0 = fades.get(g.id); if (!kl) { fades.delete(g.id); continue; }
    let a = 1; if (t0) { a = Math.min(1, (nu - t0) / 380); if (a < 1) door = true; else fades.delete(g.id); }
    c.globalAlpha = a; c.fillStyle = kl; c.fill(g.pad); c.globalAlpha = 1;
  }
  c.strokeStyle = K.lijn; c.lineWidth = .8 * (o.f || 1) / k.s; c.stroke(gemLijn);
  c.strokeStyle = K.prov; c.lineWidth = 1.7 * (o.f || 1) / k.s; c.stroke(provLijn);
  const rg = !o.kaal && opOntdek() && waar().R; if (rg) { c.strokeStyle = K.nacht ? "#fff" : "#0a2540"; c.lineWidth = 2.6 / k.s; c.stroke(randVan(rg)); }
  const sel = !o.kaal && ui.sel && gem.get(ui.sel);
  if (sel) { c.strokeStyle = K.nacht ? "#fff" : "#0a2540"; c.lineWidth = 3.2 / k.s; c.stroke(sel.pad); }
  S0();
  const vl = ui.met || ui.per ? [] : PROV.filter(p => V[p]?.img?.complete && provKlaar(p)).map(p => {
    const [x0, y0, x1, y1] = vakVan(G.filter(g => g.p === p)), q = G.filter(g => g.p === p).reduce((a, g) => Math.hypot(g.x - (x0 + x1) / 2, g.y - (y0 + y1) / 2) < Math.hypot(a.x - (x0 + x1) / 2, a.y - (y0 + y1) / 2) ? g : a), f = o.f || 1, b = 32 * f, h2 = 21 * f, x = X(q.x), y = Y(q.y);
    c.fillStyle = "#0a2540"; c.fillRect(x - 1.5 * f, y - 40 * f, 3 * f, 40 * f); c.beginPath(); c.arc(x, y, 3.5 * f, 0, 7); c.fill(); c.fillStyle = "#fff"; c.fillRect(x, y - 41 * f, b + 3 * f, h2 + 3 * f); c.drawImage(V[p].img, x + 1.5 * f, y - 39.5 * f, b, h2); return [x - 4, y - 42 * f, x + b + 5, y + 4];
  });
  if (o.kaal) return door;
  /* stippen en namen, op schermmaat */
  const bezet = [...vl], vrij = (x, y, b, hh) => { const v = [x - b / 2 - 3, y - hh, x + b / 2 + 3, y + hh]; if (bezet.some(q => v[0] < q[2] && v[2] > q[0] && v[1] < q[3] && v[3] > q[1])) return false; bezet.push(v); return true; };
  const zin = (x, y) => x > -30 && y > -10 && x < w + 30 && y < h + 10, sterk = k.s / heel.s;
  const stip = (x, y, st, vul) => { c.beginPath(); c.arc(x, y, st, 0, 7); c.fillStyle = vul; c.fill(); c.lineWidth = 1.6; c.strokeStyle = "#0a2540"; c.stroke(); };
  const naam = (t, x, y, maat, dik, donker) => { c.font = `${dik} ${maat}px Overpass, sans-serif`; c.lineWidth = 3; c.lineJoin = "round"; c.strokeStyle = donker ? "rgba(255,255,255,.85)" : "rgba(6,28,52,.8)"; c.strokeText(t, x, y); c.fillStyle = donker ? "#0a2540" : "#fff"; c.fillText(t, x, y); };
  c.textAlign = "center"; c.textBaseline = "middle";
  const punten = [];
  const ont = opOntdek() ? gevonden.slice(0, 12 + ui.hMeer) : [], accent = ui.lijst && LIJSTJES.find(l => l.id === ui.lijst) || ont.length && { items: [] };
  for (const x of ont) punten.push([x, x.n.split(",")[0], false, 5.5, SOORT[x.c][2]]);
  if (sel && sterk > 1.6 && !ui.lijst && !ont.length) for (const x of hl(sel.id)) if (x.eigen) punten.push([x, x.n.split(",")[0], false, 5.5, SOORT[x.c][2]]);
  if (accent) for (const it of accent.items) { const q = it.naam ? P.find(p => p.n === it.naam && p.g === it.g) : gem.get(it.g); if (q) punten.push([q, it.label, itemKlaar(it), 6]); }
  else if (sel && sterk > 1.6) for (const p of sel.plaatsen) if (p.kern || heeftPlaats(sel.id, p.n)) punten.push([p, p.kort, heeftPlaats(sel.id, p.n), sel.plaatsen.length > 40 && sterk < 6 ? 3 : 4.5]);
  if (!accent && !ui.met) for (const [id, q] of Object.entries(S)) if (!sel || id !== sel.id) for (const n of q.p) { const p = gem.get(id)?.opNaam.get(n); if (p) { const x = X(px(p.lon)), y = Y(py(p.lat)); if (zin(x, y)) stip(x, y, sterk > 3 ? 3.6 : 2.4, "#fff"); } }
  for (const [q, , aan, st, kl] of punten) { const x = X(px(q.lon)), y = Y(py(q.lat)); if (zin(x, y)) { stip(x, y, st, kl || (aan ? K.oranje : "#fff")); bezet.push([x - st, y - st, x + st, y + st]); } }
  for (const [q, t, , st] of punten) { const x = X(px(q.lon)), y = Y(py(q.lat)); if (!zin(x, y)) continue; c.font = "700 13px Overpass, sans-serif"; const b = c.measureText(t).width; for (const [dx, dy] of [[0, -st - 9], [0, st + 11], ...(accent ? [[st + 5 + b / 2, 1], [-st - 5 - b / 2, 1]] : [])]) if (vrij(x + dx, y + dy, b, 7)) { naam(t, x + dx, y + dy, 13, 700, !K.nacht); break; } }
  if (prof.thuis) { const p = gem.get(prof.thuis.g)?.opNaam.get(prof.thuis.n); if (p) { const x = X(px(p.lon)), y = Y(py(p.lat)); if (zin(x, y)) { c.beginPath(); c.moveTo(x, y - 10); c.lineTo(x + 9, y - 2); c.lineTo(x + 6, y - 2); c.lineTo(x + 6, y + 6); c.lineTo(x - 6, y + 6); c.lineTo(x - 6, y - 2); c.lineTo(x - 9, y - 2); c.closePath(); c.fillStyle = "#0b5cad"; c.strokeStyle = "#fff"; c.lineWidth = 3; c.stroke(); c.fill(); bezet.push([x - 10, y - 11, x + 10, y + 8]); } } }
  if (!punten.length || accent) {
    const rij = G.filter(g => zin(X(g.x), Y(g.y))).map(g => ({ g, b: (g.vak[2] - g.vak[0]) * k.s })).sort((a, b) => (kleurVan(b.g.id) ? 1 : 0) - (kleurVan(a.g.id) ? 1 : 0) || b.b - a.b);
    const maat = sterk > 3 ? 14 : 12.5; c.font = `600 ${maat}px Overpass, sans-serif`;
    if (!accent) for (const { g, b } of rij) { g.tb ||= c.measureText(g.n).width / maat; const br = g.tb * maat; if (br * 1.02 < b && vrij(X(g.x), Y(g.y), br, maat * .6)) naam(g.n, X(g.x), Y(g.y), maat, 600, kleurVan(g.id) || !K.nacht); }
  }
  c.font = "italic 600 15px Overpass, sans-serif"; c.fillStyle = "rgba(255,255,255,.62)";
  for (const [t, lo, la] of [["Noordzee", 3.95, 52.55], ...(sterk > 1.5 ? [["IJsselmeer", 5.31, 52.79]] : []), ["Duitsland", 7.25, 52.15], ["België", 4.7, 51.12]]) { const x = X(px(lo)), y = Y(py(la)); if (zin(x, y) && vrij(x, y, c.measureText(t).width, 8)) c.fillText(t, x, y); }
  return door;
}
function tekenKaart() { if (!heel) return; if (schilder(cx, vak.w, vak.h, kijk, dpr)) plan(); }
function meet() {
  const r = cv.getBoundingClientRect(); if (!r.width || !r.height || !G.length) return;
  const was = wilHeel, mx = kijk.x + vak.w / 2 / kijk.s, my = kijk.y + vak.h / 2 / kijk.s;
  vak = { w: r.width, h: r.height }; dpr = Math.min(3, devicePixelRatio || 1); cv.width = Math.round(vak.w * dpr); cv.height = Math.round(vak.h * dpr);
  heel = pasHeel(); if (!kijk.klaar && (was || kijk.s === 1)) { vlucht++; kijk = { ...heel }; } else { kijk.x = mx - vak.w / 2 / kijk.s; kijk.y = my - vak.h / 2 / kijk.s; }
  tekenKaart();
}
function opPunt(x, y) { return G.find(g => x >= g.vak[0] && x <= g.vak[2] && y >= g.vak[1] && y <= g.vak[3] && proef.isPointInPath(g.pad, x, y)); }
function raak(sx, sy) {
  for (const [r, n] of [[0, 1], [7, 8], [13, 8]]) for (let i = 0; i < n; i++) { const a = i / n * 6.283, g = opPunt(kijk.x + (sx + r * Math.cos(a)) / kijk.s, kijk.y + (sy + r * Math.sin(a)) / kijk.s); if (g) return g; }
}
/* slepen, knijpen, tikken */
const vingers = new Map(); let bewogen = false, knijp = 0;
const lok = ev => { const r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
cv.addEventListener("pointerdown", ev => { if (!heel) return; vlucht++; try { cv.setPointerCapture(ev.pointerId); } catch {} if (!vingers.size) bewogen = false; vingers.set(ev.pointerId, lok(ev)); if (vingers.size > 1) bewogen = true; $("#tip").hidden = true; });
cv.addEventListener("pointermove", ev => {
  if (!heel) return; const n = lok(ev), o = vingers.get(ev.pointerId);
  if (!o) { if (ev.pointerType === "mouse") wijs(n); return; }
  if (vingers.size === 1) { const dx = n[0] - o[0], dy = n[1] - o[1]; if (!bewogen && Math.hypot(dx, dy) < 6) return; bewogen = true; wilHeel = false; kijk.x -= dx / kijk.s; kijk.y -= dy / kijk.s; begrens(); plan(); vingers.set(ev.pointerId, n); }
  else {
    const [a, b] = [...vingers.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]), m0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    vingers.set(ev.pointerId, n); const [c, d] = [...vingers.values()], d1 = Math.hypot(c[0] - d[0], c[1] - d[1]), m1 = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2];
    kijk.x -= (m1[0] - m0[0]) / kijk.s; kijk.y -= (m1[1] - m0[1]) / kijk.s; if (d0 > 0) schaal(d1 / d0, ...m1);
  }
});
const los = ev => { const had = vingers.delete(ev.pointerId); if (had && ev.type === "pointerup" && !bewogen && !vingers.size) { const g = raak(...lok(ev)); if (g) tik(g); else if (smal.matches && ui.sel) naar(ui.tab); } };
cv.addEventListener("pointerup", los); cv.addEventListener("pointercancel", los); cv.addEventListener("pointerleave", () => { $("#tip").hidden = true; });
cv.addEventListener("wheel", ev => { ev.preventDefault(); if (heel) schaal(Math.exp(-Math.max(-120, Math.min(120, ev.deltaY)) * (ev.ctrlKey ? .012 : .0025)), ...lok(ev)); }, { passive: false });
cv.addEventListener("keydown", ev => { const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (s) { ev.preventDefault(); wilHeel = false; kijk.x += s[0] * 60 / kijk.s; kijk.y += s[1] * 60 / kijk.s; begrens(); plan(); } else if ("+=".includes(ev.key)) schaal(1.4); else if (ev.key === "-") schaal(1 / 1.4); });
function wijs([x, y]) {
  const g = opPunt(kijk.x + x / kijk.s, kijk.y + y / kijk.s), t = $("#tip"); t.hidden = !g; cv.style.cursor = g ? "pointer" : "grab"; if (!g) return;
  const r = rec(g.id); t.textContent = g.n + (ui.per && r.s === "g" ? (bezocht(g.id) ? ", " + inPeriode() : ", andere jaren of zonder datum") : r.s === "g" ? (r.p.length ? `, ${mv(r.p.length, "plaats", "plaatsen")}` : ", geweest") : r.s === "w" ? ", wil ik heen" : "");
  const b = t.offsetWidth; t.style.transform = `translate(${Math.max(4, Math.min(vak.w - b - 4, x - b / 2))}px,${y > 50 ? y - 42 : y + 24}px)`;
}
function tik(g) {
  if (ui.snel && ui.per) {              // met een jaar gekozen leg je dat jaar meteen vast
    if (bezocht(g.id)) return open(g.id); const r = rec(g.id), d = ui.per === "12" ? vandaag().slice(0, 4) : ui.per;
    return void wijzig({ [g.id]: { ...r, s: "g", b: [...r.b, { i: uid(), p: "", d, t: "" }] } }, `${g.n} staat in je logboek bij ${d}`);
  }
  if (ui.snel) { const r = rec(g.id); if (!r.p.length && !r.b.length) return void zetStatus(g.id, r.s === "g" ? "" : "g"); if (smal.matches) return meld(`${g.n} staat al op je kaart, met ${r.p.length ? mv(r.p.length, "plaats", "plaatsen") : mv(r.b.length, "bezoek", "bezoeken")}`); return open(g.id); }
  ui.tikt = true; ui.hoe = "kaart"; open(g.id);
}

/* ---------- schermen ---------- */
let ui = { tab: "kaart", sel: null, prov: null, lijst: null, met: null, zicht: "wie", km: 0, meerTips: false, per: null, datums: false, snel: false, stap: 0, buurt: false, pf: "", concept: null, tip: null, imp: null, kaart: null, vroeger: false, blad: "laag", hoe: "", tikt: false, ruim: 0, waar: "", soort: "", alles: false, deel: "vind", hMeer: 0, kies: null, plek: null, was: null };
const TABS = ["kaart", "ontdek", "toevoegen", "samen", "ik", "logboek", "importeren", "instellingen", ...(window.ToeristKoppeling ? ["account"] : [])];
const tabTitel = { kaart: "Kaart", ontdek: "Ontdek", toevoegen: "Toevoegen", samen: "Samen", ik: "Ik", logboek: "Logboek", importeren: "Importeren", instellingen: "Gegevens", account: "Account" };
const OUD = { ideeen: "ontdek", meer: "ik" }, HOORT = { logboek: "ik", importeren: "ik", instellingen: "ik", account: "ik" };   // oude adressen, en welke knop onderin oplicht
/* schuifblad op een telefoon: laag (alleen zoeken), kaart (één gemeente), half en vol */
function zetBlad(b) {
  ui.blad = b; $("#app").dataset.blad = b; $("#paneel").style.height = ""; if (!smal.matches || !heel || b === "vol" || b === "kaart") return;
  if (wilHeel) toonHeel(); else heel = pasHeel();
}
const zoomOntdek = () => { const w = waar(); w.soort === "alles" ? toonHeel() : zoomOp(w.thuis && gevonden.length ? [...new Set(gevonden.slice(0, 12).map(x => gem.get(x.g)))] : w.gs, .08); };
const inStart = () => klaar && !ui.kaart && ui.tab === "kaart" && !ui.sel && !ui.prov && !ui.datums && (isLeeg() && !prof.klaar || ui.stap > 0);
function naar(hash) { if (location.hash === "#" + hash) route(); else location.hash = hash; }
const open = id => { ui.concept = null; ui.pf = ""; ui.buurt = false; naar("gemeente-" + id); };
function route() {
  const h = location.hash.slice(1), m = h.match(/^gemeente-(.+)$/), v = h.match(/^provincie-(.+)$/), l = h.match(/^lijst-(.+)$/), vorig = ui.sel;
  ui.sel = ui.prov = ui.lijst = null; ui.datums = h === "datums"; if (ui.datums) ui.tab = "kaart"; $("#zoek").value = "";
  const id = m && (FUSIES[m[1]] || m[1]);
  const hoe = ui.hoe, tikt = ui.tikt; ui.hoe = ""; ui.tikt = false;
  if (id && gem.has(id)) {
    ui.sel = id; zetBlad(hoe || "kaart"); const g = gem.get(id);
    if (!smal.matches || !tikt) { if (vorig !== id) zoomOp([g], .24); ui.blijf = false; }
    else { ui.blijf = true; const y = (g.y - kijk.y) * kijk.s, vrij = vak.h - 290; if (y > vrij) vlieg({ ...kijk, y: kijk.y + (y - vrij) / kijk.s }); }   // de tik blijft in beeld, zonder te springen
  }
  else if (v && PROV.some(p => docId(p) === "p-" + v[1])) { ui.prov = PROV.find(p => docId(p) === "p-" + v[1]); ui.tab = "kaart"; zoomOp(G.filter(g => g.p === ui.prov), .08); }
  else if (l && LIJSTJES.some(x => x.id === l[1])) { ui.lijst = l[1]; ui.tab = "ontdek"; ui.deel = "lijst"; zoomOp(LIJSTJES.find(x => x.id === l[1]).items.map(i => gem.get(i.g)), .12); }
  else { const t = OUD[h] || h || "kaart"; if (TABS.includes(t)) ui.tab = t; if (heel && (vorig && !(smal.matches && ui.blijf) || ui.uit)) setTimeout(toonHeel, 0); }
  if (!ui.sel) zetBlad(ui.prov || ui.lijst || ui.tab === "samen" && ui.met || ui.tab === "ontdek" && ui.deel === "vind" ? "half" : ui.tab === "kaart" && !ui.datums ? "laag" : "vol");
  if (ui.tab !== "toevoegen" && !ui.sel) ui.was = null; if (!ui.sel && ui.tab === "ontdek" && !ui.lijst && ui.deel === "vind" && heel) setTimeout(zoomOntdek, 0);
  ui.uit = !!(ui.prov || ui.lijst || ui.tab === "ontdek" && !ui.sel); if (ui.tab !== "samen") ui.met = null; else if (ui.kaart && !ui.sel) KOP.wissel(null, true);
  teken(); $("#inhoud").scrollTop = 0;
}
const vinkKnop = (aan, attr, label, w) => `<button class="vink${w && !aan ? " w" : ""}" aria-pressed="${aan}" ${attr} aria-label="${e(label)}">${VINK}</button>`;
const gemRij = (g, extra) => { const r = rec(g.id); return `<li><button class="naam" data-a="open" data-v="${g.id}">${e(g.n)}<small>${extra ?? (r.p.length ? mv(r.p.length, "plaats", "plaatsen") : r.s === "w" ? "Wil ik heen" : r.s === "g" ? "Geweest" : "")}</small></button>${vinkKnop(r.s === "g", `data-a="vinkg" data-v="${g.id}" data-k="vg${g.id}"`, g.n + " geweest", r.s === "w")}</li>`; };
const terugKnop = (h, t) => `<button class="tekst" data-a="ga" data-v="${h}">‹ ${t}</button>`;
const REPO = "https://github.com/joszuijderwijk/toeristineigenland";
const voet = () => `<footer class="onder"><span>Dit is een project van <a href="https://joszuijderwijk.nl" target="_blank" rel="noopener">Jos Zuijderwijk</a>. <a href="${REPO}" target="_blank" rel="noopener">Broncode op GitHub</a>, MIT-licentie. <a href="${REPO}/blob/main/BRONNEN.md" target="_blank" rel="noopener">Kaartgegevens</a> van CBS en Kadaster.</span><span data-sync>${e(sync)}</span></footer>`;
const toonSync = () => document.querySelectorAll("[data-sync]").forEach(x => { x.textContent = sync; });

function mijlpaal() {
  const n = alleG().length, rij = PROV.map(p => { const l = G.filter(g => g.p === p); return { p, open: l.filter(g => !geweest(g.id)).length, tot: l.length }; });
  const bijna = rij.filter(r => r.open && r.open <= r.tot * .4).sort((a, b) => a.open - b.open)[0], af = rij.filter(r => !r.open);
  if (n === G.length) return "Je hebt heel Nederland gezien";
  if (bijna) return `Nog ${mv(bijna.open, "gemeente", "gemeenten")} en ${bijna.p} is compleet`;
  const nieuw = rij.filter(r => r.open === r.tot).length;
  if (nieuw) return nieuw === 1 ? `Alleen ${rij.find(r => r.open === r.tot).p} is nog onbekend terrein` : `Nog ${nieuw} provincies te ontdekken`;
  const doel = [25, 50, 75, 100, 150, 200, 250, 300, G.length].find(d => d > n);
  return `Nog ${doel - n} tot ${doel} gemeenten`;
}
const schermen = {
  kaart() {
    if (!klaar) return `<h2>Je kaart wordt opgehaald</h2><p class="stil">${tijdOp ? "Het duurt langer dan normaal. Je kunt de kaart alvast bekijken." : "Een ogenblik."}</p>`;
    if (inStart()) return begin();
    const b = alleB().filter(x => x.d).sort((a, c) => c.d.localeCompare(a.d)).slice(0, 3), zd = zonderDatum().length;
    return `${KOP ? KOP.kaartKop() + KOP.strook() : ""}${terugval ? `<p class="waarschuwing">Je kaart staat alleen in deze browser. Maak af en toe een back-up onder Ik.</p>` : ""}
    ${oudeKaart()}
    ${ui.per ? periodeScherm() : `<h2>${isLeeg() ? "Tik je eerste gemeente aan" : e(mijlpaal())}</h2>
    ${isLeeg() ? `<p class="stil">Kies er een op de kaart, of zoek een plaats hierboven.</p>` : ""}`}
    ${volgende()}
    <h3>Per provincie</h3>${PROV.map(p => { const l = G.filter(g => g.p === p), n = l.filter(g => bezocht(g.id)).length; return `<button class="balk pr" data-a="ga" data-v="provincie-${docId(p).slice(2)}">${vlag(p)}<span>${p}</span><u><b style="width:${n / l.length * 100}%"></b></u><span>${n}/${l.length}</span></button>`; }).join("")}
    ${zd ? `<button class="tekst" data-a="ga" data-v="datums">${mv(zd, "gemeente heeft", "gemeenten hebben")} nog geen jaartal. Aanvullen</button>` : ""}
    ${b.length && !ui.per ? `<h3>Laatst geweest</h3>${b.map(bezoekRij).join("")}` : ""}`;
  },
  logboek() { return terugKnop("ik", "Ik") + schermen.logboekLijst(); },
  logboekLijst() {
    const alleen = ui.per, b = alleB().sort((a, c) => (c.d || "0").localeCompare(a.d || "0")), jr = {}; b.forEach(x => { const j = x.d.slice(0, 4); if (j) jr[j] = (jr[j] || 0) + 1; });
    const js = Object.keys(jr).sort(), mx = Math.max(...Object.values(jr), 1);
    const zien = b.filter(x => inPer(x.d));
    if (!b.length) return `<h2>Je logboek is nog leeg</h2><p>Leg vast wanneer je ergens was en wat je deed. Alleen een jaartal mag ook.</p><button class="knop" data-a="ga" data-v="toevoegen">Eerste bezoek toevoegen</button>${alleG().length ? `<h3>Al op je kaart</h3><ul class="lijst">${alleG().slice(0, 8).map(g => gemRij(g)).join("")}</ul>` : ""}`;
    let kop = ""; return `<h2>${mv(zien.length, "bezoek", "bezoeken")} ${alleen ? inPeriode() : "in je logboek"}</h2>
    <div class="jaren">${js.map(j => `<button data-a="jaar" data-v="${j}" data-k="j${j}" aria-pressed="${ui.per === j}" aria-label="${j}: ${jr[j]}">${jr[j]}<i style="height:${jr[j] / mx * 62}px"></i>${j}</button>`).join("")}</div>${alleen ? `<button class="tekst" data-a="alles">Alle jaren tonen</button>` : ""}
    ${zien.slice(0, 400).map(x => { const j = x.d.slice(0, 4) || "Zonder datum", h = j !== kop ? `<h3>${j}</h3>` : ""; kop = j; return h + bezoekRij(x); }).join("")}`;
  },
  ontdek() {
    if (ui.lijst) { const l = LIJSTJES.find(x => x.id === ui.lijst), n = l.items.filter(itemKlaar).length;
      return `${terugKnop("ontdek", "Ontdek")}<h2>${l.titel}</h2><p class="stil">${n === l.items.length ? "Compleet. Je hebt ze allemaal gezien." : `${n} van ${l.items.length} gezien`}</p><ul class="lijst">${l.items.map((it, i) => `<li><button class="naam" data-a="open" data-v="${it.g}">${e(it.label)}<small>${e(it.naam && it.naam !== it.label ? it.naam + ", " + gem.get(it.g).n : it.naam && gem.get(it.g).n !== it.naam ? "gemeente " + gem.get(it.g).n : gem.get(it.g).p)}</small></button>${vinkKnop(itemKlaar(it), `data-a="item" data-v="${i}" data-k="it${i}"`, it.label + " geweest")}</li>`).join("")}</ul>`; }
    const nb = bewaard().length + alleW().filter(g => !rec(g.id).h.some(x => x[0] === "w")).length;
    return `<div class="keuze" role="group" aria-label="Onderdeel" style="margin-top:4px">${[["vind", "Ontdekken"], ["later", `Bewaard${nb ? ` (${nb})` : ""}`], ["lijst", "Lijstjes"]].map(([v, t]) => `<button class="vol" data-a="deel" data-v="${v}" data-k="de${v}" aria-pressed="${ui.deel === v}">${t}</button>`).join("")}</div>${ui.deel === "later" ? bewaardScherm() : ui.deel === "lijst" ? lijstjesScherm() : vindScherm()}`;
  },
  toevoegen: () => toevoegScherm(),
  samen() {
    if (met().length) return vergelijkScherm(); if (KOP?.uitgenodigd()) return `<h2>Je bent uitgenodigd</h2>${KOP.samen()}`;
    return `<h2>Met wie deel je je kaart?</h2>
    ${KOP ? KOP.samen() : modus === "account" ? `<p class="wieziet ${prof.delen ? "aan" : ""}">${prof.delen ? "Zichtbaar voor iedereen die deze pagina mag openen." : "Je kaart is privé. Alleen jij ziet hem."}</p>
      <div class="doos"><label for="mijnnaam" style="font-weight:600">Je naam op de kaart</label><input id="mijnnaam" maxlength="40" value="${e(prof.naam || "")}" placeholder="Bijvoorbeeld Jos" autocomplete="nickname">
      <label class="schakel"><input type="checkbox" id="delen" ${prof.delen ? "checked" : ""}>Mijn kaart laten zien</label>${zichtUitleg}</div>
      <h3>Wie doet er mee?</h3>${kaarten.length ? kaartLijst() : `<p class="stil">Nog niemand. Nodig iemand uit voor deze pagina en vraag diegene ook Mijn kaart laten zien aan te zetten.</p>`}<div class="rij"><claude-share></claude-share></div>`
      : `<p class="stil">Vergelijken werkt als je bent ingelogd en op deze pagina mag bewaren. Een afbeelding maken kan altijd.</p>`}
    <h3>Afbeelding van je kaart${ui.per ? ` ${inPeriode()}` : ""}</h3>${ui.beeld ? `<img class="voorbeeld" src="${ui.beeld}" alt="Je kaart met ${alleG().length} gemeenten">${down ? `<button class="knop" data-a="bewaarbeeld">Afbeelding bewaren</button>` : `<p class="stil">Houd de afbeelding ingedrukt, of klik er met rechts op, om hem te bewaren.</p>`}` : `<p class="stil">Voor een appgroep of Instagram. Kies op de kaart een jaar en je maakt een jaaroverzicht.</p><button class="knop licht" data-a="beeld">Maak een afbeelding</button>`}
    <h3>Als tekst</h3><p class="doos" style="display:block">${e(deelTekst())}</p><button class="knop licht" data-a="kopieer">Tekst kopiëren</button>`;
  },
  ik() {
    const n = alleG().length, b = alleB().length, af = PROV.filter(provKlaar).length, gz = Object.values(S).reduce((t, r) => t + r.h.filter(x => x[0] === "g").length, 0);
    const rij = (h, t, klein) => `<li><button class="naam pijl" data-a="ga" data-v="${h}">${t}<small>${klein}</small></button></li>`;
    return `<h2>${prof.naam ? `Hoi ${e(prof.naam)}` : "Jouw kaart"}</h2>${KOP ? KOP.kort() : terugval || modus === "lokaal" ? `<p class="stil">Je kaart staat alleen in deze browser.</p>` : `<p class="stil">Je bent ingelogd met je Claude-account. Je kaart wordt vanzelf bewaard.</p>`}
    <div class="trio"><div style="background:${K.oranje}"><b>${n}</b>gemeenten</div><div style="background:${K.geel}"><b>${telP()}</b>plaatsen</div><div style="background:${K.ander};color:#00231f"><b>${gz}</b>highlights</div></div>
    <ul class="lijst menu">${ui.kaart ? "" : rij("logboek", "Logboek", b ? mv(b, "bezoek", "bezoeken") : "Wanneer was je waar")}${KOP?.binnen() ? rij("account", "Account", "Wachtwoord, naam en uitloggen") : ""}
      ${rij("importeren", "Importeren", "Google Maps-tijdlijn, foto's of een back-up")}${rij("instellingen", "Woonplaats en gegevens", `${prof.thuis ? e(prof.thuis.n) + ", back-up" : "Woonplaats, back-up"} en wissen`)}</ul>
    ${ui.kaart ? "" : `<button class="tekst" data-a="startvragen">Startvragen opnieuw doorlopen</button>`}`;
  },
  importeren() {
    if (ui.kaart) return nietHier();
    return `${terugKnop("ik", "Ik")}<h2>Importeren</h2><p class="stil">Kies je tijdlijn uit Google Maps, foto's met een locatie (JPG) of een back-up. Alles wordt in je browser gelezen. Er gaat geen bestand naar een server.</p>
    <label class="knop" for="bestand" style="cursor:pointer">Bestanden kiezen</label><input id="bestand" type="file" accept=".json,application/json,image/jpeg" multiple style="position:absolute;opacity:0;width:1px;height:1px">
    ${ui.imp ? importScherm() : `<details open><summary class="tekst">Zo haal je je tijdlijn uit Google Maps</summary><p>Android: Instellingen van je telefoon, Locatie, Locatieservices, Tijdlijn, en kies Tijdlijngegevens exporteren.</p><p>iPhone: open Google Maps, tik op je profielfoto, Instellingen, Persoonlijke content, en kies Tijdlijngegevens exporteren.</p><p class="stil">De namen kunnen per telefoon en versie iets verschillen.</p></details>`}`;
  },
  instellingen() {
    if (ui.kaart) return nietHier();
    return `${terugKnop("ik", "Ik")}<h2>Woonplaats en gegevens</h2>
    <h3>Waar woon je?</h3>${prof.thuis ? `<div class="rij"><strong>${e(prof.thuis.n)}</strong><button class="tekst" data-a="thuisweg">Wijzigen</button></div>` : `${kiezer("thuis", "Zoek je woonplaats")}`}
    <h3>Back-up</h3><div class="rij">${down ? `<button class="knop licht" data-a="backup">Back-up bewaren</button>` : ""}<button class="knop licht" data-a="backupkopie">Back-up kopiëren</button></div><p class="stil klein" style="margin-top:8px">Een gekopieerde back-up plak je in een .json-bestand. Dat lees je bij Importeren weer in.</p>
    <h3>Opslag</h3><p class="stil">${modus === "account" ? KOP ? KOP.opslagTekst() : "Je kaart staat in je eigen, afgeschermde deel van deze pagina. Je ziet dezelfde stand op elk apparaat waarop je bent ingelogd. Andere bezoekers kunnen er niet bij." : modus === "lokaal" ? "Je kaart staat alleen in deze browser. Wis je je browsergegevens, dan is hij weg." : "Je kaart wordt nog geladen."}</p>
    ${ui.wis ? `<div class="doos"><p style="margin:0"><strong>Alles wissen?</strong> Je gemeenten, plaatsen, bezoeken en verlanglijst verdwijnen.</p><div class="rij"><button class="knop gevaar" data-a="wisecht">Ja, wis alles</button><button class="knop licht" data-a="wisniet">Annuleren</button></div></div>` : `<button class="knop gevaar" data-a="wis">Alles wissen</button>`}`;
  },
  account: () => KOP ? KOP.account() : `<p class="stil">Een ogenblik.</p>`,
};
const nietHier = () => `<h2>Dit hoort bij je eigen kaart</h2><p>Je bekijkt nu een gedeelde kaart.</p><button class="knop" data-a="wissel" data-v="">Naar mijn eigen kaart</button>`;
/* één duidelijke volgende stap, bovenaan de kaart */
function volgende() {
  if (ui.per || ui.kaart || isLeeg()) return ""; if (!prof.thuis) return `<div class="doos stap"><strong>Waar woon je?</strong><p>Dan zie je wat er dichtbij nog te ontdekken is.</p><button class="knop" data-a="ga" data-v="instellingen">Woonplaats kiezen</button></div>`;
  const x = vondsten({ gs: G, thuis: thuisPlek() }).find(y => !hStand(y)); if (!x) return "";
  return `<div class="doos stap"><strong>Dichtbij en nog nieuw</strong>${hRij(x)}<button class="tekst" data-a="ga" data-v="ontdek">Meer ontdekken</button></div>`;
}
/* ---------- ontdekken ---------- */
const thuisOfPlek = () => ui.waar === "plek" && ui.plek ? ui.plek : ui.waar === "" ? thuisPlek() : null;
function waar() {                      // de keuzelijst: in de buurt, heel Nederland, een regio of een provincie
  const [s, id] = ui.waar.split(":"), R = s === "r" && REGIO.find(x => x.id === id); if (R) return { soort: "regio", R, gs: R.g.map(i => gem.get(i)) };
  if (s === "p") return { soort: "prov", p: id, gs: G.filter(g => g.p === id) };
  const th = thuisOfPlek(); if (th) return { soort: "buurt", thuis: th, gs: G.map(g => ({ g, d: afstand(th, g) })).sort((a, b) => a.d - b.d).slice(0, 14).map(x => x.g) };
  return { soort: "alles", gs: G };
}
const dagGetal = (t => () => t)(vandaag().split("-").reduce((a, b) => a * 31 + +b, 7) % 997), husselen = x => (x.k.length * 7919 + x.g.length * 104729 + x.k.charCodeAt(0) * dagGetal()) % 1009;
function vondsten(w) {
  const th = w.thuis, bron = th ? G : w.gs, l = bron.filter(g => ui.alles || !geweest(g.id)).flatMap(g => hl(g.id)).filter(x => !ui.soort || x.c === ui.soort).filter(x => hStand(x) !== "g");
  return th ? l.map(x => ({ x, d: afstand(th, gem.get(x.g)) + x.r * 1.5 })).sort((a, b) => a.d - b.d).map(y => y.x) : l.sort((a, b) => a.r - b.r || husselen(a) - husselen(b));
}
const kmVan = x => { const th = thuisOfPlek() || thuisPlek(); return th ? Math.round(afstand(th, x)) : null; };
const plekTekst = x => { const g = gem.get(x.g), k = kmVan(x); return [x.p && x.p !== g.n ? `${x.p}, ${g.n}` : g.n, k ? `${k} km` : ""].filter(Boolean).join(", "); };
const hRij = x => `<div class="hl">${soortBeeld(x.c)}<button class="naam" data-a="openh" data-v="${x.g}"><b>${e(x.n)}</b><small>${e(x.t)}</small><small class="plek">${e(plekTekst(x))}</small></button><button class="vink ster" data-a="hw" data-v="${x.g}" data-h="${x.k}" data-k="hw${x.g}${x.k}" aria-pressed="${hStand(x) === "w"}" aria-label="${e(x.n)} bewaren">${STER}</button></div>`;
let gevonden = [];                     // wat er nu als stip op de kaart staat
function vindScherm() {
  const w = waar(), l = gevonden = vondsten(w), toon = 12 + ui.hMeer, R = w.R, opt = (v, t) => `<option value="${e(v)}"${ui.waar === v ? " selected" : ""}>${e(t)}</option>`, k = ui.kies && H[ui.kies.g]?.find(x => x.k === ui.kies.k);
  const n = R ? R.g.filter(geweest).length : 0;
  return `<label class="waar"><span>Waar</span><select id="waar">${thuisPlek() ? opt("", `Dicht bij ${thuisPlek().n}`) : ""}${ui.plek ? opt("plek", "Dicht bij waar ik nu ben") : navigator.geolocation ? opt("gps", "Dicht bij waar ik nu ben") : ""}${opt(thuisPlek() ? "nl" : "", "Heel Nederland")}<optgroup label="Regio's">${[...REGIO].sort((a, b) => nl(a.n, b.n)).map(x => opt("r:" + x.id, x.n)).join("")}</optgroup><optgroup label="Provincies">${PROV.map(p => opt("p:" + p, p)).join("")}</optgroup></select></label>
  <div class="chips schuif" role="group" aria-label="Soort"><button class="chip" data-a="soort" data-v="" data-k="so" aria-pressed="${!ui.soort}">Alles</button>${Object.entries(SOORT).filter(([c]) => c !== "z").map(([c, [t]]) => `<button class="chip" data-a="soort" data-v="${c}" data-k="so${c}" aria-pressed="${ui.soort === c}">${t}</button>`).join("")}</div>
  ${R ? `<div class="regio"><p>${e(R.t)}</p><div class="balk" style="grid-template-columns:minmax(0,1fr) auto;padding:0;min-height:30px"><u><b style="width:${n / R.g.length * 100}%"></b></u><span>${n} van ${R.g.length} gemeenten</span></div>${R.z ? muziekRij({ n: R.z[0], t: R.z[1] }) : ""}</div>` : PZ[w.p] ? `<div class="regio">${muziekRij({ n: PZ[w.p][0], t: PZ[w.p][1] })}</div>` : ""}
  ${k ? `<div class="doos stap"><strong>Hier ga je heen</strong>${hRij(k)}<div class="rij"><button class="knop licht" data-a="kiesvoor" data-k="kv">Andere keuze</button><button class="tekst" data-a="kiesweg">Sluiten</button></div></div>` : ""}
  ${l.length ? l.slice(0, toon).map(hRij).join("") : `<p class="stil" style="margin-top:12px">Niets gevonden. ${ui.alles ? "Kies een andere soort of plek." : "Je bent hier overal al geweest. Zet hieronder je eigen gemeenten erbij."}</p>`}
  <div class="rij" style="margin-top:10px">${l.length > toon ? `<button class="knop licht" data-a="hmeer" data-k="hm">Meer tonen</button>` : ""}${l.length > 1 && !k ? `<button class="knop licht" data-a="kiesvoor" data-k="kv">Kies voor mij</button>` : ""}</div>
  <label class="schakel"><input type="checkbox" id="ookgezien" ${ui.alles ? "checked" : ""}>Ook gemeenten waar ik al was</label>
  <p class="stil klein">Een persoonlijke selectie. Kijk vooraf even of het open is. Mist er iets of klopt er iets niet? ${uitLink(REPO + "/issues", "Laat het weten")}.</p>`;
}
const muziekRij = x => `<p class="muziek">${soortBeeld("z")}<span><b>${e(x.n)}</b><small>${x.van && !(x.n + x.t).includes(x.van.slice(0, 6)) ? `${e(x.van)}: ` : ""}${e(x.t)}</small></span>${uitLink(luister(x.n), "Luister", "knop licht")}</p>`;
const bewaard = () => Object.keys(S).flatMap(id => (H[id] || []).filter(x => hStand(x) === "w"));
function bewaardScherm() {
  gevonden = []; const h = bewaard(), w = alleW().filter(g => !rec(g.id).h.some(x => x[0] === "w")), th = thuisPlek(); if (th) h.sort((a, b) => afstand(th, a) - afstand(th, b));
  if (!h.length && !w.length) return `<h2>Nog niets bewaard</h2><p>Tik bij een highlight op de ster. Hier staat dan je lijstje voor een vrije dag.</p><button class="knop" data-a="deel" data-v="vind">Ontdekken</button>`;
  return `${h.length ? `<h2>Wil je nog zien</h2>${h.map(hRij).join("")}` : ""}${w.length ? `<h3>${h.length ? "Ook op je verlanglijst" : "Je verlanglijst"}</h3><ul class="lijst">${w.map(g => gemRij(g, g.p)).join("")}</ul>` : ""}`;
}
const lijstjesScherm = () => { gevonden = []; return `<h2>Lijstjes om af te werken</h2>${LIJSTJES.map(l => { const n = l.items.filter(itemKlaar).length; return `<button class="balk" style="grid-template-columns:minmax(0,10.500em) minmax(0,1fr) 3.200em" data-a="ga" data-v="lijst-${l.id}"><span>${l.titel}</span><u><b style="width:${n / l.items.length * 100}%"></b></u><span>${n}/${l.items.length}</span></button>`; }).join("")}
  <h3>Regio's</h3>${REGIO.map(x => ({ x, n: x.g.filter(geweest).length })).sort((a, b) => b.n / b.x.g.length - a.n / a.x.g.length).slice(0, ui.hMeer ? 99 : 6).map(({ x, n }) => `<button class="balk" style="grid-template-columns:minmax(0,10.500em) minmax(0,1fr) 3.200em" data-a="regio" data-v="${x.id}"><span>${e(x.n)}</span><u><b style="width:${n / x.g.length * 100}%"></b></u><span>${n}/${x.g.length}</span></button>`).join("")}${ui.hMeer ? "" : `<button class="tekst" data-a="hmeer">Alle ${REGIO.length} regio's</button>`}
  <h3>Vlaggen verzamelen</h3><p class="stil">Was je in elke gemeente van een provincie, dan staat de vlag op je kaart.</p><div class="vlaggen">${PROV.map(p => { const o = G.filter(g => g.p === p && !geweest(g.id)).length; return `<button data-a="ga" data-v="provincie-${docId(p).slice(2)}" class="${o ? "" : "af"}">${vlag(p, "groot")}<span>${p}</span><small>${o ? `nog ${o}` : "compleet"}</small></button>`; }).join("")}</div>`; };

/* ---------- toevoegen: waar, wanneer, wat ---------- */
function toevoegScherm() {
  const w = ui.was; if (!w) { const l = alleB().filter(x => x.d).sort((a, c) => c.d.localeCompare(a.d)).slice(0, 3);
    return `<h2>Waar was je?</h2>${kiezer("was", "Zoek een plaats")}${ui.kwas ? "" : `${navigator.geolocation ? `<button class="knop licht breed" data-a="hier" data-k="hier" style="margin-top:12px">Ik ben er nu</button>` : ""}<div class="ofzo"><button class="tekst" data-a="opkaart">Meer gemeenten aantikken op de kaart</button><button class="tekst" data-a="ga" data-v="importeren">Google Maps-tijdlijn inlezen</button></div>${l.length ? `<h3>Laatst toegevoegd</h3>${l.map(bezoekRij).join("")}` : ""}`}`; }
  const g = gem.get(w.g), nu = +vandaag().slice(0, 4), h = hl(w.g);
  return `<div class="gelukt"><i>${VINK}</i><h2>${e(w.n || g.n)} staat op je kaart</h2></div>
    <h3>Wanneer was dat?</h3><div class="chips">${[[vandaag(), "Vandaag"], [gisteren(), "Gisteren"], ...[0, 1, 2, 3].map(i => [String(nu - i), i ? String(nu - i) : "Eerder dit jaar"]), ["", "Weet ik niet meer"]].map(([v, t]) => `<button class="chip" data-a="wanneer" data-v="${v}" data-k="wa${v}" aria-pressed="${w.d === v}">${t}</button>`).join("")}</div>
    ${h.length ? `<h3>Wat heb je gezien?</h3>${h.slice(0, 6).map(hVink).join("")}` : ""}
    <div class="rij" style="margin-top:16px"><button class="knop" data-a="nogeen">Nog een plaats</button><button class="knop licht" data-a="openh" data-v="${w.g}">Naar ${e(g.n)}</button></div>`;
}
const gisteren = () => { const d = new Date(); d.setDate(d.getDate() - 1); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-"); };
const hVink = x => `<div class="hl">${soortBeeld(x.c)}<span class="naam">${uitLink(wikiZoek(x.w), `<b>${e(x.n)}</b>`)}<small>${e(x.t)}</small></span>${hStand(x) === "g" ? "" : `<button class="vink ster" data-a="hw" data-v="${x.g}" data-h="${x.k}" data-k="hw${x.g}${x.k}" aria-pressed="${hStand(x) === "w"}" aria-label="${e(x.n)} bewaren">${STER}</button>`}${vinkKnop(hStand(x) === "g", `data-a="hg" data-v="${x.g}" data-h="${x.k}" data-k="hg${x.g}${x.k}"`, x.n + " gezien")}</div>`;
function kiesWas(g, n) { const r = rec(g), nieuw = r.s !== "g"; if (!wijzig({ [g]: { ...r, s: "g", p: n && !r.p.includes(n) ? [...r.p, n] : r.p } }, "")) return; ui.was = { g, n, d: null, i: "", nieuw }; teken(); $("#inhoud").scrollTop = 0; if (!smal.matches) zoomOp([gem.get(g)], .3); }
async function waarBenIk() { try { const c = (await new Promise((ja, nee) => navigator.geolocation.getCurrentPosition(ja, nee, { timeout: 12000, maximumAge: 300000 }))).coords; return { lat: c.latitude, lon: c.longitude }; } catch (x) { meld(x?.code === 1 ? "Je browser geeft je locatie niet door. Zoek de plaats op naam." : "Je locatie is nu niet te vinden. Zoek de plaats op naam."); return null; } }
const zichtUitleg = `<dl class="zicht"><dt>Anderen zien</dt><dd>je naam, je gemeenten, je verlanglijst en je aantal plaatsen</dd><dt>Blijft privé</dt><dd>welke plaatsen, je woonplaats, datums en notities</dd></dl>`;
const kaartLijst = () => `<ul class="lijst">${kaarten.filter(x => x.id !== "gast").map(x => `<li><button class="naam" data-a="met" data-v="${e(x.id)}">${e(x.naam)}<small>${mv(x.g.length, "gemeente", "gemeenten")}, waarvan ${x.g.filter(geweest).length} samen</small></button><button class="knop licht" data-a="nieuwmet" data-v="${e(x.id)}">Nog nieuw</button></li>`).join("")}</ul>`;
/* plekken waar niemand van jullie nog was: wensen eerst, dan dichtbij, dan bekende uitjes */
let tipIds = new Set();
function tips() {
  const wie = met(), th = thuisPlek();
  const l = G.filter(g => niemand(g.id, wie)).map(g => ({ g, d: th ? afstand(th, g) : null, w: [rec(g.id).s === "w" && "jij", ...wie.filter(k => k.w.includes(g.id)).map(k => k.naam)].filter(Boolean), u: hl(g.id).slice(0, 2).map(x => x.n) }))
    .filter(x => !ui.km || !th || x.d <= ui.km).sort((a, b) => b.w.length - a.w.length || (th ? a.d - b.d : b.u.length - a.u.length || nl(a.g.n, b.g.n)));
  tipIds = new Set(l.map(x => x.g.id)); return l;
}
const wensTekst = (w, tot) => w.length === tot && tot === 2 ? "Jullie willen hier allebei heen" : w.length === tot ? "Jullie willen hier allemaal heen" : w.length === 1 && w[0] === "jij" ? "Jij wilt hierheen" : `${namen(w)} ${w.length === 1 ? "wil" : "willen"} hierheen`;
const STER = '<i><svg viewBox="0 0 24 24"><path d="M12 4l2.500 5.200 5.700.8-4.100 4 1 5.700L12 17l-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/></svg></i>';
function vergelijkScherm() {
  const wie = met(), n = wie.length, een = n === 1, nm = een ? wie[0].naam : "", mijn = alleG().map(g => g.id), samen = mijn.filter(i => wie.every(k => k.g.includes(i))).length;
  const anderen = new Set(wie.flatMap(k => k.g)), zij = [...anderen].filter(i => !geweest(i)).length, l = tips(), th = thuisPlek(), tot = n + 1, toon = ui.meerTips ? 60 : 8;
  const gids = alleW().filter(g => anderen.has(g.id)), rest = kaarten.filter(k => k.id !== "gast");
  return `<div class="terugkop"><button class="tekst" data-a="met" data-v="">‹ Samen</button><h2>${een ? `Jij en ${e(nm)}` : `Jij, ${e(namen(wie.map(k => k.naam)))}`}</h2></div>
  ${ui.met.includes("gast") && KOP ? KOP.gast() : ""}
  ${rest.length > 1 || rest.length && wie.some(k => k.id === "gast") ? `<div class="chips" role="group" aria-label="Met wie">${rest.map(k => `<button class="chip" data-a="metbij" data-v="${e(k.id)}" data-k="mb${e(k.id)}" aria-pressed="${ui.met.includes(k.id)}">${e(k.naam)}</button>`).join("")}</div>` : ""}
  <div class="keuze twee" role="group" aria-label="Wat toont de kaart"><button data-a="zicht" data-v="wie" data-k="zw" aria-pressed="${ui.zicht === "wie"}">Wie was waar</button><button data-a="zicht" data-v="nieuw" data-k="zn" aria-pressed="${ui.zicht === "nieuw"}">Nog nieuw</button></div>
  ${ui.zicht === "wie" ? `<div class="trio"><div style="background:${K.oranje}"><b>${samen}</b>${een ? "allebei" : "iedereen"}</div><div style="background:${K.half}"><b>${mijn.length - samen}</b>${een ? "alleen jij" : "jij, nog niet iedereen"}</div><div style="background:${K.ander};color:#00231f"><b>${zij}</b>${een ? `alleen ${e(nm)}` : "zonder jou"}</div></div>
    ${gids.length ? `<h3>${een ? `${e(nm)} kan je hier rondleiden` : "Hier kan iemand je rondleiden"}</h3><ul class="lijst">${gids.map(g => gemRij(g, e(een ? g.p : namen(wie.filter(k => k.g.includes(g.id)).map(k => k.naam))))).join("")}</ul>` : ""}
`
  : `<h3 style="margin-top:14px">${mv(l.length, "gemeente", "gemeenten")} waar ${een ? "jullie allebei" : "niemand van jullie"} nog ${een ? "niet waren" : "was"}</h3>
    ${th ? `<div class="chips" role="group" aria-label="Afstand">${[[25, "25 km"], [50, "50 km"], [100, "100 km"], [0, "Alles"]].map(([v, t]) => `<button class="chip" data-a="km" data-v="${v}" data-k="km${v}" aria-pressed="${ui.km === v}">${t}</button>`).join("")}</div><p class="stil klein">Hemelsbreed vanaf ${e(th.n)}.</p>` : `<button class="tekst" data-a="ga" data-v="instellingen">Kies je woonplaats om op afstand te zoeken</button>`}
    ${l.length ? `<ul class="lijst">${l.slice(0, toon).map(x => `<li><button class="naam" data-a="open" data-v="${x.g.id}">${e(x.g.n)}<small>${[x.w.length && e(wensTekst(x.w, tot)), x.u.length && e(x.u.slice(0, 2).join(", ")), x.d != null ? Math.round(x.d) + " km" : x.g.p].filter(Boolean).join(", ")}</small></button><button class="vink ster" data-a="wens" data-v="${x.g.id}" data-k="we${x.g.id}" aria-pressed="${rec(x.g.id).s === "w"}" aria-label="${e(x.g.n)} op je verlanglijst">${STER}</button></li>`).join("")}</ul>
      ${l.length > toon ? `<button class="tekst" data-a="meertips" data-k="mt">Meer tonen</button>` : ""}
      <div class="rij" style="margin-top:8px"><button class="knop" data-a="verrasons" data-k="vo">Verras ons</button><button class="knop licht" data-a="kopieertips">Lijst kopiëren</button></div>` : `<p class="stil">Binnen deze afstand hebben jullie samen alles gezien.</p>`}`}`;
}
function periodeScherm() {
  const l = perG(), b = alleB().filter(x => inPer(x.d)), nw = l.filter(g => rec(g.id).b.every(x => inPer(x.d))).length;
  return `<h2>${l.length ? `${mv(l.length, "gemeente", "gemeenten")} ${inPeriode()}` : `Nog geen bezoeken ${inPeriode()}`}</h2>
  <p class="stil">${l.length ? `${mv(b.length, "bezoek", "bezoeken")}, ${nw ? mv(nw, "gemeente", "gemeenten") + " voor het eerst" : "geen nieuwe gemeenten"}. Lichtoranje zijn je andere jaren.` : "Zet Snel aantikken aan en tik op de kaart waar je toen was."}</p>
  <button class="tekst" data-a="alles" style="padding-top:0">Alle jaren tonen</button>
  ${l.length ? `<div class="chips">${l.map(g => `<button class="chip" data-a="open" data-v="${g.id}">${e(g.n)}</button>`).join("")}</div>` : ""}`;
}
function datumScherm() {
  const l = zonderDatum(), nu = +vandaag().slice(0, 4), op = Array.from({ length: nu - 1929 }, (_, i) => `<option>${nu - i}</option>`).join("");
  return `${terugKnop("kaart", "Mijn kaart")}<h2>${l.length ? "In welk jaar was je hier?" : "Alles heeft een jaartal"}</h2><p class="stil">${l.length ? "Weet je het niet meer, sla hem dan over. Met een jaartal telt een gemeente mee in de jaarkaart." : "Je jaarkaarten zijn compleet."}</p>
  <ul class="lijst">${l.slice(0, 60).map(g => `<li><button class="naam" data-a="open" data-v="${g.id}">${e(g.n)}<small>${g.p}</small></button><select id="dj-${g.id}" aria-label="Jaar voor ${e(g.n)}" style="width:7em"><option value="">Jaar</option>${op}</select></li>`).join("")}</ul>${l.length > 60 ? `<p class="stil">En nog ${l.length - 60}.</p>` : ""}`;
}
/* vlaggen: per provincie, en per gemeente zodra vlaggen.json die ook bevat */
const V = {};
const vlag = (id, kl = "") => V[id] ? `<img class="vlag ${kl}" src="${e(V[id].src)}" alt="Vlag van ${e(gem.get(id)?.n || id)}">` : "<i></i>";
const provKlaar = p => G.every(g => g.p !== p || geweest(g.id));
const bezoekRij = b => `<div class="bezoek"><time>${e(datumTekst(b.d))}</time><div><button class="tekst" data-a="open" data-v="${b.g}">${e(b.p || gem.get(b.g).n)}</button>${b.t ? `<p>${e(b.t)}</p>` : ""}${b.auto ? `<p class="stil klein">Datum van invoer</p>` : ""}</div><button data-a="bewerk" data-v="${e(b.i)}" data-g="${b.g}" aria-label="Bezoek aan ${e(b.p || gem.get(b.g).n)} wijzigen">Wijzig</button></div>`;
const kiezer = (id, ph) => `<div><input id="${id}" class="kiezer" type="text" placeholder="${ph}" autocomplete="off" aria-label="${ph}" value="${e(ui["k" + id] || "")}"><ul class="lijst" id="${id}-uit">${kiesLijst(id)}</ul></div>`;
const kiesLijst = id => (ui["k" + id] ? zoek(ui["k" + id], 6).filter(x => x.pl) : []).map(x => `<li><button class="naam" data-a="kies" data-v="${id}" data-g="${x.g.id}" data-n="${e(x.pl.n)}">${e(x.pl.n)}<small>${e(x.g.n)}, ${x.g.p}</small></button></li>`).join("");

const oudeKaart = () => modus === "account" && Object.keys(lees()?.g || {}).length ? `<p class="waarschuwing">In deze browser staat nog een kaart van voor je inlogde. <button class="tekst" data-a="overzetten">Toevoegen aan mijn account</button> of <button class="tekst" data-a="weggooien">weggooien</button></p>` : "";
/* startvragen: eenmalig, in weinig tikken zo veel mogelijk op de kaart */
let start = [], ring = { km: 0, ids: [] };
const STEDEN = [["Amsterdam"],["Rotterdam"],["Den Haag","den-haag"],["Utrecht"],["Eindhoven"],["Groningen"],["Tilburg"],["Almere","almere"],["Breda"],["Nijmegen"],["Arnhem"],["Haarlem"],["Enschede"],["Amersfoort"],["Apeldoorn"],["Den Bosch","s-hertogenbosch"],["Zwolle"],["Leiden"],["Leeuwarden"],["Maastricht"],["Dordrecht"],["Delft"],["Alkmaar"],["Deventer"],["Gouda"],["Middelburg"],["Hilversum"],["Venlo"],["Roermond"],["Assen"],["Lelystad"],["Hoorn"],["Zutphen"],["Den Helder","den-helder"],["Harderwijk"],["Vlissingen"],["Bergen op Zoom","bergen-op-zoom"],["Heerenveen"],["Emmen"],["Gorinchem"]].map(([l, g]) => ({ l, g: g || l.toLowerCase() }));
const stadItem = x => { const g = gem.get(x.g), p = g.opNaam.get(x.l) || g.opNaam.get(g.n) || g.plaatsen.find(p => p.n.includes(x.l) || x.l === "Den Bosch" && /Hertogenbosch/.test(p.n)); return { naam: p?.n, g: x.g, label: x.l }; };
const STRAND = [["Zandvoort","zandvoort"],["Scheveningen","den-haag"],["Noordwijk","noordwijk"],["Katwijk","katwijk"],["Egmond aan Zee","bergen-nh"],["Bergen","bergen-nh"],["Callantsoog","schagen"],["Domburg","veere"],["Zoutelande","veere"],["Renesse","schouwen-duiveland"],["Ouddorp","goeree-overflakkee"],["Cadzand","sluis"]];
const PARKEN = [["Efteling","loon-op-zand","Kaatsheuvel"],["Walibi","dronten","Biddinghuizen"],["Toverland","horst-aan-de-maas","Sevenum"],["Slagharen","hardenberg"],["Duinrell","wassenaar","Wassenaar"],["Beekse Bergen","hilvarenbeek","Hilvarenbeek"],["Hoge Veluwe","ede","Otterlo"],["Wildlands Emmen","emmen","Emmen"],["Apenheul","apeldoorn","Apeldoorn"],["Drielandenpunt","vaals","Vaals"],["Valkenburg","valkenburg-aan-de-geul"],["Biesbosch","drimmelen"]];
let groepen;
function startGroepen() {
  if (groepen) return groepen; const lijst = id => LIJSTJES.find(x => x.id === id), los = l => l.filter(x => gem.has(x[1])).map(([label, g, n]) => ({ naam: gem.get(g).opNaam.has(n || label) ? n || label : undefined, g, label })), al = new Set([...PARKEN, ...STRAND].map(x => x[0]).concat(STEDEN.map(x => x.l)));
  return groepen = { steden: STEDEN.filter(x => gem.has(x.g)).map(stadItem), wadden: lijst("wadden").items, strand: los(STRAND), uitjes: lijst("uitjes").items.filter(i => !al.has(i.label)), parken: los(PARKEN) };
}
const aanGetikt = it => it.naam ? heeftPlaats(it.g, it.naam) : geweest(it.g);
const groepChips = k => { const l = startGroepen()[k]; return `<div class="chips">${l.map((it, i) => `<button class="chip" aria-pressed="${aanGetikt(it)}" data-a="stili" data-l="${k}" data-v="${i}" data-k="si${k}${i}">${e(it.label)}</button>`).join("")}</div>`; };
const groepKop = (k, t) => { const l = startGroepen()[k], alles = l.every(aanGetikt); return `<div class="groepkop"><h3>${t}</h3><button class="tekst" data-a="groep" data-v="${k}" data-k="gr${k}">${alles ? "Geen" : "Allemaal"}</button></div>${groepChips(k)}`; };
const woonde = () => (start.length ? start : prof.thuis ? [prof.thuis] : []).map(x => gem.get(x.g)?.opNaam.get(x.n)).filter(Boolean);
const omgeving = () => { const th = woonde(); return th.length ? G.map(g => ({ g, d: Math.min(...th.map(t => afstand(t, g))) })).sort((a, b) => a.d - b.d) : []; };
const vast = (terugNaar, tekst, naarStap) => `<div class="vast"><strong aria-live="polite">${mv(alleG().length, "gemeente", "gemeenten")}</strong>${terugNaar ? `<button class="tekst" data-a="stap" data-v="${terugNaar}">Terug</button>` : ""}<button class="knop" data-a="stap" data-v="${naarStap}">${tekst}</button></div>`;
const welkom = () => `${oudeKaart()}<h2 class="groot">Hoeveel van Nederland heb jij gezien?</h2>
  <ol class="hoezo"><li><span><b>Tik aan</b> waar je bent geweest</span></li><li><span><b>Ontdek</b> wat er vlakbij nog is</span></li><li><span><b>Vergelijk</b> je kaart met die van een ander</span></li></ol>
  <button class="knop breed" data-a="stap" data-v="1">Begin mijn kaart</button>${KOP ? KOP.welkom() : ""}`;
function begin() {
  if (!ui.stap && !start.length) return welkom();
  const st = Math.min(ui.stap || 1, 5); if (!start.length && prof.thuis) start = [prof.thuis];
  const kop = t => `<div class="stapkop"><span>Stap ${st} van 4</span><button class="tekst" data-a="stap" data-v="5">Later doen</button></div><div class="stappen" aria-hidden="true">${[1, 2, 3, 4].map(i => `<i class="${i <= st ? "aan" : ""}"></i>`).join("")}</div><h2>${t}</h2>`;
  if (st === 1) return `${oudeKaart()}${kop("Waar heb je gewoond?")}<p class="stil">Vier korte vragen, eenmalig. Je huidige woonplaats eerst. Voeg daarna toe waar je opgroeide, studeerde of werkte: hoe meer plaatsen, hoe sneller je kaart vol is.</p>
    ${start.length ? `<div class="chips">${start.map((x, i) => `<button class="chip" aria-pressed="true" data-a="startweg" data-v="${i}" aria-label="${e(x.n)} weghalen">${e(x.n)} ×</button>`).join("")}</div>` : ""}${kiezer("start", start.length ? "Nog een plaats" : "Zoek je woonplaats")}
    ${start.length ? "" : `<div class="ofzo"><button class="tekst" data-a="ga" data-v="importeren">Google Maps-tijdlijn of back-up inlezen</button></div>`}${vast(0, start.length ? "Verder" : "Overslaan", 2)}`;
  if (st === 2) {
    const l = omgeving(); if (!l.length) return `${kop("In welke provinciehoofdsteden was je?")}<div class="chips">${LIJSTJES[2].items.map((it, i) => `<button class="chip" aria-pressed="${aanGetikt(it)}" data-a="stilh" data-v="${i}" data-k="sh${i}">${e(it.label)}</button>`).join("")}</div>${vast(1, "Verder", 3)}`;
    const toon = Math.max(30, l.filter(x => x.d <= ring.km).length) + ui.ruim;
    return `${kop("Wat ken je in de buurt?")}<p class="stil">Vink een hele straal aan en tik weg waar je nooit was.</p>
      <div class="keuze vier" role="group" aria-label="Alles binnen een straal">${[10, 20, 30, 45].map(km => `<button data-a="ring" data-v="${km}" data-k="ri${km}" aria-pressed="${ring.km === km}">${km} km<small>${l.filter(x => x.d <= km).length}</small></button>`).join("")}</div>
      <div class="chips" style="margin-top:12px">${l.slice(0, toon).map(({ g }) => `<button class="chip" aria-pressed="${geweest(g.id)}" data-a="stilg" data-v="${g.id}" data-k="sg${g.id}">${e(g.n)}</button>`).join("")}</div><button class="tekst" data-a="ruimer" data-k="ru">Verder weg tonen</button>${vast(1, "Verder", 3)}`;
  }
  if (st === 3) return `${kop("In welke steden was je?")}${groepKop("steden", "Bekende steden")}${vast(2, "Verder", 4)}`;
  if (st === 4) return `${kop("En op vakantie of een dagje uit?")}${groepKop("wadden", "Waddeneilanden")}${groepKop("strand", "Strand")}${groepKop("parken", "Parken en natuur")}${groepKop("uitjes", "Bekende uitjes")}${vast(3, "Klaar", 5)}`;
  const n = alleG().length, pv = PROV.filter(p => G.some(g => g.p === p && geweest(g.id))).length;
  return `<h2 style="margin-top:18px">${n ? "Je begin staat op de kaart" : "Je kaart is nog leeg"}</h2>${n ? `<div class="trio twee"><div style="background:${K.oranje}"><b>${n}</b>van ${G.length} gemeenten</div><div style="background:${K.geel}"><b>${pv}</b>van 12 provincies</div></div>` : ""}
    <p>${n ? `Mis je nog iets? Tik de rest aan op de kaart.${smal.matches ? " De provincies staan onderin, zo hoef je weinig te zoomen." : ""}` : "Tik op de kaart aan waar je bent geweest."}</p>
    <button class="knop breed" data-a="stap" data-v="0" data-snel="1">${n ? "Rest aantikken op de kaart" : "Aantikken op de kaart"}</button>
    ${KOP ? KOP.eind() : ""}<button class="knop licht breed" data-a="naarontdek">Ontdek wat er vlakbij nog is</button><button class="tekst" data-a="stap" data-v="0">Naar mijn kaart</button>`;
}

/* één gemeente, op een telefoon eerst klein onder de kaart */
function kaartje() {
  const g = gem.get(ui.sel), r = rec(g.id);
  return `<div class="kaartje"><div class="rij"><h2 class="kom">${e(g.n)}</h2><span class="stil">${g.p}</span><button class="sluit" data-a="ga" data-v="${ui.tab}" aria-label="Sluiten"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  ${statusKeuze(r)}${hl(g.id).length ? `<button class="hlkort" data-a="blad" data-v="vol">${hl(g.id).slice(0, 4).map(x => soortBeeld(x.c)).join("")}<span>${e(namen([...hl(g.id).slice(0, 2).map(x => x.n), ...(hl(g.id).length > 2 ? [`${hl(g.id).length - 2} meer`] : [])]))}</span></button>` : ""}<button class="tekst" data-a="blad" data-v="vol">${r.p.length ? `${e(namen(r.p.slice(0, 2)))}${r.p.length > 2 ? ` en ${r.p.length - 2} meer` : ""}. Wijzigen` : "Plaatsen en datum toevoegen"}</button></div>`;
}
const statusKeuze = r => `<div class="keuze" role="group" aria-label="Status">${[["", "Nog niet"], ["w", "Wil ik heen"], ["g", "Geweest"]].map(([v, l]) => `<button data-a="status" data-v="${v}" data-k="st${v}" aria-pressed="${r.s === v}">${l}</button>`).join("")}</div>`;
function gemeente() {
  const g = gem.get(ui.sel), r = rec(g.id), t = plat(ui.pf), buurt = g.plaatsen.filter(p => !p.kern).length;
  return `${terugKnop(ui.prov ? "provincie-" + docId(ui.prov).slice(2) : ui.tab, tabTitel[ui.tab])}
  <div class="rij">${V[g.id] ? vlag(g.id, "groot") : ""}<h2 class="kom">${e(g.n)}</h2></div><button class="tekst provk" data-a="ga" data-v="provincie-${docId(g.p).slice(2)}">${vlag(g.p)}${g.p}</button>
  <div class="chips bij">${regiosVan(g.id).map(x => `<button class="chip" data-a="regio" data-v="${x.id}">${e(x.n)}</button>`).join("")}${uitLink(wikiVan(g.id), "Wikipedia", "chip")}</div>
  ${statusKeuze(r)}
  ${hl(g.id).length ? `<h3>${r.s === "g" ? "Wat heb je gezien?" : "De moeite waard"}</h3>${hl(g.id).map(hVink).join("")}` : ""}${muziekVoor(g.id).map(muziekRij).join("")}
  <h3>In welke plaatsen was je?</h3>
  ${g.plaatsen.length > 24 ? `<input id="pf" type="search" placeholder="Zoek in ${e(g.n)}" aria-label="Zoek in ${e(g.n)}" value="${e(ui.pf)}" autocomplete="off" style="margin-bottom:10px">` : ""}
  <div class="chips" id="plaatsen">${plaatsChips()}</div>
  ${buurt && !t ? `<button class="tekst" data-a="buurt" data-k="buurt">${ui.buurt ? "Verberg buurtschappen" : `Toon ook ${mv(buurt, "buurtschap", "buurtschappen")}`}</button>` : ""}
  <h3>Bezoeken</h3>${r.b.length ? [...r.b].sort((a, b) => (b.d || "0").localeCompare(a.d || "0")).map(b => bezoekRij({ ...b, g: g.id })).join("") : ui.concept ? "" : r.s === "g" ? wanneer(r) : `<p class="stil">Nog geen datum of notitie vastgelegd.</p>`}
  ${ui.concept ? bezoekForm(g) : `<button class="knop licht" data-a="nieuwbezoek" data-k="nieuwbezoek" style="margin-top:12px">Bezoek toevoegen</button>`}`;
}
function wanneer(r) {
  const nu = +vandaag().slice(0, 4), dag = invoerDag(r);
  return `<p class="stil" style="margin-bottom:8px">${KOP?.door(ui.sel) || ""}${dag ? `Toegevoegd op ${datumTekst(dag)}. Dat telt als datum tot je iets anders kiest.` : r.t ? `Toegevoegd op ${datumTekst(r.t)}, je was er eerder. Weet je nog wanneer?` : "Weet je nog wanneer?"}</p>
  <div class="chips">${dag ? `<button class="chip" data-a="eerder" data-v="1" data-k="ee">Ik was er eerder</button>` : r.t ? `<button class="chip" data-a="eerder" data-v="" data-k="ee">Op die dag</button>` : ""}${[0, 1, 2, 3].map(i => nu - i).map(j => `<button class="chip" data-a="injaar" data-v="${j}">${j}</button>`).join("")}</div>`;
}
function plaatsChips() {
  const g = gem.get(ui.sel), t = plat(ui.pf), l = g.plaatsen.filter(p => t ? p.z.some(z => z.includes(t)) : p.kern || ui.buurt || heeftPlaats(g.id, p.n));
  const eigen = rec(g.id).p.filter(n => !g.opNaam.has(n)).map(n => ({ n, kort: n }));
  return [...eigen, ...l].map(p => `<button class="chip" data-a="plaats" data-v="${e(p.n)}" data-k="pl${e(p.n)}" aria-pressed="${heeftPlaats(g.id, p.n)}">${e(p.n)}</button>`).join("") || `<p class="stil">Geen plaats gevonden.</p>`;
}
function bezoekForm(g) {
  const c = ui.concept, nu = new Date().getFullYear(), op = (v, l, s) => `<option value="${v}"${String(v) === String(s) ? " selected" : ""}>${l}</option>`;
  const namen = [...new Set([...rec(g.id).p, ...g.plaatsen.filter(p => p.kern || p.n === c.p).map(p => p.n)])];
  return `<form id="bezoek"><strong>${c.i ? "Bezoek wijzigen" : "Nieuw bezoek"}</strong>
  <label>Plaats<select id="bp">${op("", "Hele gemeente", c.p)}${namen.map(n => op(e(n), e(n), e(c.p))).join("")}</select></label>
  <div class="drie"><label>Jaar<select id="bj">${op("", "Onbekend", c.j)}${Array.from({ length: nu - 1929 }, (_, i) => op(nu - i, nu - i, c.j)).join("")}</select></label>
  <label>Maand<select id="bm" ${c.j ? "" : "disabled"}>${op("", "Onbekend", c.m)}${MAANDEN.map((m, i) => op(String(i + 1).padStart(2, "0"), m, c.m)).join("")}</select></label>
  <label>Dag<select id="bd" ${c.j && c.m ? "" : "disabled"}>${op("", "?", c.d)}${Array.from({ length: c.j && c.m ? new Date(c.j, c.m, 0).getDate() : 0 }, (_, i) => op(String(i + 1).padStart(2, "0"), i + 1, c.d)).join("")}</select></label></div>
  <div><button type="button" class="tekst" data-a="vandaag" style="padding:0">Vandaag invullen</button></div>
  <label>Notitie<textarea id="bt" maxlength="2000" placeholder="Met wie, wat gedaan, wat was mooi">${e(c.t)}</textarea></label>
  <div class="rij"><button class="knop">Bewaren</button><button type="button" class="knop kaal" style="color:var(--link)" data-a="formweg">Annuleren</button>${c.i ? `<button type="button" class="tekst" style="color:var(--fout);margin-left:auto" data-a="bezoekweg">Verwijderen</button>` : ""}</div></form>`;
}
function provincie() {
  const l = G.filter(g => g.p === ui.prov), n = l.filter(g => geweest(g.id)).length;
  return `${terugKnop("kaart", "Mijn kaart")}<div class="rij" style="flex-wrap:nowrap;gap:14px">${vlag(ui.prov, "groot")}<h2>${ui.prov}</h2></div><p class="stil">${n === l.length ? "Compleet. De vlag staat op je kaart." : `${n} van ${l.length} gemeenten gezien`}</p><ul class="lijst">${l.map(g => gemRij(g)).join("")}</ul>`;
}

/* zoeken over gemeenten, plaatsen en andere namen */
function zoek(q, max = 12) {
  const t = plat(q.trim()); if (!t) return []; const uit = [];
  const score = z => z === t ? 0 : z.startsWith(t) ? 1 : z.replace(/^'[st][- ]/, "").startsWith(t) ? 1.5 : new RegExp("[ /-]" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(z) ? 3 : z.includes(t) ? 5 : 99;
  for (const g of G) { const s = score(g.z); if (s < 99) uit.push([s, { g }, g.n]); }
  for (const p of P) { const s = Math.min(...p.z.map(score)); if (s < 99) uit.push([s + (p.kern ? .2 : .8), { g: gem.get(p.g), pl: p }, p.n]); }
  return uit.sort((a, b) => a[0] - b[0] || a[2].length - b[2].length || nl(a[2], b[2])).slice(0, max).map(x => x[1]);
}
function zoekScherm(q) {
  const r = zoek(q); if (!r.length) return `<h2>Niets gevonden</h2><p class="stil">Geen gemeente of plaats met “${e(q)}”. Controleer de spelling of probeer een deel van de naam.</p>`;
  return `<ul class="lijst">${r.map(({ g, pl }) => pl ? `<li><button class="naam" data-a="open" data-v="${g.id}">${e(pl.n)}<small>${pl.kern ? "plaats" : "buurtschap"} in ${e(g.n)}, ${g.p}</small></button>${vinkKnop(heeftPlaats(g.id, pl.n), `data-a="zplaats" data-v="${g.id}" data-n="${e(pl.n)}" data-k="z${g.id}${e(pl.n)}"`, pl.n + " geweest")}</li>` : gemRij(g, "gemeente in " + g.p)).join("")}</ul>`;
}

const standPer = () => `${mv(perG().length, "gemeente", "gemeenten")} in ${ui.per === "12" ? "12 maanden" : ui.per}`;
function vulPeriode() {
  const nu = +vandaag().slice(0, 4), js = [...new Set([nu, nu - 1, ...alleB().map(b => +b.d.slice(0, 4)).filter(Boolean), ...(ui.per > 12 ? [+ui.per] : [])])].sort((a, b) => b - a), s = $("#periode"), k = js.join();
  if (s.dataset.k !== k) { s.dataset.k = k; s.innerHTML = `<option value="">Alle jaren</option><option value="12">Afgelopen 12 maanden</option>${js.map(j => `<option>${j}</option>`).join("")}`; }
  s.value = ui.per || ""; s.classList.toggle("aan", !!ui.per);
}
/* alles tekenen, met behoud van focus en scrollstand */
let uitgesteld = false;
function teken(bron) {
  if (!G.length) return;
  const el = $("#inhoud"), act = document.activeElement, inEl = el.contains(act);
  const titel = KOP?.titel() || "Toerist in\neigen land"; if ($("#bord h1").innerText !== titel) { $("#bord h1").textContent = titel; $("#bord").classList.toggle("gedeeld", !!ui.kaart); }
  $("#stand").textContent = klaar && ui.per ? standPer() : klaar && ui.snel && smal.matches ? mv(alleG().length, "gemeente", "gemeenten") : klaar ? `${alleG().length} van ${G.length} gemeenten` : `${G.length} gemeenten`;
  const n = telP(); vulPeriode();
  $("#sleutel").innerHTML = ui.met ? ui.zicht === "nieuw" ? `<span><i style="background:var(--geel)"></i>Nog nieuw${ui.km && thuisPlek() ? `, binnen ${ui.km} km` : ""}</span><span><i style="background:var(--half)"></i>Iemand was er al</span>` : "" : ui.per ? `<span><i style="background:var(--oranje)"></i>${ui.per === "12" ? "Afgelopen 12 maanden" : ui.per}</span><span><i style="background:var(--half)"></i>Andere jaren of zonder datum</span>` : klaar && !isLeeg() ? `<span><i style="background:var(--oranje)"></i>Geweest${n ? `, ${mv(n, "plaats", "plaatsen")}` : ""}</span>${alleW().length ? `<span><i style="background:var(--geel)"></i>Wil ik heen</span>` : ""}` : "";
  document.querySelectorAll("#nav button").forEach(b => b.dataset.v === (HOORT[ui.tab] || ui.tab) ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  $("#snel").setAttribute("aria-pressed", ui.snel); $("#snel").textContent = ui.snel ? smal.matches ? "Klaar" : "Klaar met aantikken" : "Snel aantikken";
  const q = $("#zoek").value.trim(), st = inStart() && !q, ap = $("#app"); ap.classList.toggle("start", st); ap.classList.toggle("verg", !!met().length && ui.tab === "samen" && !ui.sel && !q); ap.classList.toggle("snel", ui.snel && smal.matches); ap.dataset.stap = st ? ui.stap || (start.length ? 1 : 0) : ""; ap.dataset.tab = q ? "kaart" : ui.tab; $("#greep span").textContent = ui.blad !== "laag" ? "" : ui.tab === "kaart" ? "Voortgang en tips" : "Lijst tonen";
  const w = KOP?.wie(); $("#wie").hidden = !w; if (w) { $("#wie").innerHTML = w.k ? e(w.t) : `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.500 4-6.500 8-6.500s7.200 2 8 6.500"/></svg>${e(w.t)}`; $("#wie").className = w.k; $("#wie").setAttribute("aria-label", w.l); $("#wie").toggleAttribute("aria-current", ui.tab === "account" && !ui.sel); }
  document.querySelectorAll("#springer button").forEach(b => { if (b.dataset.v) { const l = G.filter(g => g.p === b.dataset.v); b.lastChild.textContent = `${l.filter(g => geweest(g.id)).length}/${l.length}`; } });
  plan();
  if (bron === "extern" && inEl && /INPUT|TEXTAREA|SELECT/.test(act.tagName) && act.type !== "checkbox") { uitgesteld = true; return; }
  uitgesteld = false;
  const strip = el.querySelector(".schuif")?.scrollLeft || 0, top = el.scrollTop, sleutel = inEl && (act.id ? "#" + CSS.escape(act.id) : act.dataset.k ? `[data-k="${CSS.escape(act.dataset.k)}"]` : null);
  const cur = inEl && act.selectionStart != null ? act.selectionStart : null;
  el.innerHTML = (q ? zoekScherm(q) : ui.sel ? smal.matches && ui.blad === "kaart" ? kaartje() : gemeente() : ui.datums ? datumScherm() : ui.prov ? provincie() : schermen[ui.tab]()) + (st || smal.matches && ui.sel && ui.blad === "kaart" ? "" : voet());
  el.scrollTop = top; if (strip) { const x = el.querySelector(".schuif"); if (x) x.scrollLeft = strip; }
  if (sleutel) { const f = el.querySelector(sleutel); if (f) { f.focus({ preventScroll: true }); if (cur != null) try { f.setSelectionRange(cur, cur); } catch {} } }
}

/* ---------- delen ---------- */
let down = null;
const deelTekst = () => { if (ui.per) return `Ik ben toerist in eigen land: ${inPeriode()} was ik in ${mv(perG().length, "gemeente", "gemeenten")}. En jij?`; const n = alleG().length, v = PROV.filter(p => G.some(g => g.p === p && geweest(g.id))).length; return `Ik ben toerist in eigen land: ik was in ${n} van de ${G.length} gemeenten, verdeeld over ${mv(v, "provincie", "provincies")}. Hoeveel ken jij er?`; };
async function maakBeeld() {
  await document.fonts?.ready; const w = 1080, h = 1350, c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"), was = ui.met; ui.met = null;
  schilder(x, w, h, past(vakVan(G), w, h, .05, 110), 1, { kaal: true, f: 2 }); ui.met = was; x.setTransform(1, 0, 0, 1, 0, 0);
  const vlak = (X, Y, W, H, r, kl) => { x.beginPath(); x.roundRect(X, Y, W, H, r); x.fillStyle = kl; x.fill(); };
  x.textAlign = "left"; x.textBaseline = "alphabetic"; x.font = "700 68px Overpass, sans-serif"; const b = Math.max(x.measureText("Toerist in").width, x.measureText("eigen land").width) + 88;
  vlak(56, 56, b, 218, 22, "#0b5cad"); x.strokeStyle = "#fff"; x.lineWidth = 7; x.beginPath(); x.roundRect(65, 65, b - 18, 200, 15); x.stroke(); x.fillStyle = "#fff"; x.fillText("Toerist in", 100, 154); x.fillText("eigen land", 100, 228);
  x.font = "700 38px Overpass, sans-serif"; const t = ui.per ? standPer() : `${alleG().length} van ${G.length} gemeenten`, tb = x.measureText(t).width; vlak(74, 290, tb + 48, 66, 10, "#fff"); x.strokeStyle = "#0a2540"; x.lineWidth = 4; x.beginPath(); x.roundRect(76, 292, tb + 44, 62, 8); x.stroke(); x.fillStyle = "#0a2540"; x.fillText(t, 98, 337);
  const eig = KOP?.titel(); if (eig || prof.naam) { x.font = "700 38px Overpass, sans-serif"; x.fillStyle = "#fff"; x.fillText(eig || "De kaart van " + prof.naam, 58, h - 52); }
  try { ui.beeld = c.toDataURL("image/png"); } catch { return meld("De afbeelding maken lukt hier niet."); } ui.blob = await new Promise(r => c.toBlob(r, "image/png")); teken();
}
async function bewaarBestand(filename, data) { try { await down.save({ filename, data }); meld("Bewaard"); } catch (x) { if (x?.code !== "declined") meld("Bewaren lukt hier niet."); } }
async function kopieer(t) { try { await navigator.clipboard.writeText(t); meld("Gekopieerd"); } catch { meld("Kopiëren lukt hier niet."); } }
const backup = () => JSON.stringify({ versie: 2, gemaakt: vandaag(), gemeenten: S, profiel: { thuis: prof.thuis, naam: prof.naam } }, null, 1);

/* ---------- importeren ---------- */
const punt = v => { const m = typeof v === "string" && v.replace(/^geo:/, "").match(/(-?\d+(?:\.\d+)?)\s*°?\s*,\s*(-?\d+(?:\.\d+)?)/); return m ? { lat: +m[1], lon: +m[2] } : null; };
function uitTijdlijn(j) {
  const uit = [], neem = (p, d) => { if (p && p.lat > 50.7 && p.lat < 53.6 && p.lon > 3.3 && p.lon < 7.25) uit.push({ ...p, d: String(d || "").slice(0, 10) }); };
  for (const s of Array.isArray(j) ? j : j.semanticSegments || []) { const l = s?.visit?.topCandidate?.placeLocation; neem(punt(l?.latLng ?? l), s?.startTime); }
  for (const o of j.timelineObjects || []) { const v = o?.placeVisit; if (v?.location) neem({ lat: v.location.latitudeE7 / 1e7, lon: v.location.longitudeE7 / 1e7 }, v.duration?.startTimestamp); }
  return uit;
}
function exif(buf) {                   // GPS en opnamedatum uit een JPG
  const v = new DataView(buf); if (v.getUint16(0) !== 0xffd8) return null;
  for (let o = 2; o < v.byteLength - 12;) {
    if (v.getUint8(o) !== 0xff) return null;
    if (v.getUint16(o) !== 0xffe1 || v.getUint32(o + 4) !== 0x45786966) { o += 2 + v.getUint16(o + 2); continue; }
    const t = o + 10, le = v.getUint16(t) === 0x4949, a = p => v.getUint16(p, le), b = p => v.getUint32(p, le);
    const ifd = s => { const u = {}; for (let i = 0, n = a(s); i < n; i++) { const q = s + 2 + i * 12, len = ({ 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 10: 8 }[a(q + 2)] || 1) * b(q + 4); u[a(q)] = { n: b(q + 4), p: len <= 4 ? q + 8 : t + b(q + 8) }; } return u; };
    const i0 = ifd(t + b(t + 4)), sub = i0[0x8769] ? ifd(t + b(i0[0x8769].p)) : {}, d = sub[0x9003] || i0[0x132], gps = i0[0x8825] && ifd(t + b(i0[0x8825].p));
    if (!gps?.[2] || !gps[4]) return null; const br = p => b(p) / b(p + 4), dms = q => br(q.p) + br(q.p + 8) / 60 + br(q.p + 16) / 3600;
    let s = ""; if (d) for (let i = 0; i < 10; i++) s += String.fromCharCode(v.getUint8(d.p + i));
    return { lat: dms(gps[2]) * (gps[1] && v.getUint8(gps[1].p) === 83 ? -1 : 1), lon: dms(gps[4]) * (gps[3] && v.getUint8(gps[3].p) === 87 ? -1 : 1), d: s.replace(/:/g, "-") };
  }
  return null;
}
function plaatsBij(p) {                // zonder internet: grens bepaalt de gemeente, dichtstbijzijnde kern de plaats
  let g = opPunt(px(p.lon), py(p.lat)); const dicht = l => l.reduce((m, q) => { const d = afstand(p, q); return d < m.d ? { d, q } : m; }, { d: 1e9 });
  if (!g) { const m = dicht(P.filter(q => q.kern && Math.abs(q.lat - p.lat) < .05 && Math.abs(q.lon - p.lon) < .07)); if (m.d > 2.5) return null; g = gem.get(m.q.g); }
  const m = dicht(g.plaatsen.filter(q => q.kern)); return { g: g.id, n: m.d < 5 ? m.q.n : "" };
}
function uitOud(j) {                   // back-up van de eerste versie
  const opNaam = new Map(G.map(g => [g.n, g.id])); if (FUSIES.wijdemeren) opNaam.set("Wijdemeren", "hilversum"); const uit = {}, r = i => uit[i] ||= { ...LEEG, p: [], b: [] };
  for (const [n, v] of Object.entries(j.gemeenten || {})) { const i = opNaam.get(n); if (!i || !v) continue; if (v.visited) r(i).s = "g"; if (v.datum || v.notitie) r(i).b.push({ i: uid(), p: "", d: v.datum || "", t: v.notitie || "" }); }
  for (const p of j.plaatsen || []) { const i = opNaam.get(p.gemeente); if (!i || !p.naam) continue; r(i).s = "g"; r(i).p.push(p.naam); if (p.datum || p.notitie) r(i).b.push({ i: uid(), p: p.naam, d: p.datum || "", t: p.notitie || "" }); }
  return uit;
}
async function importeer(files) {
  if (!magNog()) return; const punten = [], uit = {}; let fout = 0, geenGps = 0, prf = null; ui.imp = { bezig: true }; teken();
  for (const f of files) try {
    if (/\.jpe?g$/i.test(f.name) || f.type === "image/jpeg") { let x = null; try { x = exif(await f.slice(0, 262144).arrayBuffer()); } catch {} x && isFinite(x.lat) && isFinite(x.lon) ? punten.push(x) : geenGps++; }
    else { const j = JSON.parse(await f.text()), b = j.versie === 2 ? j.gemeenten : j.gemeenten || j.plaatsen ? uitOud(j) : null;
      if (b) { prf = j.profiel || (j.naam && { naam: j.naam }); for (const [i, r] of Object.entries(neemOver(b))) uit[i] = uit[i] ? voegSamen(uit[i], r) : r; }
      else if (j.geoData?.latitude) punten.push({ lat: j.geoData.latitude, lon: j.geoData.longitude, d: j.photoTakenTime?.timestamp ? new Date(j.photoTakenTime.timestamp * 1000).toISOString().slice(0, 10) : "" });
      else { const t = uitTijdlijn(j); if (!t.length) fout++; for (const x of t) punten.push(x); } }
  } catch { fout++; }
  const gezien = new Map(), eerst = {};
  for (const p of punten) { const k = p.lat.toFixed(3) + p.lon.toFixed(3); if (!gezien.has(k)) gezien.set(k, plaatsBij(p)); const q = gezien.get(k); if (!q) continue; const s = q.g + "|" + q.n; if (!(s in eerst) || p.d && (!eerst[s] || p.d < eerst[s])) eerst[s] = p.d; }
  for (const [s, d] of Object.entries(eerst)) { const [g, n] = s.split("|"), r = uit[g] ||= { ...LEEG, s: "g", p: [], b: [] }; r.s = "g"; if (n && !r.p.includes(n)) r.p.push(n); if (d) r.b.push({ i: uid(), p: n, d, t: "" }); }
  ui.imp = { uit, fout, geenGps, prf, weg: [] }; teken();
}
function importScherm() {
  const m = ui.imp; if (m.bezig) return `<p style="margin-top:12px">Bestanden lezen</p>`; const ids = Object.keys(m.uit).sort((a, b) => nl(gem.get(a).n, gem.get(b).n));
  const mis = [m.fout && `${mv(m.fout, "bestand", "bestanden")} zonder leesbare bezoeken in Nederland`, m.geenGps && `${mv(m.geenGps, "foto", "foto's")} zonder locatie`].filter(Boolean).join(", ");
  if (!ids.length) return `<div class="doos" style="margin-top:12px"><strong>Niets gevonden om toe te voegen</strong><p style="margin:0">${mis || "Er stonden geen gemeenten in."}. Foto's uit WhatsApp hebben meestal geen locatie meer.</p></div>`;
  const nw = ids.filter(i => !geweest(i) && m.uit[i].s === "g").length;
  return `<div class="doos" style="margin-top:12px"><strong>${mv(ids.length, "gemeente", "gemeenten")} gevonden, ${nw} nieuw</strong><p class="stil klein" style="margin:0">Tik weg wat er niet bij hoort, zoals een plek waar je alleen langsreed.${mis ? " Overgeslagen: " + mis + "." : ""}</p><div class="chips">${ids.map(i => `<button class="chip" data-a="impweg" data-v="${i}" data-k="im${i}" aria-pressed="${!m.weg.includes(i)}">${e(gem.get(i).n)}<small>${m.uit[i].p.length ? mv(m.uit[i].p.length, "plaats", "plaatsen") : ""}</small></button>`).join("")}</div><div class="rij"><button class="knop" data-a="impja">Toevoegen</button><button class="tekst" data-a="impnee">Annuleren</button></div></div>`;
}

/* ---------- bediening ---------- */
function zetPer(v) { ui.per = v || null; ui.beeld = null; if (ui.per) ui.met = null; teken(); }
const conceptDatum = d => { const [j = "", m = "", g = ""] = (d || "").split("-"); return { j, m, d: g }; };
const acties = {
  tab: v => { ui.wis = false; ui.stap = 0; if (v === "toevoegen") { ui.was = null; ui.kwas = ""; } if (ui.met) { ui.met = null; toonHeel(); } if (smal.matches && v === "kaart" && location.hash === "#kaart" && ui.blad === "laag") { zetBlad("half"); return teken(); } $("#melding").hidden = true; naar(v); }, ga: v => { $("#melding").hidden = true; naar(v); },
  open: v => { ui.hoe = $("#zoek").value ? "kaart" : "vol"; $("#zoek").blur(); open(v); }, blad: v => { zetBlad(v); teken(); $("#inhoud").scrollTop = 0; }, spring: v => v ? zoomOp(G.filter(g => g.p === v), .04) : toonHeel(),
  zoom: v => heel && (v === "heel" ? toonHeel() : schaal(v === "in" ? 1.6 : 1 / 1.6)),
  snel: () => { ui.snel = !ui.snel; if (!ui.snel) $("#melding").hidden = true; if (ui.sel) naar("kaart"); teken(); if (smal.matches) { heel = pasHeel(); const p = ui.snel && prof.thuis && gem.get(prof.thuis.g)?.p; p ? zoomOp(G.filter(g => g.p === p), .04) : toonHeel(); } if (ui.snel) meld(ui.per ? `Wat je aantikt komt in je logboek bij ${ui.per === "12" ? vandaag().slice(0, 4) : ui.per}.` : "Tik gemeenten aan om ze te kleuren."); },
  terugdraaien: draaiTerug,
  status: v => { if (rec(ui.sel).s !== v) zetStatus(ui.sel, v, v !== ""); }, wil: v => zetStatus(v, "w"),
  vinkg: v => zetStatus(v, geweest(v) ? "" : "g"), stilg: v => zetStatus(v, geweest(v) ? "" : "g", true),
  plaats: v => zetPlaats(ui.sel, v, true), zplaats: (v, d) => zetPlaats(v, d.n),
  item: v => zetItem(LIJSTJES.find(l => l.id === ui.lijst).items[v]), stili: (v, d) => zetItem(startGroepen()[d.l][v], true), stilh: v => zetItem(LIJSTJES[2].items[v], true),
  groep: v => { const l = startGroepen()[v], uit = l.every(aanGetikt), n = {}; for (const it of l) { const r = n[it.g] || rec(it.g); n[it.g] = uit ? { ...r, p: r.p.filter(x => x !== it.naam) } : { ...r, s: "g", p: it.naam ? [...new Set([...r.p, it.naam])] : r.p }; if (uit && !n[it.g].p.length && !r.b.length && !start.some(x => x.g === it.g)) n[it.g] = { ...LEEG }; } wijzig(n, ""); },
  /* een hele straal om je woonplaatsen aan- of uitvinken; wat je zelf al invulde blijft staan */
  ring: v => { const km = ring.km === +v ? 0 : +v, wil = omgeving().filter(x => x.d <= km).map(x => x.g.id), n = {}; for (const i of ring.ids) if (!wil.includes(i) && !rec(i).p.length && !rec(i).b.length) n[i] = { ...LEEG }; const oud = ring.ids.filter(i => wil.includes(i)); for (const i of wil) if (!geweest(i) && !oud.includes(i)) { n[i] = { ...rec(i), s: "g" }; oud.push(i); } ring = { km, ids: oud }; Object.keys(n).length ? wijzig(n, "") : teken(); },
  ruimer: () => { ui.ruim += 30; teken(); },
  buurt: () => { ui.buurt = !ui.buurt; teken(); }, jaar: v => zetPer(ui.per === v ? null : v), alles: () => zetPer(null),
  eerder: v => { const r = rec(ui.sel); wijzig({ [ui.sel]: { ...r, t: r.t || vandaag(), e: v === "1" } }, v === "1" ? "Telt niet mee in een jaar" : `Telt mee in ${(r.t || vandaag()).slice(0, 4)}`); },
  injaar: v => { const r = rec(ui.sel); wijzig({ [ui.sel]: { ...r, s: "g", b: [...r.b, { i: uid(), p: r.p.length === 1 ? r.p[0] : "", d: v, t: "" }] } }, `${gem.get(ui.sel).n} staat in je logboek bij ${v}`); },
  nieuwbezoek: () => { if (!magNog()) return; const r = rec(ui.sel); ui.concept = { i: "", p: r.p.length === 1 ? r.p[0] : "", j: "", m: "", d: "", t: "" }; teken(); $("#bezoek").scrollIntoView({ block: "nearest" }); $("#bp").focus({ preventScroll: true }); },
  bewerk: (v, d) => { ui.hoe = "vol"; const b = v ? rec(d.g).b.find(x => x.i === v) : { i: "", p: rec(d.g).p.length === 1 ? rec(d.g).p[0] : "", d: rec(d.g).t, t: "" }; if (!b) return; open(d.g); setTimeout(() => { ui.concept = { i: b.i, p: b.p, t: b.t, ...conceptDatum(b.d) }; teken(); $("#bezoek")?.scrollIntoView({ block: "center" }); }, 30); },
  vandaag: () => { Object.assign(ui.concept, conceptDatum(vandaag())); teken(); }, formweg: () => { ui.concept = null; teken(); },
  bezoekweg: () => { const r = rec(ui.sel), i = ui.concept.i; ui.concept = null; wijzig({ [ui.sel]: { ...r, b: r.b.filter(b => b.i !== i) } }, "Bezoek verwijderd"); },
  deel: v => { ui.deel = v; ui.hMeer = 0; zetBlad(v === "vind" ? "half" : "vol"); teken(); $("#inhoud").scrollTop = 0; v === "vind" ? zoomOntdek() : toonHeel(); }, soort: v => { ui.soort = v; ui.hMeer = 0; ui.kies = null; teken(); }, hmeer: () => { ui.hMeer += 24; teken(); },
  regio: v => { ui.waar = "r:" + v; ui.deel = "vind"; ui.hMeer = 0; ui.kies = null; naar("ontdek"); }, openh: v => { ui.hoe = "vol"; open(v); }, hw: (v, d) => zetH(v, d.h, "w"), hg: (v, d) => zetH(v, d.h, "g"),
  kiesvoor: () => { const l = vondsten(waar()).slice(0, 60).filter(x => x.k !== ui.kies?.k), x = l[Math.random() * l.length | 0]; if (!x) return; ui.kies = { g: x.g, k: x.k }; teken(); $("#inhoud").scrollTop = 0; zoomOp([gem.get(x.g)], .36); }, kiesweg: () => { ui.kies = null; teken(); zoomOntdek(); },
  naarontdek: () => { ui.stap = 0; ui.deel = "vind"; ui.waar = ""; naar("ontdek"); },
  hier: async () => { if (!magNog()) return; const p = await waarBenIk(); if (!p) return; const q = plaatsBij(p); if (!q) return meld("Je bent nu buiten Nederland, of net op het water."); ui.kwas = ""; kiesWas(q.g, q.n); acties.wanneer(vandaag()); },
  opkaart: () => { naar("kaart"); setTimeout(() => { if (!ui.snel) acties.snel(); }, 50); }, nogeen: () => { ui.was = null; ui.kwas = ""; toonHeel(); teken(); $("#inhoud").scrollTop = 0; if (!smal.matches) $("#was")?.focus(); },
  wanneer: v => { const w = ui.was, r = rec(w.g), b = r.b.filter(x => x.i !== w.i); w.i = ""; w.d = v; if (v) { w.i = uid(); b.push({ i: w.i, p: w.n || "", d: v, t: "" }); } wijzig({ [w.g]: { ...r, b, ...(v ? {} : { t: r.t || vandaag(), e: true }) } }, ""); },
  met: v => { ui.met = v ? [v] : null; ui.per = null; ui.zicht = "wie"; ui.meerTips = false; zetBlad(v ? "half" : "vol"); toonHeel(); teken(); $("#inhoud").scrollTop = 0; },
  nieuwmet: v => { acties.met(v); acties.zicht("nieuw"); }, zicht: v => { ui.zicht = v; teken(); }, km: v => { ui.km = +v; ui.meerTips = false; teken(); }, meertips: () => { ui.meerTips = true; teken(); },
  metbij: v => { ui.met = ui.met.includes(v) ? ui.met.filter(i => i !== v) : [...ui.met, v]; if (!ui.met.length) ui.met = null; teken(); },
  wens: v => zetStatus(v, rec(v).s === "w" ? "" : "w"),
  verrasons: () => { const l = tips(), x = l[Math.random() * l.length | 0]; if (!x) return; meld(`Wat dacht je van ${x.g.n}${x.u.length ? ", voor " + x.u[0] : ""}?`); zoomOp([x.g], .36); },
  kopieertips: () => { const wie = met(), l = tips().slice(0, 15); kopieer(`Hier ${wie.length === 1 ? "zijn we allebei nog niet geweest" : "is niemand van ons nog geweest"}:\n${l.map(x => `- ${x.g.n}${x.u.length ? ` (${x.u.join(", ")})` : ""}`).join("\n")}\nWaar gaan we heen?`); },
  beeld: maakBeeld, bewaarbeeld: () => bewaarBestand("toerist-in-eigen-land.png", ui.blob), kopieer: () => kopieer(deelTekst()),
  backup: () => bewaarBestand(`toerist-in-eigen-land-${vandaag()}.json`, backup()), backupkopie: () => kopieer(backup()),
  thuisweg: () => { if (magNog()) { prof = { ...prof, thuis: null }; bewaar([], true); teken(); $("#thuis")?.focus(); } },
  kies: (id, d) => {
    if (!magNog()) return; const p = { n: d.n, g: d.g }, r = rec(d.g); ui["k" + id] = ""; if (id === "was") { document.activeElement?.blur(); return kiesWas(d.g, d.n); }
    if (id === "start" && !start.some(x => x.n === p.n && x.g === p.g)) start.push(p);
    wijzig({ [d.g]: { ...r, s: "g", p: [...new Set([...r.p, d.n])] } }, "", id === "thuis" || start.length === 1 ? { thuis: p } : {}); if (id === "start") { ui.stap = 1; teken(); }
    $("#" + id)?.focus();
  },
  startweg: v => { const x = start.splice(v, 1)[0], r = rec(x.g), p = r.p.filter(n => n !== x.n); wijzig({ [x.g]: { ...r, p, s: p.length || r.b.length ? r.s : "" } }, "", +v === 0 ? { thuis: start[0] || null } : null); },
  stap: (v, d) => { if (!magNog()) return; ui.stap = +v; ui.ruim = 0; if (!+v || +v === 5) { if (!prof.klaar) { prof = { ...prof, klaar: true }; bewaar([], true); } toonHeel(); } else if (+v === 2 && start.length) zoomOp(start.map(x => gem.get(x.g)), .38); else toonHeel(); zetBlad("laag"); teken(); $("#inhoud").scrollTop = 0; $("#inhoud").focus({ preventScroll: true }); if (d?.snel) { if (!ui.snel) acties.snel(); } },
  startvragen: () => { ui.stap = 1; ring = { km: 0, ids: [] }; naar("kaart"); },
  impweg: v => { const w = ui.imp.weg; w.includes(v) ? w.splice(w.indexOf(v), 1) : w.push(v); teken(); }, impnee: () => { ui.imp = null; teken(); },
  impja: () => { const n = {}; for (const [i, r] of Object.entries(ui.imp.uit)) if (!ui.imp.weg.includes(i)) n[i] = voegSamen(rec(i), r); const p = ui.imp.prf, x = { klaar: true }; if (p?.thuis && !prof.thuis && gem.get(p.thuis.g)?.opNaam.has(p.thuis.n)) x.thuis = { n: p.thuis.n, g: p.thuis.g }; if (p?.naam && !prof.naam) x.naam = String(p.naam).slice(0, 40); ui.imp = null; ui.vroeger = true; wijzig(n, `${mv(Object.keys(n).length, "gemeente", "gemeenten")} toegevoegd`, x); ui.vroeger = false; ui.stap = 0; naar("kaart"); toonHeel(); },
  overzetten: () => { const l = lees(); if (!l) return; const n = neemOver(l.g); for (const i in n) n[i] = voegSamen(rec(i), n[i]); if (wijzig(n, "Je kaart staat nu in je account", { thuis: prof.thuis || l.prof?.thuis || null, naam: prof.naam || l.prof?.naam || "", klaar: true })) { try { localStorage.removeItem(LS); } catch {} teken(); } },
  weggooien: () => { try { localStorage.removeItem(LS); } catch {} teken(); },
  wis: () => { ui.wis = true; teken(); }, wisniet: () => { ui.wis = false; teken(); },
  wisecht: () => { ui.wis = false; start = []; ring = { km: 0, ids: [] }; const n = {}; for (const i in S) n[i] = { ...LEEG }; wijzig(n, "Alles gewist", { thuis: null, klaar: false, delen: false }); },
};
document.addEventListener("click", ev => { const b = ev.target.closest("[data-a]"); if (b && !b.disabled) acties[b.dataset.a]?.(b.dataset.v, b.dataset); });
document.addEventListener("input", ev => {
  const t = ev.target;
  if (t.id === "zoek") teken();
  else if (t.id === "pf") { ui.pf = t.value; $("#plaatsen").innerHTML = plaatsChips(); }
  else if (t.classList.contains("kiezer")) { ui["k" + t.id] = t.value; $(`#${t.id}-uit`).innerHTML = kiesLijst(t.id); if (t.id === "was" && !!t.value !== !!t.dataset.vol) { teken(); $("#was").dataset.vol = t.value ? "1" : ""; } }
  else if (t.id === "bt" && ui.concept) ui.concept.t = t.value;
});
document.addEventListener("change", ev => {
  const t = ev.target, c = ui.concept;
  if (t.id === "periode") zetPer(t.value);
  else if (t.id === "waar") { const v = t.value; if (v === "gps") { t.value = ui.waar; waarBenIk().then(p => { if (p) { ui.plek = p; ui.waar = "plek"; ui.hMeer = 0; teken(); zoomOntdek(); } }); return; } ui.waar = v; ui.hMeer = 0; ui.kies = null; teken(); zoomOntdek(); }
  else if (t.id === "ookgezien") { ui.alles = t.checked; ui.hMeer = 0; teken(); }
  else if (t.id.startsWith("dj-") && t.value) { const id = t.id.slice(3), q = rec(id), j = t.value; if (!wijzig({ [id]: { ...q, b: [...q.b, { i: uid(), p: q.p.length === 1 ? q.p[0] : "", d: j, t: "" }] } }, `${gem.get(id).n}: ${j}`)) t.value = ""; }
  else if (t.id === "bestand") { const f = [...t.files]; t.value = ""; if (f.length) importeer(f); }
  else if (t.id === "delen") { if (!magNog()) { t.checked = !t.checked; return; } if (t.checked && !prof.naam) { t.checked = false; meld("Vul eerst je naam in."); $("#mijnnaam").focus(); return; } prof = { ...prof, delen: t.checked }; bewaar([], true); meld(t.checked ? "Je kaart is zichtbaar voor anderen" : "Je kaart is weer privé"); }
  else if (t.id === "mijnnaam") { if (!magNog()) return; const n = t.value.trim(); prof = { ...prof, naam: n, ...(n ? {} : { delen: false }) }; ui.beeld = null; bewaar([], true); if (!n) { const d = $("#delen"); if (d) d.checked = false; } }
  else if (c && t.id === "bp") c.p = t.value;
  else if (c && /^b[jmd]$/.test(t.id)) { c[t.id[1]] = t.value; if (!c.j) c.m = ""; if (!c.m) c.d = ""; if (c.d && +c.d > new Date(c.j, c.m, 0).getDate()) c.d = ""; teken(); }
});
document.addEventListener("submit", ev => {
  ev.preventDefault(); const c = ui.concept; if (ev.target.id !== "bezoek" || !c) return;
  if (!c.j && !c.t.trim() && !c.p) return meld("Vul een plaats, jaar of notitie in.");
  const r = rec(ui.sel), b = { i: c.i || uid(), p: c.p, d: [c.j, c.m, c.d].filter(Boolean).join("-"), t: c.t.trim() }; 
  if (wijzig({ [ui.sel]: { ...r, s: "g", p: c.p && !r.p.includes(c.p) ? [...r.p, c.p] : r.p, b: c.i ? r.b.map(x => x.i === c.i ? b : x) : [...r.b, b] } }, "Bezoek bewaard")) { ui.concept = null; teken(); }
});
document.addEventListener("keydown", ev => {
  if (ev.target.id === "zoek" && ev.key === "Enter") { const r = zoek(ev.target.value, 1)[0]; if (r) { ev.target.blur(); ui.hoe = "kaart"; open(r.g.id); } }
  else if (ev.target.classList?.contains("kiezer") && ev.key === "Enter") { ev.preventDefault(); $(`#${ev.target.id}-uit .naam`)?.click(); }
  else if (ev.key === "Escape") { if ($("#zoek").value) { $("#zoek").value = ""; teken(); } else if (ui.sel && !ui.concept) naar(ui.tab); }
  else if (ev.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) { ev.preventDefault(); $("#zoek").focus(); }
});
$("#inhoud").addEventListener("focusout", () => setTimeout(() => { if (uitgesteld) teken("extern"); }, 0));
/* het schuifblad: slepen aan de greep, of erop tikken */
{ const gr = $("#greep"), pan = $("#paneel"); let y0 = null, h0, dy;
  gr.addEventListener("pointerdown", ev => { y0 = ev.clientY; h0 = pan.offsetHeight; dy = 0; try { gr.setPointerCapture(ev.pointerId); } catch {} pan.classList.add("sleept"); });
  gr.addEventListener("pointermove", ev => { if (y0 === null) return; dy = y0 - ev.clientY; if (Math.abs(dy) > 5) pan.style.height = Math.max(60, Math.min(vak.h, h0 + dy)) + "px"; });
  const eind = ev => { if (y0 === null) return; y0 = null; pan.classList.remove("sleept"); const b = ui.blad, op = dy > 0;
    let n; if (ev.type === "pointercancel") n = b; else if (Math.abs(dy) < 8) n = b === "laag" ? "half" : b === "kaart" || b === "half" ? "vol" : ui.tab === "kaart" ? "laag" : "half"; else if (b === "kaart") n = op ? "vol" : Math.abs(dy) > 50 ? "dicht" : b; else { const f = pan.offsetHeight / vak.h + (Math.abs(dy) > 40 ? op ? .15 : -.15 : 0); n = f > .74 ? "vol" : f > .32 ? "half" : "laag"; }
    if (ui.sel && (n === "laag" || n === "half" && b === "vol")) n = "kaart"; if (n === "dicht") { zetBlad(b); return naar(ui.tab); } zetBlad(n); teken(); };
  gr.addEventListener("pointerup", eind); gr.addEventListener("pointercancel", eind); gr.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); zetBlad(ui.blad === "vol" ? "laag" : "vol"); teken(); } }); }
smal.addEventListener("change", () => { zetBlad(ui.blad); teken(); });
/* telefoon: tijdens typen maakt de kaart plaats voor het zoekresultaat */
const typveld = t => t.matches?.("#paneel input:not([type=checkbox]):not([type=file]):not([readonly]),#paneel textarea");
document.addEventListener("focusin", ev => { if (smal.matches && typveld(ev.target)) { $("#app").classList.add("typt"); setTimeout(() => ev.target.isConnected && ev.target.id !== "zoek" && ev.target.scrollIntoView({ block: "center" }), 250); } });
document.addEventListener("focusout", () => setTimeout(() => { if (!typveld(document.activeElement)) $("#app").classList.remove("typt"); }, 120));
if (window.visualViewport) { const pas = () => { if (visualViewport.scale > 1.01) return; const h = visualViewport.height; document.documentElement.style.height = innerHeight - h > 80 ? h + "px" : ""; if (document.documentElement.style.height) scrollTo(0, 0); }; visualViewport.addEventListener("resize", pas); visualViewport.addEventListener("scroll", pas); }
addEventListener("hashchange", route);

/* ---------- starten ---------- */
async function begint(bewaard) {
  if (bewaard?.ui) { ui = { ...ui, ...bewaard.ui }; start = bewaard.start || []; }
  const haal = async f => { const r = await fetch(f); if (!r.ok) throw r.status; return r.json(); };
  try {
    const [g, p, extra, ont] = await Promise.all([haal("gemeenten.json"), haal("plaatsen.json"), haal("buurtschappen.json").catch(() => []), haal("ontdek.json").catch(() => ({}))]);   // het laatste bestand mag ontbreken
    for (const x of g) if (FUSIES[x.id]) { const d = g.find(y => y.id === FUSIES[x.id]); d.r = d.r.concat(x.r); }
    G = g.filter(x => !FUSIES[x.id]).sort((a, b) => nl(a.n.replace(/^'s-/, ""), b.n.replace(/^'s-/, "")));
    G.forEach(x => { x.z = plat(x.n); x.plaatsen = []; x.opNaam = new Map(); gem.set(x.id, x); });
    P = [...p, ...extra.filter(x => !x[4])].map(([n, gid, lat, lon, k, al]) => ({ n, g: FUSIES[gid] || gid, lat, lon, kern: !!k, kort: n.split(" / ")[0], z: [n, ...(al || [])].map(plat) }));
    for (const q of P) { const x = gem.get(q.g); x.plaatsen.push(q); x.opNaam.set(q.n, q); }
    for (const [n, gid, , , k, al] of extra) if (k) gem.get(FUSIES[gid] || gid).opNaam.get(n)?.z.push(...al.map(plat));   // Friese en andere namen
    G.forEach(x => x.plaatsen.sort((a, b) => b.kern - a.kern || nl(a.n, b.n)));
    G.forEach(x => { [x.lon, x.lat] = x.l; }); zetHighlights(ont);
  } catch { $("#inhoud").innerHTML = `<h2>De kaart laadt niet</h2><p class="stil">Controleer je verbinding en open de pagina opnieuw.</p>`; $("#stand").textContent = "Geen verbinding"; return; }
  $("#springer").innerHTML = `<button data-a="spring" data-v="">Heel Nederland</button>${PROV.map(p => `<button data-a="spring" data-v="${p}">${p} <small></small></button>`).join("")}`;
  kleuren(); bouwKaart(); meet(); new ResizeObserver(meet).observe($("#veld"));
  const verf = () => { kleuren(); plan(); }; matchMedia("(prefers-color-scheme:dark)").addEventListener("change", verf); new MutationObserver(verf).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  document.fonts?.ready.then(() => { G.forEach(x => { x.tb = 0; }); plan(); });
  const c = ui.concept, pf = ui.pf; route(); if (bewaard?.ui) { ui.concept = c; ui.pf = pf; teken(); }
  if (window.ToeristKoppeling) KOP = window.ToeristKoppeling({
    $, e, mv, meld, teken, zichtUitleg, naar, kopieer, neemStand, naarLokaal, lees, kaartLijst, acties, bewaar, toonHeel, neemOver, voegSamen, wijzig, namen, gem, rec,
    toonStand: bron => { S = neemOver(bron); terug = null; ui.per = null; ui.met = null; fades.clear(); sync = KOP.syncTekst(); $("#melding").hidden = true; toonHeel(); }, zetProf: p => { if (!profVuil && p) prof = JSON.parse(JSON.stringify(p)); },
    spoelLeeg: async () => { clearTimeout(spoel); for (let n = 0; n < 40 && (spoelt || vuil.size || profVuil); n++) { if (!spoelt) { await spoelDoor(); if (vuil.size) break; } else await wacht(150); } return !vuil.size && !bezig.size; },
    hervat: (g, p) => { for (const [i, r] of Object.entries(neemOver(g))) S[i] = r; for (const i in g) if (gem.has(i) && !schoon(g[i]).s) delete S[i]; if (p) prof = { ...prof, ...p }; bewaar(Object.keys(g).filter(i => gem.has(i)), !!p); teken(); },
    ui: () => ui, prof: () => prof, stand: () => ({ g: S, prof }), aantal: () => alleG().length, account: () => modus === "account",
    zetKaarten: l => { kaarten = l.map(schoneKaart); metOpschonen(); if (ui.tab === "samen") teken("extern"); },
    leeg: () => { S = {}; prof = {}; ui.was = null; ui.kies = null; vuil.clear(); profVuil = false; klaar = false; modus = "laden"; ui.met = null; ui.stap = 0; start = []; terug = null; },
    wisLokaal: () => { try { localStorage.removeItem(LS); } catch {} },
  });
  verbind();
  haal("vlaggen.json").then(l => { for (const x of l) { const src = "data:image/svg+xml," + encodeURIComponent(x.svg), img = new Image(); V[x.id] = { src, img }; img.onload = plan; img.src = src; } teken("extern"); }, () => {});
  if (!window.claude?.use) { down = { save: async ({ filename, data }) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } }; teken(); }
  try { window.claude?.use?.("downloads")?.then(d => { down = d; if (d) teken("extern"); }, () => {}); } catch {}
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ ui: { ...ui, kaart: null, imp: null, beeld: null, blob: null, wis: false }, start }));
hot?.ready ? hot.ready(begint) : begint(hot?.data);
}
