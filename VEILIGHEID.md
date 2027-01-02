# Veiligheid en onderhoud van de Paklijst

Laatste controle: 2 januari 2027 (app 1.26.0)

## Gebruikte onderdelen van anderen

| Onderdeel | Versie in de Paklijst | Nieuwste (jan 2027) | Waar | Licentie | Waarvoor |
|---|---|---|---|---|---|
| @playwright/test | 1.66.1 | 1.66.1 | `tests/` | Apache-2.0 | Alleen voor de automatische tests, niet in de app |

`npm audit` op deze versie: geen bekende kwetsbaarheden (2 januari 2027).

De app zelf gebruikt geen onderdelen van anderen. Hij laadt niets van een CDN of een andere site, ook geen lettertypes: de app gebruikt de lettertypes van het toestel.

De server (`server/api.php`) is gewone PHP zonder onderdelen van anderen. Wel belangrijk:

- **PHP-versie bij Webreus:** 8.6 (gecontroleerd op 11 december 2026; sinds 12 december 2026 op alle servers). Kijk elke maand of die nog beveiligingsupdates krijgt.
- **MySQL/MariaDB** wordt door Webreus bijgehouden.

## Wat er al goed geregeld is

- Inloggen met één gezinswachtwoord, vergeleken met `hash_equals`.
- Pogingen beperkt: na 10 verkeerde wachtwoorden per IP is inloggen een kwartier dicht.
- Inlogtokens zijn 64 willekeurige tekens. De server bewaart alleen een sha256-hash ervan.
- Alle databasevragen met gebruikersinvoer gaan via `prepare()` (geen SQL-injectie).
- De Paklijst heeft een eigen database. `api.php` weigert een database waarin tabellen van iets anders staan.
- CORS alleen voor de eigen app (`ALLOWED_ORIGINS` in `config.php`).
- `config.php` (met het databasewachtwoord en het gezinswachtwoord) staat niet in git.
- Teksten van gebruikers (namen van spullen, reizen, reizigers, lijsten, notities) worden ge-escaped voordat ze in de pagina komen.
- De deelsleutel van Ricetta staat alleen op het toestel, niet op de server van de Paklijst.
- De service worker bewaart alleen bestanden van de eigen site en alleen gewone GET-verzoeken.
- `noindex`: zoekmachines nemen de app niet op.

## Nagekeken op 2 januari 2027 (1.26.0)

Niets hoefde verbeterd te worden. Nagekeken zijn de wijzigingen van 1.21.0 tot en met 1.26.0 (vegen naar Nog kopen, het mandje, de plus onder elk hoofdstukje, afvinken heen en terug met Ricetta). Namen en notities worden overal ge-escaped, nummers van spullen worden bij samen afvinken en bij een back-up eerst gecontroleerd, en de koppeling met Ricetta gebruikt nog steeds alleen `inbox_add` en `shopping_status`. De server is niet veranderd. Er staan geen geheimen in de geschiedenis.

## Verbeterd op 26 december 2026

1. **Testhulpmiddel bijgewerkt:** @playwright/test van 1.63.0 naar 1.66.1. Dat zit alleen in de automatische tests, niet in de app. Alle tests slagen, ook samen afvinken met twee telefoons.
2. Nagekeken: de app en de server zijn sinds 11 december niet veranderd, er staan geen geheimen in de geschiedenis, en de koppeling met Ricetta staat alleen open voor het postvak (`inbox_add` en `shopping_status`).

## Verbeterd op 11 december 2026 (1.20.1)

1. **Pictogram van een categorie werd niet ge-escaped.** Iemand met het gezinswachtwoord had via een eigen categorie html of een script op alle telefoons kunnen zetten. Dat pictogram wordt nu als gewone tekst getoond. Een test controleert dit.
2. **Content-Security-Policy** in `index.html`. De browser voert alleen scripts van de eigen site uit, en de app mag alleen praten met de eigen site, de sync-server (`coenlips.nl`) en Ricetta (`api.ricetta-app.nl`). Komt er ooit toch iets kwaads in een naam terecht, dan wordt het niet uitgevoerd. Er zijn geen inline scripts, dus er hoeven geen vingerafdrukken in. **Verhuist de sync-server of Ricetta, pas dan ook `connect-src` in `index.html` aan.** Een test controleert dat de adressen uit `config.js` erin staan.
3. **Alleen de app online.** Voorheen zette de publicatie de hele repo op paklijst.coenlips.nl, ook `server/api.php`, `tests/` en de README. Nu alleen de bestanden die de app nodig heeft (zie `.github/workflows/pages.yml`).
4. **Gegevens van de server worden gecontroleerd.** Een id mag alleen letters, cijfers en `- _ . :` bevatten (een id komt in de html terecht), en een record moet een gewoon object zijn. Dat geldt in de app (sync en back-up terugzetten) en op de server. Een kleur van een reiziger moet een echte `#kleurcode` zijn.
5. **Extra headers op de API:** `nosniff`, `no-referrer` en `X-Frame-Options: DENY`. De API vertelt ook niet meer welke PHP-versie er draait (`X-Powered-By` weg).
6. **Foutmeldingen:** details van een serverfout (bijvoorbeeld van de database) gaan naar het foutenlog van de hosting, niet meer naar de app. PHP-meldingen komen nooit in het antwoord.

## Kleine punten om te onthouden

- Een toestel blijft ingelogd tot je uitlogt. Dat is handig, want de Paklijst gebruik je soms maar een paar keer per jaar. Telefoon kwijt? Verander het gezinswachtwoord in `config.php` en leeg de tabel `paklijst_tokens`. Dan moet iedereen opnieuw inloggen.
- Iedereen met het gezinswachtwoord kan alles zien en wijzigen. Kies een lang wachtwoord (minstens 12 tekens) dat je nergens anders gebruikt.
- De maximum van 10 pogingen geldt per IP. Iemand met veel IP-adressen kan dus vaker raden. Een lang wachtwoord maakt dat zinloos.

## Maandelijkse controle

1. Vergelijk de versie in de tabel hierboven met `npm view @playwright/test version`.
2. Zoek naar beveiligingsmeldingen (`cd tests && npm audit`).
3. Kijk of er nog steeds geen onderdelen van anderen in de app zijn gekomen (scripts, lettertypes of iets van een andere site). Komt er iets bij: zet het op de eigen site, zet het in de tabel en pas de CSP in `index.html` aan als dat nodig is.
4. Controleer de PHP-versie bij Webreus.
5. Draai de tests (`cd tests && npx playwright test --trace off`) en kijk of de publicatie op GitHub (Actions) gelukt is.
6. Werk de datum en de tabel hierboven bij.
