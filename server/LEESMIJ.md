# Synchronisatieserver voor de paklijst

Hiermee zien alle telefoons van het gezin dezelfde paklijst en wat al is afgevinkt.
Het werkt op dezelfde manier als de online back-up van Ricetta (PHP + MySQL), maar helemaal los daarvan, met een eigen database.

1. Maak in het beheerpaneel van je hoster een **nieuwe, eigen MySQL-database** met een eigen gebruiker voor de paklijst
   (bijvoorbeeld `paklijst`). Gebruik niet de database van Ricetta: `api.php` weigert een database waarin al tabellen
   van iets anders staan, zodat de twee apps nooit door elkaar lopen.
2. Kopieer `config.example.php` naar `config.php` en vul de databasegegevens, een **gezinswachtwoord**
   en het adres van de app in (`https://paklijst.coenlips.nl`). Zet `config.php` nooit op GitHub.
3. Upload `api.php`, `config.php` en `index.html` naar een map op je website (die met PHP en MySQL), bijvoorbeeld
   `https://coenlips.nl/paklijst-api/`. Niet op `paklijst.coenlips.nl`: dat adres wijst naar GitHub Pages, en daar draait geen PHP.
4. Test: open `https://coenlips.nl/paklijst-api/api.php?action=ping` → je moet `{"ok":true,"app":"paklijst"}` zien.
5. Zet het adres van `api.php` in `config.js` van de app.
6. Log in de app op elke telefoon in met het gezinswachtwoord (Instellingen → Samen afvinken).

De tabellen (`paklijst_records`, `paklijst_tokens`, `paklijst_fails`) worden bij de eerste aanroep vanzelf aangemaakt.
Na 10 verkeerde wachtwoorden vanaf hetzelfde internetadres wordt inloggen een kwartier geblokkeerd.

Geen `.htaccess` gebruiken: veel hostingpakketten staan de instelling `Options` daarin niet toe.
