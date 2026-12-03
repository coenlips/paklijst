<?php
// Kopieer dit bestand naar config.php (in dezelfde map als api.php) en vul het in.
// Zet config.php NOOIT op GitHub: er staan wachtwoorden in.

// Gegevens van de EIGEN MySQL-database van de paklijst (te vinden in het beheerpaneel van je hoster).
// Gebruik een nieuwe, lege database, niet die van Ricetta: api.php weigert een database met andere tabellen.
const DB_HOST = 'localhost';
const DB_NAME = 'naam_van_je_database';
const DB_USER = 'gebruikersnaam';
const DB_PASS = 'database-wachtwoord';

// Het gezinswachtwoord: hiermee log je op elke telefoon één keer in. Kies iets lang en uniek.
const APP_PASSWORD = 'kies-hier-een-wachtwoord';

// Vanaf welke websites de app de API mag gebruiken (het adres waar de app staat, zonder / aan het eind)
const ALLOWED_ORIGINS = ['https://paklijst.coenlips.nl'];
