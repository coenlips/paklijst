<?php
// Synchronisatieserver voor de Paklijst-app: alle telefoons van het gezin delen één lijst.
// Zet dit bestand samen met config.php in een map op je website,
// bijvoorbeeld https://jouwdomein.nl/api_paklijst/api.php
// De tabellen worden bij de eerste aanroep vanzelf aangemaakt.

declare(strict_types=1);

// Foutdetails (bijvoorbeeld van de database) alleen in het foutenlog van de hosting, nooit in het antwoord.
ini_set('display_errors', '0');
ini_set('log_errors', '1');
set_exception_handler(function (Throwable $e): void {
    error_log('paklijst api: ' . $e->getMessage() . ' in ' . basename($e->getFile()) . ':' . $e->getLine());
    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode(['error' => 'Serverfout. Probeer het later opnieuw.']);
});

$config = __DIR__ . '/config.php';
if (!is_file($config)) fail(500, 'config.php ontbreekt op de server.');
try {
    require $config;
} catch (Throwable $e) {
    fail(500, 'Fout in config.php op regel ' . $e->getLine() . '. Controleer de aanhalingstekens (gebruik \', geen ’).');
}
foreach (['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASS', 'APP_PASSWORD', 'ALLOWED_ORIGINS'] as $c) {
    if (!defined($c)) fail(500, "In config.php ontbreekt $c.");
}

