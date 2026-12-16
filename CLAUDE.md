# Paklijst

Paklijst-app (PWA) voor vakanties met de vouwwagen, voor het gezin op de iPhone. Standaardlijsten, reizen, afvinken per persoon, checklists per moment, en samen afvinken op alle telefoons via de eigen server. Werkt offline (IndexedDB), ook op de camping. Kan "nog kopen" doorsturen naar de boodschappenlijst in Ricetta. Interface in het Nederlands.

- App: https://paklijst.coenlips.nl (GitHub Pages, workflow `.github/workflows/pages.yml`)
- Server: https://coenlips.nl/api_paklijst/api.php (PHP + eigen MySQL-database, map `server/`)

## Belangrijkste bestanden
- `index.html` – basispagina, met Content-Security-Policy
- `app.js` – schermen, reizen, afvinken; bevat `APP_VERSION`
- `defaults.js` – inhoud van de standaard vouwwagenlijst en -checklists
- `db.js` – opslag op het toestel (IndexedDB)
- `sync.js`, `config.js` – samen afvinken (app-kant), adres van de server en de koppeling met Ricetta
- `styles.css` – opmaak, licht en donker
- `sw.js` – service worker voor offline gebruik, met de lijst `FILES`
- `manifest.webmanifest`, `icons/`, `CNAME` – app-icoon en webadres
- `server/api.php` – synchronisatieserver; `server/config.example.php` – voorbeeld voor `config.php` (niet in git)
- `server/LEESMIJ.md` – uitleg over de server
- `tests/` – Playwright-tests in een nagebootste iPhone, ook samen afvinken met twee telefoons
- `VEILIGHEID.md` – wat geregeld is en de maandelijkse controle

## Starten en testen
- Starten: `python3 -m http.server 8000` in de hoofdmap, open http://localhost:8000
- Testen: `cd tests && npm ci && npx playwright test --trace off`
- GitHub draait de tests bij elke push en pull request (Actions → Tests).
- Schermafbeeldingen van tests horen buiten de repo.

## Versienummer bij een wijziging aan de app
- Verhoog `VERSION` in `sw.js` én `APP_VERSION` in `app.js`, altijd samen.
- Tiende omhoog voor een nieuwe functie, honderdste voor een kleine aanpassing of fix
  (zet de nieuwe versie ook achter de commit, bijv. `(v1.20.1)`).
- Nieuw bestand voor de app: ook in `FILES` in `sw.js` en in de `cp`-regels van `.github/workflows/pages.yml`.

## Online zetten
- Vanzelf: elke push naar `main` zet de app binnen een paar minuten op paklijst.coenlips.nl.
- Alleen de app komt online; `server/`, `tests/`, README, VEILIGHEID.md, `.claude/` en CLAUDE.md niet.
- Zelf doen door Coen: na een wijziging in `server/` alle bestanden uit `server/` uploaden naar de servermap
  (`config.php` op de server laten staan; die staat bewust niet in git).

## Vaste wensen
- Niet inzoomen door dubbeltikken: `touch-action: manipulation`.
- Alles moet offline werken; gegevens staan eerst op het toestel.
- Gegevens van oudere versies moeten blijven werken (er is een test voor de overstap vanaf versie 1.0).
- De app laadt niets van een CDN of een andere site.
- Databasevragen altijd met `prepare()`; teksten en pictogrammen van gebruikers altijd escapen.
- De Paklijst gebruikt een eigen, lege database, niet die van Ricetta.

## Werkwijze
- Werk op een eigen branch en open een pull request. Nooit rechtstreeks naar main: main gaat vanzelf live.
- Grote of riskante wijziging: eerst de subagent ontwerper, daarna akkoord van Coen op het plan.
- Elke wijziging: subagent tester (in energie-log: energietester), daarna subagent controleur. Los alles op wat MOET en laat het opnieuw controleren. Na twee rondes nog niet goed: stop en leg het uit.
- Alleen tekst of een kleur aangepast: testen is genoeg, de controleur mag je overslaan. Dit geldt niet voor energie-log.
- Samenvoegen met main alleen als Coen in dit gesprek zegt dat het live mag, en alleen als de tests op GitHub groen zijn (als de repo die heeft).
- Coen programmeert niet. Schrijf aan hem in eenvoudig Nederlands: wat er verandert, wat hij kan proberen en wat hij nog zelf moet doen.

## Vragen en sparren
- Stelt Coen een vraag of wil hij sparren over een idee: geef antwoord en verander niets. Geen branch, geen pull request.
- Leg het uit in gewone taal, zonder code. Lees eerst de code als het antwoord daarvan afhangt. Weet je iets niet zeker, zeg dat.
- Bij een idee: geef je eerlijke mening, ook als je het geen goed idee vindt. Zeg hoeveel werk het is en wat er mis kan gaan. Noem hooguit drie mogelijkheden, met je advies.
- Ga pas bouwen als Coen zegt dat het moet gebeuren. Dan geldt de Werkwijze hierboven.
