# Toerist in eigen land

Houd bij in welke Nederlandse gemeenten en plaatsen je bent geweest, en leg je kaart naast die van een ander.

![De kaart met bezochte gemeenten in het oranje](docs/kaart.png)

## Wat het doet

- **Snelle start:** vier vragen zetten in korte tijd zo veel mogelijk op de kaart. Met één tik vink je alles binnen 10, 20, 30 of 45 km van je woonplaatsen aan.
- **Kaart:** tik een gemeente aan en kies Nog niet, Wil ik heen of Geweest. Daarna vink je de plaatsen aan. Snel aantikken maakt op een telefoon het hele scherm vrij voor de kaart.
- **Jaren:** laat zien waar je in 2025 was, of in de afgelopen 12 maanden. Weet je het jaar niet, dan telt de dag waarop je het toevoegde.
- **Logboek:** bezoeken met een notitie. Alleen een jaartal mag ook.
- **Ontdek:** ruim 1500 highlights, van musea en natuur tot streekgerechten, verdeeld over alle 342 gemeenten. Zoek dicht bij huis, per regio (Twente, de Peel) of per provincie, bewaar wat je nog wilt zien en vink af wat je zag. Elke gemeente heeft een link naar Wikipedia, en waar het kan een lied dat bij de plek, de regio of de provincie hoort.
- **Toevoegen:** zoek een plaats of tik op Ik ben er nu, kies wanneer het was en vink aan wat je zag.
- **Samen:** nodig mensen op naam uit, zie wie je kaart kan zien, vergelijk met een of meer van hen en zie waar niemand van jullie nog was, tot 25, 50 of 100 km van huis.
- **Gedeelde kaarten:** houd samen één kaart bij. Wat iemand toevoegt, staat meteen bij de anderen.
- **Ideeën:** verlanglijst, tips in de buurt, lijstjes zoals de Elf Friese steden, en provincievlaggen om te verzamelen.
- **Import:** je tijdlijn uit Google Maps, foto's met een locatie en eerdere back-ups. Alles wordt in de browser gelezen.

Een account is niet nodig. Zonder account staat je kaart in een sessie op de server, inclusief delen en gedeelde kaarten. Met een account open je hem op elk apparaat. Wie als gast begint, houdt alles bij het maken van een account.

## Op je server zetten

Nodig: een (sub)domein dat naar je server wijst, en Docker of Node 22.13 of nieuwer. De database is SQLite, dus daar hoef je niets voor te installeren.

```bash
git clone https://github.com/joszuijderwijk/toeristineigenland.git
cd toeristineigenland
cp .env.example .env      # vul SITE en BEHEERDER in
```

**Met Docker, HTTPS wordt voor je geregeld** (poort 80 en 443 moeten vrij zijn):

```bash
docker compose --profile https up -d --build
```

**Met Docker achter je eigen proxy:** start met `docker compose up -d --build` en verwijs naar `127.0.0.1:8080`. Voor nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    client_max_body_size 10m;
}
```

**Zonder Docker:** zet de map in `/opt/toerist`, maak een gebruiker `toerist`, kopieer `toerist.service` naar `/etc/systemd/system/` en start met `systemctl enable --now toerist`.

**Even proberen op je eigen computer:** `node server.js`, en open http://localhost:8080.

**Bijwerken:** `git pull` en daarna hetzelfde `docker compose`-commando als bij het starten. De database past zich zelf aan.

## Instellingen

| Naam | Betekenis |
| --- | --- |
| `SITE` | Het volledige adres, zoals `https://toerist.voorbeeld.nl`. Klopt dit niet, dan weigert de server inloggen en opslaan |
| `BEHEERDER` | Naam en e-mailadres op de privacypagina |
| `REGISTREREN` | `open`, `dicht`, of een zelfgekozen uitnodigingscode |
| `GASTEN` | `1` of `0`: mag iemand zonder account zijn kaart op de server bewaren. Standaard aan als registreren open is |
| `UMAMI_URL`, `UMAMI_ID` | Bezoeken tellen met je eigen Umami: het adres van `script.js` en de website-id. Leeg is geen statistieken |
| `PROXY` | `1` als er een proxy voor staat. In Docker staat dit al goed |
| `POORT`, `ADRES`, `DATA` | Poort, luisteradres en de map met de database |

