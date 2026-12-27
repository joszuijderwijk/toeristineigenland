/* Accounts en delen op een eigen server. app.js roept dit aan als het bestand geladen is. */
window.ToeristKoppeling = app => {
  const { $, e, mv } = app;
  let bekend = false, nodigt = null, nodigOpen = false, ik = null, merk = "", reg = "open", gast = null, form = null, foutTekst = "", herstel = "", vraag = "", klok;
  let gasten = false, eigen = {}, versies = {}, samen = null, uitnodiging = null, bron = null, haalt = null, nogEens = false, verstuurd = 0, nieuwForm = false;
  const klant = Math.random().toString(36).slice(2, 12), WACHT = "toerist:wacht";
  const linkCode = () => location.pathname.match(/^\/met\/([a-z0-9]{12})$/)?.[1], samenCode = () => location.pathname.match(/^\/samen\/([a-z0-9]{12})$/)?.[1];
  const actief = () => app.ui().kaart, schoonPad = () => { if (location.pathname !== "/") history.replaceState(null, "", "/" + location.hash); };

  async function vraagApi(m, pad, data) {
    let r; try { r = await fetch("/api/" + pad, { method: m, credentials: "same-origin", ...(data ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) } : {}) }); }
    catch { throw { code: "unavailable", message: "De server is niet bereikbaar." }; }
    const j = await r.json().catch(() => ({})); if (r.ok) return j;
    throw { code: r.status === 401 && pad === "kaart" ? "uitgelogd" : r.status === 429 && pad === "kaart" || r.status === 503 ? "resource_exhausted" : "fout", message: j.fout || "Er ging iets mis." };
  }
  const post = (pad, d = {}) => vraagApi("POST", pad, d);
  const lijst = () => app.zetKaarten([...(gast ? [gast] : []), ...(ik?.vrienden || [])]);
  /* de stand ophalen; na een seintje van de server of als de pagina weer in beeld komt */
  const leesV = g => { for (const i in g) versies[i] = g[i].v; };
  function haal(eerste) { if (haalt) { nogEens = true; return haalt; } haalt = haalNu(eerste).finally(() => { haalt = null; if (nogEens) { nogEens = false; haal().catch(() => {}); } }); return haalt; }
  async function haalNu(eerste) {
    const n = verstuurd, j = await vraagApi("GET", "ik" + (merk && !eerste ? "?merk=" + merk : ""));
    if (!j.in) { reg = j.registreren; gasten = j.gasten; if (ik) verlopen(); return false; }
    if (!j.zelfde) {
      if (n !== verstuurd) { nogEens = true; return true; }
      ik = j; reg = j.registreren; merk = j.merk; eigen = j.g; if (!actief()) { versies = {}; leesV(j.g); app.neemStand(j.g, j.profiel, true); } else app.zetProf(j.profiel); lijst();
      if (actief() && !j.samen.some(x => x.id === actief())) { app.meld("Deze gedeelde kaart is er niet meer."); await wissel(null, true, true); }
    }
    if (actief() && !eerste) await haalSamen(); if (!j.zelfde) app.teken("extern"); return true;
  }
  async function haalSamen(vers) {
    const id = actief(), n = verstuurd, j = await vraagApi("GET", `samen?id=${id}${samen && !vers ? "&merk=" + samen.merk : ""}`); if (j.zelfde || actief() !== id) return; if (n !== verstuurd) { nogEens = true; return; }
    const was = samen; samen = j; versies = {}; leesV(j.g);
    if (vers) app.toonStand(j.g); else {
      app.neemStand(j.g, null, true); const nw = Object.entries(j.g).filter(([i, x]) => x.s && x.door !== "jij" && was.g[i]?.s !== x.s);
      if (nw.length) app.meld(nw.length === 1 ? `${nw[0][1].door || "Iemand"} zette ${app.gem.get(nw[0][0])?.n || "een gemeente"} op ${nw[0][1].s === "w" ? "de verlanglijst" : "de kaart"}` : `${nw.length} gemeenten bijgewerkt door ${app.namen([...new Set(nw.map(x => x[1].door || "iemand"))])}`);
    }
    app.teken("extern");
  }
  async function wissel(id, blijf, stil) {
    if (!id && !actief()) return; if (!stil && !await app.spoelLeeg()) return app.meld("Eerst moet je laatste wijziging worden opgeslagen. Controleer je verbinding.");
    app.ui().kaart = id || null; samen = null;
    try { if (id) await haalSamen(true); else { versies = {}; leesV(eigen); app.toonStand(eigen); merk = ""; haal().catch(() => {}); } } catch (x) { app.ui().kaart = null; app.toonStand(eigen); app.meld(x.message); }
    luister(); if (!blijf) app.naar("kaart"); app.teken();
  }
  function luister() { bron?.close(); bron = null; if (!ik || !window.EventSource) return; bron = new EventSource(`/api/live?k=${klant}${actief() ? "&kaart=" + actief() : ""}`); bron.onmessage = () => haal().catch(() => {}); let eerder = false; bron.onopen = () => { if (eerder) haal().catch(() => {}); eerder = true; }; }
  function volg() { clearInterval(klok); klok = setInterval(() => { if (!document.hidden) haal().catch(() => {}); }, 60000); luister(); }
  document.addEventListener("visibilitychange", () => { if (document.hidden || !ik) return; if (!bron || bron.readyState === 2) luister(); haal().catch(() => {}); });
  addEventListener("online", () => { if (ik) { luister(); haal().catch(() => {}); app.bewaar([]); } });
  function verlopen(bewaar) { ik = null; merk = ""; clearInterval(klok); bron?.close(); bron = null; app.ui().kaart = null; samen = null; foutTekst = "Je bent uitgelogd. Log opnieuw in om verder te gaan."; form = "in"; if (!bewaar) app.leeg(); app.naarLokaal(); lijst(); app.naar("account"); app.teken(); }
  /* zonder account: de kaart staat in een sessie op deze server, herkend aan een cookie */
  async function zorgSessie() { if (!ik) { await post("gast"); const j = await vraagApi("GET", "ik"); ik = j; merk = ""; volg(); lijst(); } }
  /* wat door een slechte verbinding niet weg is, blijft in de browser tot het wel lukt */
  const onthoud = (g, p) => { if (Object.keys(g).length || p) try { localStorage.setItem(WACHT, JSON.stringify({ wie: ik?.id || "", g, p })); } catch {} };
  const vergeet = () => { try { localStorage.removeItem(WACHT); } catch {} };
  /* de kaart achter een deellink blijft ook bijgewerkt, zonder dat je reisgenoten bent */
  setInterval(async () => { if (gast && !document.hidden && app.ui().met?.includes("gast")) try { const j = await vraagApi("GET", "kijk?code=" + linkCode()); if (gast && JSON.stringify(j) !== JSON.stringify(gast)) { gast = j; lijst(); app.teken("extern"); } } catch {} }, 15000);
  function hervat() { try { const w = JSON.parse(localStorage.getItem(WACHT)); if (w && (!w.wie || w.wie === ik?.id)) app.hervat(w.g || {}, w.p); else if (w) vergeet(); } catch {} }

  async function verbind() {
    let binnen = false; try { binnen = await haal(true); } catch (x) { app.meld(x.message); } bekend = true;
    const oud = app.lees();
    if (binnen) volg(); else if (gasten) app.neemStand({}, null, true); else app.naarLokaal();
    if (binnen || gasten) { hervat(); if (Object.keys(oud?.g || {}).length && !app.aantal()) app.acties.overzetten(); }
    if (samenCode()) try {
      uitnodiging = await vraagApi("GET", "samenkijk?code=" + samenCode());
      if (uitnodiging.lid) { const { id } = uitnodiging; uitnodiging = null; await wissel(id); schoonPad(); } else app.naar("samen");
    } catch (x) { uitnodiging = null; schoonPad(); app.meld(x.message); }
    else if (linkCode()) try {
      gast = await vraagApi("GET", "kijk?code=" + linkCode());
      if (gast.zelf) { gast = null; history.replaceState(null, "", "/#samen"); app.naar("samen"); app.meld("Dit is je eigen link. Stuur hem naar iemand anders."); }
      else if (gast.vriend) { const v = gast.vriendId; gast = null; lijst(); history.replaceState(null, "", "/#samen"); app.naar("samen"); app.acties.met(v); }
      else { lijst(); app.naar("samen"); setTimeout(() => app.acties.met("gast"), 0); }
    } catch (x) { gast = null; history.replaceState(null, "", "/"); app.meld(x.message); }
    app.teken();
  }
  async function naInloggen(nieuw) {   // de kaart uit de browser meenemen
    const lokaal = app.lees(); if (actief()) { app.ui().kaart = null; samen = null; } app.leeg(); merk = ""; ik = null; form = null; foutTekst = ""; vergeet(); await haal(true); volg();
    const heeft = Object.keys(lokaal?.g || {}).length; if (heeft && (nieuw || !app.aantal())) app.acties.overzetten(); app.teken();
  }

  const veld = (id, l, t, x = "") => `<label for="${id}">${l}<input id="${id}" type="${t}" required ${x}></label>`;
  function formulier() {
    const kn = (f, t) => `<button type="button" class="tekst" data-a="acform" data-v="${f}">${t}</button>`, ft = foutTekst ? `<p class="fouttekst" role="alert">${e(foutTekst)}</p>` : "";
    const naam = veld("ac-naam", "Gebruikersnaam", "text", 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30"'), nieuwWw = veld("ac-ww", form === "herstel" ? "Nieuw wachtwoord" : "Wachtwoord", "password", 'autocomplete="new-password" minlength="10" maxlength="200" aria-describedby="ac-uit"');
    if (form === "nieuw") return reg === "dicht" ? `<div class="doos"><strong>Nieuwe accounts maken staat hier uit</strong>${kn("in", "Inloggen")}</div>` : `<form id="account">${ft}${naam}${nieuwWw}<p id="ac-uit" class="stil klein" style="margin:0">Minstens 10 tekens. Een paar losse woorden werkt goed.</p>${reg === "code" ? veld("ac-code", "Uitnodigingscode", "text", 'autocomplete="off"') : ""}<p class="stil klein" style="margin:0">Door een account te maken bewaren we je kaart op deze server. <a href="/privacy" target="_blank">Lees wat we bewaren</a>.</p><button class="knop">Account maken</button></form>`;
    if (form === "herstel") return `<form id="account"><strong>Wachtwoord vergeten</strong>${ft}${naam}${veld("ac-herstel", "Herstelcode", "text", 'autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="xxxxx-xxxxx-xxxxx-xxxxx"')}${nieuwWw}<button class="knop">Nieuw wachtwoord instellen</button>${kn("in", "Terug naar inloggen")}</form>`;
    return `<form id="account">${ft}${naam}${veld("ac-ww", "Wachtwoord", "password", 'autocomplete="current-password" maxlength="200"')}<button class="knop">Inloggen</button>${kn("herstel", "Wachtwoord vergeten")}</form>`;
  }
  const echt = () => ik && !ik.gast;
  const kan = () => reg === "dicht" ? "Inloggen" : "Account maken";
  const knoppen = () => `<div class="rij twee">${reg === "dicht" ? "" : `<button class="knop" data-a="maak">Account maken</button>`}<button class="knop${reg === "dicht" ? "" : " licht"}" data-a="inlog">Inloggen</button></div>`;
  /* de knop naast het zoekveld, op elk scherm in beeld */
  const wie = () => !bekend ? null : echt() ? { t: (app.prof().naam || ik.naam)[0].toUpperCase(), k: "ik", l: `Je account, ingelogd als ${ik.naam}` } : { t: "Inloggen", k: "", l: reg === "dicht" ? "Inloggen" : "Inloggen of een account maken" };
  const kort = () => echt() ? `<p class="stil">Ingelogd als <strong>${e(ik.naam)}</strong>. Je kaart wordt vanzelf bewaard.</p>` : `<div class="doos stap"><strong>Je bent niet ingelogd</strong><p>Je kaart is nu alleen in deze browser te openen. Met een account ook op je andere apparaten.</p>${knoppen()}</div>`;
  const strook = () => herstelBlok();
  const welkom = () => echt() ? "" : `<button class="knop licht breed" data-a="inlog">Inloggen</button><p class="stil klein">Beginnen kan ${gasten ? "zonder account" : "meteen"}. Je kaart bewaar je later met een naam en een wachtwoord.</p>`;
  /* laatste scherm van de startvragen */
  const eind = () => `${gast ? `<button class="knop breed" data-a="naargast">Vergelijk met ${e(gast.naam)}</button>` : ""}${echt() || !app.aantal() || reg === "dicht" ? "" : `<div class="doos"><strong>Nu nog bewaren</strong><p style="margin:0">Zonder account staat je kaart alleen in deze browser. Een naam en een wachtwoord zijn genoeg, een e-mailadres is niet nodig.</p>${knoppen()}</div>`}`;
  const naamVeld = () => `<label for="mijnnaam" style="font-weight:600;display:block;margin:4px 0">Je naam op de kaart</label><input id="mijnnaam" maxlength="40" value="${e(app.prof().naam || "")}" placeholder="Bijvoorbeeld Jos" autocomplete="nickname">`;
  const samenLink = () => location.origin + "/samen/" + samen.code;
  /* bovenaan Mijn kaart: wisselen, wie er meekijkt en uitnodigen */
  function kaartKop() {
    const l = ik?.samen || []; if (!l.length) return ""; const s = actief() && samen;
    const kop = `<div class="chips wissel" role="group" aria-label="Welke kaart"><button class="chip" data-a="wissel" data-v="" aria-pressed="${!actief()}">Mijn kaart</button>${l.map(x => `<button class="chip" data-a="wissel" data-v="${x.id}" aria-pressed="${actief() === x.id}">${e(x.naam)}</button>`).join("")}</div>`;
    if (!s) return kop; const hier = s.leden.filter(x => x.hier && !x.ik).map(x => x.naam), mis = Object.entries(s.g).filter(([i, x]) => x.s === "g" && eigen[i]?.s !== "g").length, vr = s.leden.filter(x => !x.ik && ik.vrienden.some(v => v.id === x.id)).map(x => x.id);
    return `${kop}<div class="doos"><p style="margin:0"><strong>${s.leden.length > 1 ? "Samen met " + e(app.namen(s.leden.filter(x => !x.ik).map(x => x.naam))) : "Nodig nu iemand uit voor deze kaart"}</strong>${hier.length ? `<br><span class="live">${e(app.namen(hier))} ${hier.length === 1 ? "kijkt" : "kijken"} nu mee</span>` : ""}</p>
      ${mis ? `<p style="margin:0">${mv(mis, "gemeente staat", "gemeenten staan")} nog niet op je eigen kaart. <button class="tekst" style="padding:0;min-height:0" data-a="neemover">Overnemen</button></p>` : ""}
      <div class="rij">${s.code ? `<button class="knop${s.leden.length > 1 ? " licht" : ""}" data-a="samendeel">${navigator.share ? "Link sturen" : "Link kopiëren"}</button>` : ""}${vr.length ? `<button class="tekst" data-a="ledenverg" data-v="${vr.join()}">Onze eigen kaarten vergelijken</button>` : ""}</div>
      <details><summary class="tekst">Beheren</summary><div class="chips">${ik.vrienden.filter(v => !s.leden.some(x => x.id === v.id)).map(v => `<button class="chip" data-a="samenbij" data-v="${v.id}">${e(v.naam)} toevoegen</button>`).join("")}</div><button class="tekst" data-a="samenlink" data-v="${s.code ? "" : "1"}">${s.code ? "Uitnodigingslink uitzetten" : "Uitnodigingslink maken"}</button><br><button class="tekst" style="color:var(--fout)" data-a="samenweg">${vraag === "weg" ? "Zeker weten? Tik nog eens" : s.leden.length > 1 ? "Deze kaart verlaten" : "Deze kaart wissen"}</button></details></div>`;
  }
  const samenLijst = () => `<h3>Samen één kaart bijhouden</h3><p class="stil">Voor je gezin, je partner of een vriendengroep. Iedereen tikt aan op dezelfde kaart. Je eigen kaart blijft apart.</p>${ik?.samen.length ? `<ul class="lijst">${ik.samen.map(x => `<li><button class="naam" data-a="wissel" data-v="${x.id}">${e(x.naam)}<small>${mv(x.n, "gemeente", "gemeenten")}, ${e(app.namen(x.leden))}</small></button></li>`).join("")}</ul>` : ""}
    ${nieuwForm ? `<form id="samenform"><strong>Nieuwe gedeelde kaart</strong>${foutTekst && !form ? `<p class="fouttekst" role="alert">${e(foutTekst)}</p>` : ""}${veld("sk-naam", "Naam van de kaart", "text", 'maxlength="30" autocomplete="off" placeholder="Bijvoorbeeld Weekendjes weg"')}${ik?.vrienden.length ? `<fieldset><legend>Met wie</legend>${ik.vrienden.map(v => `<label class="schakel" style="display:flex"><input type="checkbox" name="sk-wie" value="${v.id}">${e(v.naam)}</label>`).join("")}</fieldset><label class="schakel" style="display:flex"><input type="checkbox" id="sk-overlap" checked>Begin met waar we allemaal al waren</label>` : `<p class="stil klein" style="margin:0">Je krijgt een link om anderen uit te nodigen.</p>`}<div class="rij"><button class="knop">Maken</button><button type="button" class="tekst" data-a="samenform" data-v="">Annuleren</button></div></form>` : `<button class="knop licht" data-a="samenform" data-v="1">Kaart voor een groep maken</button>`}`;
  const herstelBlok = () => herstel ? `<div class="doos"><strong>Bewaar je herstelcode</strong><p style="margin:0">Hiermee kom je weer binnen als je je wachtwoord vergeet. Je ziet hem maar één keer.</p><p class="code">${e(herstel)}</p><div class="rij"><button class="knop" data-a="herstelkopie">Kopiëren</button><button class="knop licht" data-a="hersteldicht">Ik heb hem bewaard</button></div></div>` : "";
  const metLink = c => location.origin + "/met/" + c, link = () => metLink(ik.deelcode);

  function samenScherm() {
    if (uitnodiging) return `<div class="doos"><strong>Doe mee met “${e(uitnodiging.naam)}”</strong><p style="margin:0">Een gedeelde kaart van ${e(app.namen(uitnodiging.leden))}. Iedereen die meedoet kan alles zien en aanpassen, ook elkaars notities op die kaart. Je eigen kaart blijft van jou.</p>${naamVeld()}<div class="rij"><button class="knop" data-a="meedoen">Meedoen</button><button class="tekst" data-a="nietmee">Nee, bedankt</button></div></div>`;
    if (!ik && !gasten) return `<p>Met een account nodig je mensen uit om kaarten te vergelijken. Je ziet dan ook waar jullie allebei nog niet waren.</p>${gast ? `<button class="knop" data-a="met" data-v="gast" style="margin-bottom:12px">Vergelijk met ${e(gast.naam)}</button>` : ""}${knoppen()}`;
    const vr = ik?.vrienden || [], wacht = ik?.wacht || [], open = ik?.deelcode, vers = nodigt && wacht.find(x => x.code === nodigt), kruis = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>', gez = (n, k = "") => `<span class="gezicht ${k}" aria-hidden="true">${e((n[0] || "?").toUpperCase())}</span>`;
    const stand = vr.length ? `${e(app.namen(vr.map(v => v.naam)))} ${vr.length === 1 ? "ziet" : "zien"} je kaart${open ? ", net als iedereen met je openbare link" : ""}.` : open ? "Iedereen met je openbare link ziet je kaart." : wacht.length ? "Nog niemand heeft je uitnodiging aangenomen." : "Je kaart is privé. Alleen jij ziet hem.";
    return `${herstelBlok()}${gastBlok()}<p class="wieziet ${vr.length || open ? "aan" : ""}">${stand}</p>${vr.length || wacht.length || nodigOpen ? "" : `<p class="stil">Nodig iemand uit en jullie leggen je kaarten naast elkaar: wie was waar, en waar zijn jullie allebei nog niet geweest?</p>`}
    ${vr.length || wacht.length ? `<ul class="lijst">${vr.map(v => `<li>${gez(v.naam)}<button class="naam" data-a="met" data-v="${v.id}">${e(v.naam)}<small>${mv(v.g.length, "gemeente", "gemeenten")}, jullie zien elkaars kaart</small></button><button class="knop licht" data-a="met" data-v="${v.id}">Vergelijk</button><button class="sluit" data-a="vraagvr" data-v="${v.id}" aria-label="Stoppen met delen met ${e(v.naam)}">${kruis}</button></li>${vraag === v.id ? `<li class="vraag"><div class="doos"><p style="margin:0">Stoppen met delen met ${e(v.naam)}? Jullie zien elkaars kaart dan niet meer.${open ? " Je openbare link blijft werken." : ""}</p><div class="rij"><button class="knop gevaar" data-a="ontvriend" data-v="${v.id}">Stoppen</button><button class="knop licht" data-a="vraagweg">Annuleren</button></div></div></li>` : ""}`).join("")}
      ${wacht.map(w => `<li>${gez(w.voor, "wacht")}<span class="naam">${e(w.voor)}<small>${w.geopend ? "Heeft de link geopend" : "Uitgenodigd, nog niet geopend"}</small></span><button class="knop licht" data-a="nodigkopie" data-v="${w.code}">Link</button><button class="sluit" data-a="nodigweg" data-v="${w.code}" aria-label="Uitnodiging voor ${e(w.voor)} intrekken">${kruis}</button></li>`).join("")}</ul>` : ""}
    ${vers ? `<div class="doos"><strong>Stuur deze link naar ${e(vers.voor)}</strong><input readonly value="${e(metLink(vers.code))}" aria-label="Link voor ${e(vers.voor)}" id="nodiglink"><div class="rij">${navigator.share ? `<button class="knop" data-a="nodigdeel" data-v="${vers.code}">Versturen</button>` : ""}<button class="knop${navigator.share ? " licht" : ""}" data-a="nodigkopie" data-v="${vers.code}">Link kopiëren</button><button class="tekst" data-a="nodigklaar">Klaar</button></div><p class="stil klein" style="margin:0">De link werkt tot ${e(vers.voor)} hem aanneemt. Daarna zien jullie elkaars kaart.</p></div>`
      : nodigOpen ? `<form id="nodigform">${foutTekst && !form ? `<p class="fouttekst" role="alert">${e(foutTekst)}</p>` : ""}${app.prof().naam ? "" : `<div>${naamVeld()}</div>`}${veld("nodig-wie", "Wie nodig je uit?", "text", 'maxlength="40" autocomplete="off" placeholder="Bijvoorbeeld Sanne"')}<div class="rij"><button class="knop">Link maken</button><button type="button" class="tekst" data-a="nodigopen" data-v="">Annuleren</button></div></form>`
      : `<button class="knop${vr.length || wacht.length ? " licht" : ""}" data-a="nodigopen" data-v="1">Iemand uitnodigen</button>`}
    <h3>Wat ziet een ander?</h3>${app.zichtUitleg}${nodigOpen && !app.prof().naam ? "" : `<div style="margin-top:12px">${naamVeld()}</div>`}
    ${samenLijst()}
    <h3>Openbare link</h3>${open ? `<p class="stil">Iedereen met deze link kan meekijken, zonder dat je weet wie.</p><input id="deellink" readonly value="${e(link())}" aria-label="Je openbare link"><div class="rij" style="margin-top:8px"><button class="knop licht" data-a="linkkopie">Link kopiëren</button><button class="tekst" data-a="linkuit">Link uitzetten</button><button class="tekst" data-a="linknieuw">Nieuwe link</button></div>`
      : `<p class="stil">Voor op je site of in een groep. Iedereen met de link kan meekijken, niemand kan iets wijzigen.</p><button class="knop licht" data-a="linkaan">Openbare link maken</button>`}`;
  }
  /* onder de vergelijking als je iemands link opende */
  function gastBlok() {
    if (!gast) return ""; const kijk = app.ui().met?.includes("gast") ? "" : `<button class="knop licht" data-a="met" data-v="gast">Vergelijken</button>`;
    const wat = `Jullie zien dan van elkaar: naam, gemeenten, verlanglijst en aantal plaatsen. Welke plaatsen, datums en notities blijven privé.`;
    return ik && app.aantal() || echt() ? `<div class="doos"><strong>${gast.voor ? `${e(gast.naam)} nodigt je uit om kaarten te vergelijken` : `Ook jouw kaart delen met ${e(gast.naam)}?`}</strong><p class="stil klein" style="margin:0">${wat}</p>${app.prof().naam ? "" : `<div>${naamVeld()}</div>`}<div class="rij"><button class="knop" data-a="vriend">${gast.voor ? "Aannemen" : "Kaarten delen"}</button>${kijk}</div></div>`
      : `<div class="doos"><strong>${gast.voor ? `${e(gast.naam)} nodigt je uit om kaarten te vergelijken` : "Leg je eigen kaart ernaast"}</strong><p class="stil klein" style="margin:0">Vul eerst je eigen kaart in met vier korte vragen. Daarna zie je waar jij en ${e(gast.naam)} allebei nog niet waren.${gasten ? " Een account is niet nodig." : ""}</p><div class="rij">${!gasten ? `<button class="knop" data-a="ga" data-v="account">Account maken</button>` : `<button class="knop" data-a="startvragen">Mijn kaart invullen</button>`}${kijk}</div></div>`;
  }
  function account() {
    if (!bekend) return `<h2>Account</h2><p class="stil">Een ogenblik.</p>`;
    if (!echt()) { if (!form) form = reg === "dicht" || !app.aantal() ? "in" : "nieuw"; const keus = form === "herstel" || reg === "dicht" ? "" : `<div class="keuze twee" role="group" aria-label="Inloggen of account maken" style="margin-top:4px"><button data-a="acform" data-v="in" aria-pressed="${form === "in"}">Inloggen</button><button data-a="acform" data-v="nieuw" aria-pressed="${form === "nieuw"}">Account maken</button></div>`; return keus + (form === "nieuw" ? `<h2>Bewaar je kaart in een account</h2><ul class="voordeel"><li>Open je kaart op je telefoon en je computer</li><li>Blijf de kaarten van anderen volgen</li><li>Raak niets kwijt als je je browser wist</li></ul>${app.aantal() ? `<p>Je kaart met ${mv(app.aantal(), "gemeente", "gemeenten")} gaat mee.</p>` : ""}${formulier()}` : `<h2>${form === "herstel" ? "Kom weer binnen" : "Welkom terug"}</h2>${formulier()}`); }
    return `<button class="tekst" data-a="ga" data-v="ik">‹ Ik</button><h2>Je account</h2>${herstelBlok()}${herstel ? `<div class="rij" style="margin-bottom:16px"><button class="tekst" data-a="ga" data-v="kaart">Naar mijn kaart</button><button class="tekst" data-a="ga" data-v="samen">Iemand uitnodigen</button></div>` : ""}<p>Ingelogd als <strong>${e(ik.naam)}</strong></p><div class="rij"><button class="knop licht" data-a="uitloggen">Uitloggen</button><button class="tekst" data-a="acform" data-v="ww">Wachtwoord wijzigen</button></div>
    <div style="margin:18px 0">${naamVeld()}</div>
    ${form === "ww" ? `<form id="account">${foutTekst ? `<p class="fouttekst" role="alert">${e(foutTekst)}</p>` : ""}${veld("ac-oud", "Huidig wachtwoord", "password", 'autocomplete="current-password"')}${veld("ac-ww", "Nieuw wachtwoord", "password", 'autocomplete="new-password" minlength="10" maxlength="200"')}<p class="stil klein" style="margin:0">Je krijgt ook een nieuwe herstelcode. Andere apparaten worden uitgelogd.</p><div class="rij"><button class="knop">Wijzigen</button><button type="button" class="tekst" data-a="acform" data-v="">Annuleren</button></div></form>` : ""}
    ${form === "weg" ? `<form id="account"><strong>Account verwijderen</strong><p style="margin:0">Je account, kaart, bezoeken en notities worden meteen van de server gewist. Bewaar eerst een back-up als je ze wilt houden.</p>${foutTekst ? `<p class="fouttekst" role="alert">${e(foutTekst)}</p>` : ""}${veld("ac-ww", "Je wachtwoord", "password", 'autocomplete="current-password"')}<div class="rij"><button class="knop gevaar">Definitief verwijderen</button><button type="button" class="tekst" data-a="acform" data-v="">Annuleren</button></div></form>` : `<button class="tekst" style="color:var(--fout)" data-a="acform" data-v="weg">Account verwijderen</button>`} <a href="/privacy" target="_blank">Wat we bewaren</a>`;
  }

  const heeftNaam = () => { if ((app.prof().naam || $("#mijnnaam")?.value || "").trim()) return true; app.meld("Vul eerst je naam in, dan weten anderen wie je bent."); $("#mijnnaam")?.focus(); return false; };
  /* sessie openen als die er nog niet is, en de ingevulde naam meesturen */
  const klaarOmTeDelen = async () => { await zorgSessie(); const n = $("#mijnnaam")?.value.trim(); if (n && n !== app.prof().naam) app.hervat({}, { naam: n.slice(0, 40) }); await app.spoelLeeg(); };
  const doe = fn => async (...a) => { try { await fn(...a); } catch (x) { app.meld(x.message || "Er ging iets mis."); } };
  Object.assign(app.acties, {
    inlog: () => { form = "in"; foutTekst = ""; app.naar("account"); }, maak: () => { form = "nieuw"; foutTekst = ""; app.naar("account"); }, naargast: () => { app.ui().stap = 0; app.naar("samen"); setTimeout(() => app.acties.met("gast"), 0); },
    nodigopen: doe(async v => { nodigOpen = !!v; foutTekst = ""; app.teken(); (v && !app.prof().naam ? $("#mijnnaam") : $("#nodig-wie"))?.focus(); }), nodigklaar: () => { nodigt = null; app.teken(); }, nodigkopie: v => app.kopieer(metLink(v)),
    nodigdeel: v => navigator.share({ title: "Toerist in eigen land", text: "Leg jouw kaart van Nederland naast de mijne:", url: metLink(v) }).catch(() => {}),
    nodigweg: doe(async v => { await post("nodigweg", { code: v }); if (nodigt === v) nodigt = null; await haal(true); app.teken(); app.meld("Uitnodiging ingetrokken. De link werkt niet meer."); }),
    samendeel: () => navigator.share ? navigator.share({ title: samen.naam, text: `Doe mee met onze kaart “${samen.naam}”:`, url: samenLink() }).catch(() => {}) : app.kopieer(samenLink()),
    acform: v => { form = v || null; foutTekst = ""; app.teken(); $("#ac-naam,#ac-oud,#ac-ww")?.focus(); },
    herstelkopie: () => app.kopieer(herstel), hersteldicht: () => { herstel = ""; app.teken(); },
    linkaan: doe(async () => { if (!heeftNaam()) return; await klaarOmTeDelen(); ik.deelcode = (await post("deel", { aan: true })).deelcode; app.teken(); }),
    linknieuw: doe(async () => { ik.deelcode = (await post("deel", { aan: true, nieuw: true })).deelcode; app.teken(); app.meld("Nieuwe link gemaakt. De oude werkt niet meer."); }),
    linkuit: doe(async () => { await post("deel", { aan: false }); ik.deelcode = null; app.teken(); app.meld("Je openbare link werkt niet meer. Wie je zelf uitnodigde blijft je kaart zien."); }),
    linkkopie: () => app.kopieer(link()),
    linkdeel: () => navigator.share({ title: "Toerist in eigen land", text: "Leg jouw kaart van Nederland naast de mijne:", url: link() }).catch(() => {}),
    vriend: doe(async () => { if (!heeftNaam()) return; await klaarOmTeDelen(); const { id } = await post("vriend", { code: linkCode() }), n = gast.naam; gast = null; await haal(true); history.replaceState(null, "", "/#samen"); app.acties.met(id); app.meld(`Jij en ${n} zien nu elkaars kaart`); }),
    vraagvr: v => { vraag = v; app.teken(); }, vraagweg: () => { vraag = ""; app.teken(); },
    ontvriend: doe(async v => { await post("ontvriend", { id: v }); vraag = ""; await haal(true); app.teken(); }),
    wissel: v => { vraag = ""; wissel(v || null); },
    samenform: doe(async v => { if (v && !heeftNaam()) return; if (v) await klaarOmTeDelen(); foutTekst = ""; nieuwForm = !!v; app.teken(); $("#sk-naam")?.focus(); }),
    samenkopie: () => app.kopieer(samenLink()), samenlink: doe(async v => { await post("samenlink", { id: actief(), aan: !!v }); await haalSamen(); }), samenbij: doe(async v => { await post("samenlid", { id: actief(), vriend: v }); await haalSamen(); }),
    ledenverg: async v => { await wissel(null, true); app.naar("samen"); setTimeout(() => { app.ui().met = v.split(","); app.teken(); }, 60); },
    samenweg: doe(async () => { if (vraag !== "weg") { vraag = "weg"; return app.teken(); } vraag = ""; const id = actief(); await wissel(null); await post("samenweg", { id }); await haal(true); }),
    neemover: doe(async () => { const id = actief(), g = samen.g; await wissel(null); if (actief()) return; const n = {}; for (const [i, x] of Object.entries(app.neemOver(g))) if (x.s === "g" && app.rec(i).s !== "g") n[i] = app.voegSamen({ ...app.rec(i), t: "", e: false }, x); app.wijzig(n, `${mv(Object.keys(n).length, "gemeente", "gemeenten")} overgenomen op je eigen kaart`); }),
    meedoen: doe(async () => { if (!heeftNaam()) return; await klaarOmTeDelen(); const { id } = await post("samenmee", { code: samenCode() }); uitnodiging = null; await haal(true); await wissel(id); schoonPad(); }),
    nietmee: () => { uitnodiging = null; schoonPad(); app.naar("kaart"); app.teken(); },
    uitloggen: doe(async () => { await post("uitloggen"); location.href = "/"; }),
  });
  document.addEventListener("submit", async ev => {
    if (ev.target.id === "samenform") { ev.preventDefault(); try { const { id } = await post("samennieuw", { naam: $("#sk-naam").value, vrienden: [...document.querySelectorAll("[name=sk-wie]:checked")].map(x => x.value), overlap: !!$("#sk-overlap")?.checked }); nieuwForm = false; foutTekst = ""; await haal(true); await wissel(id); setTimeout(() => app.acties.blad("half"), 80); } catch (x) { app.meld(x.message); } return; }
    if (ev.target.id === "nodigform") { ev.preventDefault(); const voor = $("#nodig-wie").value.trim(); if (!voor || !heeftNaam()) return; try { await klaarOmTeDelen(); const { code } = await post("nodig", { voor }); nodigt = code; nodigOpen = false; foutTekst = ""; await haal(true); app.teken(); } catch (x) { app.meld(x.message); } return; }
    if (ev.target.id !== "account") return; ev.preventDefault(); const w = i => $("#ac-" + i)?.value || "", kn = ev.target.querySelector(".knop"), nu = form || "in", naam = w("naam"); kn.disabled = true;
    try {
      if (actief()) await wissel(null, true); await app.spoelLeeg();
      if (nu === "nieuw") { herstel = (await post("registreren", { naam, ww: w("ww"), code: w("code") })).herstelcode; await naInloggen(true); app.naar(gast || uitnodiging ? "samen" : "account"); }
      else if (nu === "herstel") { herstel = (await post("herstel", { naam, ww: w("ww"), herstelcode: w("herstel") })).herstelcode; await naInloggen(); app.naar("account"); }
      else if (nu === "ww") { herstel = (await post("wachtwoord", { oud: w("oud"), nieuw: w("ww") })).herstelcode; form = null; foutTekst = ""; app.teken(); app.meld("Je wachtwoord is gewijzigd"); }
      else if (nu === "weg") { await post("verwijderen", { ww: w("ww") }); location.href = "/"; }
      else { const { meegenomen } = await post("inloggen", { naam, ww: w("ww") }); await naInloggen(); app.naar(gast || uitnodiging ? "samen" : "kaart"); app.meld(meegenomen ? "Welkom terug. Je kaart uit deze browser is toegevoegd." : "Welkom terug"); }
      $("#inhoud").scrollTop = 0;
    } catch (x) { foutTekst = x.message || "Er ging iets mis."; app.teken(); if ($("#ac-naam")) $("#ac-naam").value = naam; $("#ac-ww")?.focus(); }
  });
  return {
    verbind, samen: samenScherm, account, gast: gastBlok, verlopen, uitgenodigd: () => !!uitnodiging, wie, kort, binnen: echt, strook, welkom, eind, kaartKop, onthoud, wissel, verstuurd: () => { if (!actief()) vergeet(); },
    titel: () => actief() ? samen?.naam || ik?.samen.find(x => x.id === actief())?.naam || "" : "",
    door: i => { const d = actief() && samen?.g[i]?.door; return d ? `${d === "jij" ? "Door jou" : "Door " + e(d)} op de kaart gezet. ` : ""; },
    syncTekst: () => !ik ? "" : actief() ? "Opgeslagen op de gedeelde kaart" : ik.gast ? "Bewaard in je sessie" : "Opgeslagen in je account",
    opslagTekst: () => echt() ? "Je kaart staat in je account op deze site. Je ziet dezelfde stand op elk apparaat waarop je inlogt." : "Je kaart staat in een sessie op deze server, en is alleen in deze browser te openen. Maak een account om hem ook elders te zien.",
    async stuur(g, profiel, kaart) {
      await zorgSessie(); const uit = {}; for (const i in g) uit[i] = { ...g[i], v: versies[i] || 0 };
      const j = await post("kaart", { g: uit, klant, ...(kaart ? { kaart } : {}), ...(profiel ? { profiel } : {}) }); verstuurd++; Object.assign(versies, j.v);
      if (!kaart) for (const i in g) eigen[i] = { ...g[i], v: j.v[i] }; if (Object.keys(j.samengevoegd || {}).length) setTimeout(() => haal().catch(() => {}), 100);
    },
  };
};
