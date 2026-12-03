# Paklijst

Een paklijst-app voor vakanties, gemaakt voor de zomervakantie met de vouwwagen. Het is een web-app (PWA):
je opent hem in Safari, zet hem op je beginscherm en daarna werkt hij als een gewone app, ook zonder internet.

## Functies

- **Basislijst** met zo'n 140 dingen voor kamperen met de vouwwagen, in categorieën (vouwwagen, keuken, slapen,
  kleding, toilettas, EHBO, papieren, strand …). Alles aan te passen, toe te voegen en te verwijderen.
  - 👤 **per persoon**: komt voor iedere reiziger apart op de lijst (kleding, slaapzak, tandenborstel …)
  - ⛺ **blijft in de vouwwagen**: ligt er normaal al in, alleen nakijken; op de reis te verbergen
  - ☀️ / 🍂 **weer**: alleen mee bij warm of fris weer
- **Reizen**: een nieuwe reis zet de paklijst klaar uit de basislijst (of als kopie van een eerdere reis),
  met datum, aftellen, weer en wie er meegaan.
- **Afvinken** per reis, met voortgang per categorie en per persoon, filter op persoon, ingepakte dingen verbergen,
  en zie wie iets heeft afgevinkt. Zelf iets toevoegen kan ook meteen op de basislijst.
- **Vouwwagen-checklists** per moment: voorbereiden, inladen, vertrekcheck, opbouwen, afbreken en thuiskomst.
  Elke reis krijgt een eigen kopie; *Opnieuw beginnen* voor opbouwen en afbreken bij een volgende camping.
- **Samen afvinken**: alle telefoons van het gezin zien dezelfde lijst (eigen server, zie hieronder).
- Lijst of *wat nog mist* delen als tekst, back-up maken en terugzetten.

Alles staat op het toestel (IndexedDB), dus de app werkt ook op de camping zonder bereik.

## Samen afvinken instellen (eigen MySQL-database)

Zie [`server/LEESMIJ.md`](server/LEESMIJ.md). Kort: upload `server/api.php` met een ingevulde `config.php` naar je
website, zet het adres in `config.js` en log op elke telefoon in met het gezinswachtwoord (Instellingen).

## Online zetten (GitHub Pages)

1. Ga op GitHub naar **Settings → Pages** en kies bij *Source*: **GitHub Actions**.
2. Push naar `main`; de workflow in `.github/workflows/pages.yml` publiceert de app.

## Op je iPhone installeren

Open de link in **Safari**, tik op de deelknop en kies **Zet op beginscherm**.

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
| `defaults.js` | Standaard basislijst en vouwwagen-checklists |
| `db.js` | Opslag in IndexedDB |
| `sync.js`, `config.js` | Samen afvinken (app-kant) |
| `server/` | Synchronisatieserver in PHP voor je eigen website (MySQL) |
| `styles.css` | Opmaak (licht en donker) |
| `sw.js` | Service worker voor offline gebruik |
| `manifest.webmanifest`, `icons/` | App-naam en iconen |

## Automatische tests

In `tests/` staan tests die de app openen in een nagebootste iPhone (Playwright): reizen maken, afvinken, filteren,
toevoegen, checklists, kopie van een reis, en samen afvinken met twee telefoons. GitHub draait ze bij elke wijziging.

Zelf draaien: `cd tests && npm install && npx playwright install chromium && npm test`

## Copyright

© 2026 Coen Lips. Alle rechten voorbehouden. Zie [LICENSE](LICENSE).