Umami krijgt alleen door welk onderdeel iemand opent, zoals `/kaart` of `/samen`. Codes van uitnodigingen en namen van gemeenten gaan niet mee. De privacypagina past zich aan.

## Een highlight toevoegen

Alles staat in `publiek/ontdek.json`. Per gemeente staat er een rij van soort, naam, plaats, omschrijving en, als die afwijkt van de naam, de titel van het Wikipedia-artikel:

```json
["m","Teylers Museum","","Oudste museum van het land, sinds 1784"]
```

De soort is `m` (museum), `c` (cultuur en historie), `n` (natuur), `e` (eten en drinken), `b` (uitje) of `z` (muziek). De plaats moet in `plaatsen.json` staan of leeg zijn. `npm test` controleert dat. Een lied gaat over de plek zelf en staat er als `Artiest, Titel`. Liedjes van een regio staan bij `r` (met een `1` erachter als het lied over een deel van de regio gaat), die van een provincie bij `p`. Heeft een gemeente geen eigen lied, dan toont de app dat van de regio of de provincie. Zet daar dus alleen een lied neer dat voor het hele gebied klopt.

Een naam wijzigen maakt eerdere vinkjes bij dat highlight los, dus doe dat alleen als het moet.

Live bijwerken gebruikt een open verbinding (server-sent events). Caddy en nginx kunnen dat zonder extra instellingen.

De app moet op de hoofdmap van een (sub)domein staan, dus niet op `voorbeeld.nl/toerist`.

## Beheer

```bash
docker compose exec app node server.js gebruikers
docker compose exec app node server.js nieuw-wachtwoord <naam>
docker compose exec app node server.js verwijder <naam>
docker compose exec app node server.js backup /data/backup.db
docker compose cp app:/data/backup.db ./backup.db
```

Zet die laatste twee in een cronjob en bewaar de kopie op een andere machine. Terugzetten: stop de app, vervang `toerist.db` in de datamap door de kopie, verwijder `toerist.db-wal` en `toerist.db-shm`, en start weer.

## Accounts en privacy

- Een account is een gebruikersnaam en een wachtwoord. Er is geen e-mail: wie zijn wachtwoord vergeet gebruikt de herstelcode, of vraagt de beheerder.
- Een uitnodiging is voor één persoon en werkt één keer. Een openbare link werkt voor iedereen, tot je hem uitzet.
- Wie je uitnodigt of wie je openbare link heeft, ziet naam, gemeenten, verlanglijst en het aantal plaatsen. Welke plaatsen, woonplaats, datums en notities verlaten het account nooit.
- Op een gedeelde kaart kan elk lid alles zien en aanpassen. Je eigen kaart blijft daar buiten.
- Een gast die 180 dagen niet terugkomt, wordt met zijn kaart gewist.
- Als beheerder verwerk je persoonsgegevens. Lees `publiek/privacy.html` na en pas de tekst aan op jouw situatie.

## Ontwikkelen

Er is geen bouwstap en er zijn geen pakketten. `npm test` start een tijdelijke server en loopt accounts, opslag, delen en beveiliging na.

| Bestand | Inhoud |
| --- | --- |
| `server.js` | Server, database en beheeropdrachten |
| `publiek/app.js` | Kaart en schermen |
| `publiek/koppeling.js` | Inloggen en delen |
| `publiek/*.json` | Gemeentegrenzen, plaatsen en vlaggen |

`publiek/buurtschappen.json` is optioneel en zit niet in deze repo, zie [BRONNEN.md](BRONNEN.md).

## Licentie

De code valt onder de [MIT-licentie](LICENSE). Voor de data gelden eigen voorwaarden, zie [BRONNEN.md](BRONNEN.md).
