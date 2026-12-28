# Paklijst

Een paklijst-app voor vakanties, gemaakt voor de zomervakantie met de vouwwagen. Het is een web-app (PWA):
je opent hem in Safari, zet hem op je beginscherm en daarna werkt hij als een gewone app, ook zonder internet.

## Functies

- **Standaardlijsten** (tab *Lijsten*): zoveel als je wilt, elk met eigen spullen en eigen checklists. De app begint met
  *Zomer met de vouwwagen* (zo'n 140 dingen in categorieën: vouwwagen, keuken, slapen, kleding, toilettas, EHBO,
  papieren, strand …). Alles aan te passen; een nieuwe lijst begint leeg, als kopie van een andere lijst of met de
  standaard vouwwagenlijst. Bij een reis kies je één of meer lijsten; wat op meerdere staat, komt er één keer op.
  - 👤 **per persoon**: komt voor iedere reiziger apart op de lijst (kleding, slaapzak, tandenborstel …)
  - ⛺ / 🚗 **blijft in de vouwwagen of de auto**: ligt er normaal al in, alleen nakijken; op de reis te verbergen
  - ☀️ / 🍂 **weer**: alleen mee bij warm of fris weer
- **Reizen**: een nieuwe reis zet de paklijst klaar uit de gekozen standaardlijsten (of als kopie van een eerdere reis),
  met datum, aftellen, weer en wie er meegaan.
- **Nog kopen of doen**: zelf dingen bijzetten (met de plus onder elk moment), wijzigen en verwijderen; wat je zelf bij *Nog kopen* zet, gaat vanzelf naar het lijstje Vakantie in Ricetta (deelsleutel invullen bij Instellingen, op elke telefoon dezelfde) en wat je verwijdert gaat daar ook weg; de vaste dingen van de standaardlijst stuur je met één knop. Afvinken gaat over en weer.
- **Reis opslaan als standaardlijst** (⋯-menu): maak van wat op een reis staat een nieuwe standaardlijst, of overschrijf een bestaande.
- **Volgorde slepen**: houd een item vast en sleep het naar een andere plek, ook naar een ander blok (op de reis en in de standaardlijsten).
- **Vegen**: veeg een regel naar links om hem te verwijderen, of iets van de paklijst naar rechts om een kopie bij *Nog kopen* te zetten (op de reis en in de standaardlijsten). Met *Herstel* draai je het terug. Wat bij *Nog kopen* staat, krijgt een mandje met een vinkje achter de naam, ook als je de tekst daar aanpast.
- **Aantal** bij elk item (met − en +), in de standaardlijst en op de reis; wordt als bijv. "4× Stoelen" getoond.
- **Wie pakt in**: per item in een standaardlijst aangeven wie het standaard inpakt (los per item of snel achter elkaar met de knoppen bovenaan); bij een nieuwe reis staat het dan bij die persoon.
- **Van wie** los van **wie pakt in**: in een standaardlijst vink je bij een item één of meer reizigers aan; op de reis krijgt ieder aangevinkte reiziger die meegaat een eigen regel. een item kan van Ella zijn en door Anne ingepakt worden. Bij een reiziger stel je in wie diens spullen inpakt (bijv. bij kinderen). Spullen van iemand die niet meegaat, komen niet op de reis. Op de reis filter je op wie inpakt of van wie het is, in één smalle filterbalk die bij omlaag scrollen wegschuift en bij omhoog scrollen terugkomt.
- **Klaar is dicht**: is in een blok alles afgevinkt, dan klapt het na 5 seconden in en blijft het dicht tot je het zelf openklapt.
- **Afvinken** per reis, met voortgang per categorie en per persoon, filter op persoon, ingepakte dingen verbergen,
  en zie wie iets heeft afgevinkt. Zelf iets toevoegen kan ook meteen op de basislijst.
- **Checklists** per moment (per standaardlijst): voorbereiden, inladen, vertrekcheck, opbouwen, afbreken en thuiskomst.
  Elke reis krijgt een eigen kopie; *Opnieuw beginnen* voor opbouwen en afbreken bij een volgende camping.
- **Samen afvinken**: alle telefoons van het gezin zien dezelfde lijst (eigen server met een eigen database, zie hieronder).
- Lijst of *wat nog mist* delen als tekst, back-up maken en terugzetten.

Alles staat op het toestel (IndexedDB), dus de app werkt ook op de camping zonder bereik.

## Samen afvinken instellen (eigen MySQL-database)

Zie [`server/LEESMIJ.md`](server/LEESMIJ.md). Kort: maak een **eigen, lege MySQL-database** voor de paklijst (niet die
van Ricetta; de server weigert een database waar al andere tabellen in staan), upload `server/api.php` met een ingevulde
`config.php` naar je website, zet het adres in `config.js` en log op elke telefoon in met het gezinswachtwoord (Instellingen).

## Online zetten (GitHub Pages op paklijst.coenlips.nl)

De app staat op **https://paklijst.coenlips.nl**.

1. Ga op GitHub naar **Settings → Pages** en kies bij *Source*: **GitHub Actions**.
2. Vul bij *Custom domain* `paklijst.coenlips.nl` in en bewaar.
3. Maak bij je domein een DNS-record: `paklijst` **CNAME** `coenlips.github.io`.
4. Zet, zodra GitHub het certificaat heeft gemaakt, **Enforce HTTPS** aan.
5. Elke push naar `main` publiceert de app opnieuw (`.github/workflows/pages.yml`).

Het bestand `CNAME` bevat het adres, zodat het niet kwijtraakt.

## Op je iPhone installeren

Open https://paklijst.coenlips.nl in **Safari**, tik op de deelknop en kies **Zet op beginscherm**.

## Lokaal draaien

```sh
python3 -m http.server 8000
```

Open daarna http://localhost:8000.

## Bestanden

| Bestand | Inhoud |
| --- | --- |
| `index.html` | Basispagina |
| `app.js` | Schermen, reizen, afvinken |
| `defaults.js` | Inhoud van de standaard vouwwagenlijst en -checklists |
| `db.js` | Opslag in IndexedDB |
| `sync.js`, `config.js` | Samen afvinken (app-kant) |
| `server/` | Synchronisatieserver in PHP voor je eigen website (MySQL) |
| `styles.css` | Opmaak (licht en donker) |
| `sw.js` | Service worker voor offline gebruik |
| `manifest.webmanifest`, `icons/` | App-naam en iconen |

## Automatische tests

In `tests/` staan tests die de app openen in een nagebootste iPhone (Playwright): standaardlijsten maken en combineren,
reizen maken, afvinken, filteren, toevoegen, checklists, overstap vanaf versie 1.0, kopie van een reis, en samen afvinken met twee telefoons. GitHub draait ze bij elke wijziging.

Zelf draaien: `cd tests && npm install && npx playwright install chromium && npm test`

## Veiligheid

Zie [VEILIGHEID.md](VEILIGHEID.md): wat er geregeld is, wat bij de laatste controle is verbeterd en wat je elke maand nakijkt.

## Copyright

© 2026 Coen Lips. Alle rechten voorbehouden. Zie [LICENSE](LICENSE).
