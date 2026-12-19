<?php
// ============================================================
// Shared Admin Auth Helper (24-Hour DB-backed Bearer Tokens)
// Works alongside existing config.php WITHOUT needing edits to
// your live Hostinger DB credentials.
// ============================================================

// Load DB credentials from config.php without re-running its GET-only guard.
// We read and extract DB constants safely if config.php blocks POST/DELETE.
if (!defined('DB_HOST')) {
    $cfgPath = __DIR__ . '/config.php';
    if (!is_file($cfgPath)) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['error' => 'Missing config.php']);
        exit;
    }

    $cfgSource = file_get_contents($cfgPath);
    foreach (['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASS', 'ALLOWED_ORIGIN'] as $constName) {
        if (preg_match("/define\(\s*'" . $constName . "'\s*,\s*(?:getenv\([^)]*\)\s*\?:\s*)?'((?:\\\\.|[^'\\\\])*)'\s*\)/", $cfgSource, $m)) {
            define($constName, stripcslashes($m[1]));
        }
    }
}

$allowedOrigin = defined('ALLOWED_ORIGIN') ? ALLOWED_ORIGIN : '*';
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: ' . $allowedOrigin);
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Cache-Control: no-store, max-age=0');
header('X-Content-Type-Options: nosniff');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

const TOKEN_TTL_HOURS = 24;

function admin_db(): PDO {
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    $host = defined('DB_HOST') ? DB_HOST : 'localhost';
    $name = defined('DB_NAME') ? DB_NAME : '';
    $user = defined('DB_USER') ? DB_USER : '';
    $pass = defined('DB_PASS') ? DB_PASS : '';

    try {
        $pdo = new PDO("mysql:host={$host};dbname={$name};charset=utf8mb4", $user, $pass, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
    } catch (PDOException $e) {
        error_log('Admin DB connection failed: ' . $e->getMessage());
        api_error('Database connection failed', 500);
    }

    return $pdo;
}

function api_json($data, int $status = 200): void {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function api_error(string $message, int $status = 400): void {
    api_json(['error' => $message], $status);
}

function api_method(array $allowed): void {
    if (!in_array($_SERVER['REQUEST_METHOD'], $allowed, true)) {
        api_error('Method not allowed', 405);
    }
}

function read_json_body(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function get_bearer_token(): ?string {
    $header = '';
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
        $header = $_SERVER['HTTP_AUTHORIZATION'];
    } elseif (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $header = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    } elseif (function_exists('getallheaders')) {
        $headers = getallheaders();
        foreach ($headers as $k => $v) {
            if (strcasecmp($k, 'Authorization') === 0) {
                $header = $v;
                break;
            }
        }
    }

    if (preg_match('/^Bearer\s+([a-f0-9]{64})$/i', trim($header), $m)) {
        return strtolower($m[1]);
    }
    return null;
}

function require_admin(): array {
    $token = get_bearer_token();
    if (!$token) {
        api_error('Authentication required. Please log in.', 401);
    }

    $hash = hash('sha256', $token);
    $pdo = admin_db();

    $stmt = $pdo->prepare("
        SELECT
            t.id AS token_id,
            t.expires_at,
            u.id AS user_id,
            u.username
        FROM admin_tokens t
        INNER JOIN admin_users u ON u.id = t.user_id
        WHERE t.token_hash = :hash
          AND t.expires_at > UTC_TIMESTAMP()
        LIMIT 1
    ");
    $stmt->execute([':hash' => $hash]);
    $row = $stmt->fetch();

    if (!$row) {
        api_error('Session expired or invalid (24-hour token limit). Please log in again.', 401);
    }

    return [
        'token_id'   => (int)$row['token_id'],
        'token_hash' => $hash,
        'expires_at' => $row['expires_at'],
        'user'       => [
            'id'       => (int)$row['user_id'],
            'username' => $row['username'],
        ],
    ];
}

function slugify(string $text): string {
    $slug = strtolower(trim($text));
    $slug = preg_replace('/[^a-z0-9]+/', '-', $slug);
    $slug = trim($slug, '-');
    return $slug !== '' ? substr($slug, 0, 80) : 'item-' . time();
}
