# Synchronisatieserver voor de paklijst

Hiermee zien alle telefoons van het gezin dezelfde paklijst en wat al is afgevinkt.
Het werkt op dezelfde manier als de online back-up van Ricetta (PHP + MySQL), maar los daarvan.

1. Maak in het beheerpaneel van je hoster een MySQL-database met een gebruiker
   (of gebruik de database van Ricetta: de tabellen heten hier `paklijst_…`, dus ze zitten elkaar niet in de weg).
2. Kopieer `config.example.php` naar `config.php` en vul de databasegegevens, een **gezinswachtwoord**
   en het adres van de app in. Zet `config.php` nooit op GitHub.
3. Upload `api.php`, `config.php` en `index.html` naar een map op je website, bijvoorbeeld `paklijst-api/`.
4. Test: open `https://jouwdomein.nl/paklijst-api/api.php?action=ping` → je moet `{"ok":true,"app":"paklijst"}` zien.
5. Zet het adres van `api.php` in `config.js` van de app.
6. Log in de app op elke telefoon in met het gezinswachtwoord (Instellingen → Samen afvinken).

De tabellen (`paklijst_records`, `paklijst_tokens`, `paklijst_fails`) worden bij de eerste aanroep vanzelf aangemaakt.
Na 10 verkeerde wachtwoorden vanaf hetzelfde internetadres wordt inloggen een kwartier geblokkeerd.

Geen `.htaccess` gebruiken: veel hostingpakketten staan de instelling `Options` daarin niet toe.