/* ---------- CORS: alleen de app mag deze API aanroepen ---------- */

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (in_array($origin, ALLOWED_ORIGINS, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
    header('Access-Control-Allow-Headers: Content-Type, X-Token');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Max-Age: 86400');
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
header_remove('X-Powered-By');   // niet vertellen welke PHP-versie er draait

/* ---------- Hulpfuncties ---------- */

function fail(int $status, string $message): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function out($data): void {
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function now_ms(): int { return (int) floor(microtime(true) * 1000); }

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    try {
        $pdo = new PDO(
            'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
            DB_USER, DB_PASS,
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
        );
    } catch (PDOException $e) {
        error_log('paklijst api: database: ' . $e->getMessage());
        fail(500, 'Kan geen verbinding maken met de database. Controleer config.php.');
    }
    // De paklijst heeft een eigen database: niet die van Ricetta of een andere app.
    $other = $pdo->query("SHOW TABLES WHERE `Tables_in_" . str_replace('`', '', DB_NAME) . "` NOT LIKE 'paklijst\\_%'")->fetchAll();
    if ($other) fail(500, 'Deze database bevat al tabellen van iets anders (bijv. Ricetta). Maak voor de paklijst een eigen, lege database aan en zet die in config.php.');
    // Elk record (spullen, reizen, afgevinkte dingen) is één rij. seq loopt op bij elke wijziging,
    // zodat een telefoon alleen hoeft op te halen wat er sinds de vorige keer veranderd is.
    $pdo->exec("CREATE TABLE IF NOT EXISTS paklijst_records (
        seq BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        id VARCHAR(64) NOT NULL,
        data MEDIUMTEXT NULL,
        deleted TINYINT(1) NOT NULL DEFAULT 0,
        updated_at BIGINT NOT NULL,
        UNIQUE KEY (id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS paklijst_tokens (
        token_hash CHAR(64) NOT NULL PRIMARY KEY,
        device VARCHAR(80) NOT NULL DEFAULT '',
        created_at BIGINT NOT NULL,
        last_used BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS paklijst_fails (
        ip VARCHAR(64) NOT NULL,
        at BIGINT NOT NULL,
        KEY (ip, at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    return $pdo;
}

function body(): array {
    $raw = file_get_contents('php://input') ?: '';
    if (strlen($raw) > 8 * 1024 * 1024) fail(413, 'Te veel gegevens in één keer.');
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function require_token(): void {
    $token = $_SERVER['HTTP_X_TOKEN'] ?? '';
    if (!preg_match('/^[a-f0-9]{64}$/', $token)) fail(401, 'Niet ingelogd.');
    $hash = hash('sha256', $token);
    $st = db()->prepare('SELECT last_used FROM paklijst_tokens WHERE token_hash = ?');
    $st->execute([$hash]);
    $row = $st->fetch();
    if (!$row) fail(401, 'Niet ingelogd.');
    if (now_ms() - (int) $row['last_used'] > 3600000) {   // hooguit eens per uur bijwerken
        db()->prepare('UPDATE paklijst_tokens SET last_used = ? WHERE token_hash = ?')->execute([now_ms(), $hash]);
    }
}

/* ---------- Acties ---------- */

$action = $_GET['action'] ?? '';

switch ($action) {
    case 'ping':
        db();
        out(['ok' => true, 'app' => 'paklijst']);

    case 'login': {
        $b = body();
        $ip = substr($_SERVER['REMOTE_ADDR'] ?? '', 0, 64);
        $since = now_ms() - 15 * 60000;
        db()->prepare('DELETE FROM paklijst_fails WHERE at < ?')->execute([$since]);
        $st = db()->prepare('SELECT COUNT(*) FROM paklijst_fails WHERE ip = ? AND at >= ?');
        $st->execute([$ip, $since]);
        if ((int) $st->fetchColumn() >= 10) fail(429, 'Te vaak een verkeerd wachtwoord. Probeer het over een kwartier opnieuw.');
        if (!hash_equals(APP_PASSWORD, (string) ($b['password'] ?? ''))) {
            db()->prepare('INSERT INTO paklijst_fails (ip, at) VALUES (?, ?)')->execute([$ip, now_ms()]);
            fail(403, 'Verkeerd wachtwoord.');
        }
        $token = bin2hex(random_bytes(32));
        $device = mb_substr(trim((string) ($b['device'] ?? '')), 0, 80);
        db()->prepare('INSERT INTO paklijst_tokens (token_hash, device, created_at, last_used) VALUES (?, ?, ?, ?)')
            ->execute([hash('sha256', $token), $device, now_ms(), now_ms()]);
        out(['token' => $token]);
    }

    case 'logout': {
        $token = $_SERVER['HTTP_X_TOKEN'] ?? '';
        db()->prepare('DELETE FROM paklijst_tokens WHERE token_hash = ?')->execute([hash('sha256', $token)]);
        out(['ok' => true]);
    }

    case 'changes': {
        require_token();
        $since = max(0, (int) ($_GET['since'] ?? 0));
        $limit = 500;
        $st = db()->prepare("SELECT seq, id, data, deleted, updated_at FROM paklijst_records WHERE seq > ? ORDER BY seq LIMIT $limit");
        $st->execute([$since]);
        $rows = [];
        $seq = $since;
        foreach ($st->fetchAll() as $r) {
            $seq = (int) $r['seq'];
            $rows[] = [
                'id' => $r['id'],
                'data' => $r['data'] === null ? null : json_decode($r['data'], true),
                'deleted' => (bool) $r['deleted'],
                'updated_at' => (int) $r['updated_at'],
            ];
        }
        out(['rows' => $rows, 'seq' => $seq, 'more' => count($rows) === $limit]);
    }

    case 'put': {
        require_token();
        $rows = body()['rows'] ?? [];
        if (!is_array($rows) || count($rows) > 500) fail(400, 'Ongeldige gegevens.');
        $pdo = db();
        // Eén schrijver tegelijk, zodat seq-nummers in volgorde zichtbaar worden en niemand iets mist.
        $pdo->query("SELECT GET_LOCK('paklijst_put', 10)");
        $saved = 0;
        try {
            $pdo->beginTransaction();
            $get = $pdo->prepare('SELECT updated_at FROM paklijst_records WHERE id = ?');
            $del = $pdo->prepare('DELETE FROM paklijst_records WHERE id = ?');
            $ins = $pdo->prepare('INSERT INTO paklijst_records (id, data, deleted, updated_at) VALUES (?, ?, ?, ?)');
            foreach ($rows as $r) {
                $id = (string) ($r['id'] ?? '');
                if (!preg_match('/^[A-Za-z0-9_.:-]{1,64}$/', $id)) continue;   // zelfde regel als in de app
                $updated = (int) ($r['updated_at'] ?? 0);
                $deleted = !empty($r['deleted']);
                if (!$deleted && !is_array($r['data'] ?? null)) continue;
                $get->execute([$id]);
                $cur = $get->fetchColumn();
                if ($cur !== false && (int) $cur > $updated) continue;   // server heeft een nieuwere versie
                $del->execute([$id]);
                $ins->execute([$id, $deleted ? null : json_encode($r['data'], JSON_UNESCAPED_UNICODE), $deleted ? 1 : 0, $updated]);
                $saved++;
            }
            $pdo->commit();
        } catch (Throwable $e) {
            error_log('paklijst api: opslaan: ' . $e->getMessage());
            if ($pdo->inTransaction()) $pdo->rollBack();
            $pdo->query("SELECT RELEASE_LOCK('paklijst_put')");
            fail(500, 'Opslaan mislukt.');
        }
        $pdo->query("SELECT RELEASE_LOCK('paklijst_put')");
        out(['ok' => true, 'saved' => $saved]);
    }

    default:
        fail(400, 'Onbekende actie.');
}
