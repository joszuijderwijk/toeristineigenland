/* Telt met Umami welk onderdeel wordt geopend. Wordt alleen geladen als UMAMI_URL en UMAMI_ID op de server zijn ingevuld.
   Automatisch meten staat uit: in het adres staan codes van uitnodigingen en namen van gemeenten, en die horen niet in de statistieken. */
"use strict";
(() => {
  const DEEL = { kaart: "Kaart", ontdek: "Ontdek", toevoegen: "Toevoegen", samen: "Samen", ik: "Ik", logboek: "Logboek", importeren: "Importeren", instellingen: "Gegevens", account: "Account", gemeente: "Gemeente", uitnodiging: "Uitnodiging", groepsuitnodiging: "Uitnodiging voor een groep" };
  let vorige = "";
  const tel = deel => {
    if (deel === vorige || !window.umami) return;
    const van = vorige ? "/" + vorige : document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer : ""; vorige = deel;
    window.umami.track(p => ({ website: p.website, hostname: p.hostname, language: p.language, screen: p.screen, title: DEEL[deel], url: "/" + deel, referrer: van }));
  };
  const uitHash = () => { const h = location.hash.slice(1).split("-")[0]; return Object.hasOwn(DEEL, h) ? h : "kaart"; };
  tel(location.pathname.startsWith("/met/") ? "uitnodiging" : location.pathname.startsWith("/samen/") ? "groepsuitnodiging" : uitHash());
  addEventListener("hashchange", () => tel(uitHash()));
})();
