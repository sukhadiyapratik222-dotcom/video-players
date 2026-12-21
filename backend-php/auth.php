<?php
// ============================================================
// Shared Auth, Session, CSRF, CORS, Rate Limit & DB Helper
// Works on Hostinger Shared Hosting (PHP 8.x, LiteSpeed) and
// http://localhost (Vite proxy -> php -S).
// ============================================================

const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const MIN_PASSWORD_LENGTH = 8;

function app_config(): array {
    static $cfg = null;
    if ($cfg !== null) {
        return $cfg;
    }
    $loaded = require __DIR__ . '/config.php';
    $cfg = is_array($loaded) ? $loaded : [];
    return $cfg;
}

function is_https_request(): bool {
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if (!empty($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443) {
        return true;
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_PROTO'])) {
        $proto = strtolower(trim(explode(',', (string)$_SERVER['HTTP_X_FORWARDED_PROTO'])[0]));
        if ($proto === 'https') {
            return true;
        }
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_SSL']) && strtolower((string)$_SERVER['HTTP_X_FORWARDED_SSL']) === 'on') {
        return true;
    }
    return false;
}

function send_security_and_cors_headers(): void {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, max-age=0');
    header('X-Content-Type-Options: nosniff');
    header('Vary: Origin');

    $cfg = app_config();
    $rawAllowed = trim((string)($cfg['ALLOWED_ORIGIN'] ?? ''));
    $allowedOrigins = array_values(array_filter(array_map(
        fn($o) => rtrim(trim($o), '/'),
        explode(',', $rawAllowed)
    ), fn($o) => $o !== '' && $o !== '*'));

    $origin = isset($_SERVER['HTTP_ORIGIN']) ? rtrim(trim((string)$_SERVER['HTTP_ORIGIN']), '/') : '';
    $originAllowed = false;

    if ($origin !== '' && in_array($origin, $allowedOrigins, true)) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Access-Control-Allow-Credentials: true');
        $originAllowed = true;
    }

    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Accept, X-CSRF-Token');

    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        if ($origin !== '' && !$originAllowed) {
            http_response_code(403);
            echo json_encode(['error' => 'Origin not allowed.']);
            exit;
        }
        http_response_code(204);
        exit;
    }
}

function start_app_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $cfg = app_config();
    $ttl = max(3600, (int)($cfg['SESSION_LIFETIME'] ?? 7 * 24 * 60 * 60));

    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.gc_maxlifetime', (string)$ttl);

    session_name('sv_session');
    session_set_cookie_params([
        'lifetime' => $ttl,
        'path'     => '/',
        'domain'   => '',
        'secure'   => is_https_request(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

if (PHP_SAPI !== 'cli') {
    send_security_and_cors_headers();
    start_app_session();
}

function get_db(): PDO {
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    $cfg = app_config();
    $host = (string)($cfg['DB_HOST'] ?? 'localhost');
    $name = (string)($cfg['DB_NAME'] ?? '');
    $user = (string)($cfg['DB_USER'] ?? '');
    $pass = (string)($cfg['DB_PASS'] ?? '');

    if ($name === '' || $user === '') {
        error_log('Database configuration missing. Create config.local.php.');
        api_error('Server configuration error.', 500);
    }

    try {
        $pdo = new PDO(
            "mysql:host={$host};dbname={$name};charset=utf8mb4",
            $user,
            $pass,
            [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
            ]
        );
    } catch (PDOException $e) {
        error_log('Database connection failed: ' . $e->getMessage());
        api_error('Database connection failed.', 500);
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

function json_response($data, int $status = 200): void {
    api_json($data, $status);
}

function json_error(string $message, int $status = 400): void {
    api_error($message, $status);
}

function api_method(array $allowed): void {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if (!in_array($method, $allowed, true)) {
        api_error('Method not allowed.', 405);
    }
}

function read_json_body(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function get_csrf_token(): string {
    if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function rotate_csrf_token(): string {
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf_token'];
}

function require_csrf(): void {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if (!in_array($method, ['POST', 'PUT', 'DELETE'], true)) {
        return;
    }
    $sessionToken = $_SESSION['csrf_token'] ?? '';
    $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';

    if (
        !is_string($sessionToken) || $sessionToken === '' ||
        !is_string($headerToken) || $headerToken === '' ||
        !hash_equals($sessionToken, $headerToken)
    ) {
        api_error('Invalid or missing CSRF token. Please refresh and try again.', 403);
    }
}

function password_hash_secure(string $password): string {
    $algo = defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT;
    return password_hash($password, $algo);
}

function normalize_email(string $email): string {
    return strtolower(trim($email));
}

function client_ip(): string {
    $ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
    return substr((string)$ip, 0, 45);
}

function is_rate_limited(PDO $pdo, string $email, string $ip): bool {
    $cutoff = gmdate('Y-m-d H:i:s', time() - (LOCKOUT_MINUTES * 60));

    $stmt = $pdo->prepare("
        SELECT COUNT(*) FROM login_attempts
        WHERE attempted_at >= :cutoff
          AND (email = :email OR ip_address = :ip)
    ");
    $stmt->execute([
        ':cutoff' => $cutoff,
        ':email'  => $email,
        ':ip'     => $ip,
    ]);
    return (int)$stmt->fetchColumn() >= MAX_LOGIN_ATTEMPTS;
}

function record_failed_login(PDO $pdo, string $email, string $ip): void {
    $pruneCutoff = gmdate('Y-m-d H:i:s', time() - 3600);
    $pdo->prepare("DELETE FROM login_attempts WHERE attempted_at < :cutoff")
        ->execute([':cutoff' => $pruneCutoff]);

    $pdo->prepare("
        INSERT INTO login_attempts (email, ip_address, attempted_at)
        VALUES (:email, :ip, :at)
    ")->execute([
        ':email' => $email,
        ':ip'    => $ip,
        ':at'    => gmdate('Y-m-d H:i:s'),
    ]);
}

function clear_failed_logins(PDO $pdo, string $email): void {
    $pdo->prepare("DELETE FROM login_attempts WHERE email = :email")
        ->execute([':email' => $email]);
}

function current_user(): ?array {
    $userId = $_SESSION['user_id'] ?? null;
    if (!is_int($userId) && !ctype_digit((string)$userId)) {
        return null;
    }
    $userId = (int)$userId;
    if ($userId <= 0) {
        return null;
    }

    $pdo = get_db();
    $stmt = $pdo->prepare("
        SELECT id, name, email, role, is_active, created_at, last_login_at
        FROM users
        WHERE id = :id
        LIMIT 1
    ");
    $stmt->execute([':id' => $userId]);
    $user = $stmt->fetch();

    if (!$user || !(int)$user['is_active']) {
        destroy_session_data();
        return null;
    }

    return [
        'id'            => (int)$user['id'],
        'name'          => $user['name'],
        'email'         => $user['email'],
        'role'          => $user['role'],
        'is_active'     => (bool)$user['is_active'],
        'created_at'    => $user['created_at'],
        'last_login_at' => $user['last_login_at'],
    ];
}

function require_auth(): array {
    $user = current_user();
    if (!$user) {
        api_error('Authentication required. Please log in.', 401);
    }
    return $user;
}

function require_admin(): array {
    $user = require_auth();
    if ($user['role'] !== 'admin') {
        api_error('Admin access required.', 403);
    }
    return $user;
}

function destroy_session_data(): void {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires'  => time() - 42000,
            'path'     => $params['path'] ?? '/',
            'domain'   => $params['domain'] ?? '',
            'secure'   => (bool)($params['secure'] ?? false),
            'httponly' => (bool)($params['httponly'] ?? true),
            'samesite' => $params['samesite'] ?? 'Lax',
        ]);
    }
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_destroy();
    }
}

function validate_media_url(string $url, bool $required = false): ?string {
    $url = trim($url);
    if ($url === '') {
        if ($required) {
            api_error('URL/path is required.', 400);
        }
        return null;
    }
    if (strlen($url) > 500 || preg_match('/[\x00-\x1F\x7F]/', $url)) {
        api_error('Invalid URL/path.', 400);
    }
    // Reject protocol-relative URLs (//evil.com) and path traversal (..)
    if (str_starts_with($url, '//') || str_contains($url, '..')) {
        api_error('Invalid URL/path.', 400);
    }
    // Allow relative site paths (e.g. /videos/folder-1/video-01/master.m3u8)
    if (str_starts_with($url, '/')) {
        return $url;
    }
    // Allow valid http(s) URLs only
    if (preg_match('#^https?://#i', $url) && filter_var($url, FILTER_VALIDATE_URL)) {
        return $url;
    }
    api_error('URL must start with / (e.g. /videos/...) or https://', 400);
}

function slugify(string $text): string {
    $slug = strtolower(trim($text));
    $slug = preg_replace('/[^a-z0-9]+/', '-', $slug);
    $slug = trim($slug, '-');
    return $slug !== '' ? substr($slug, 0, 80) : 'item-' . time();
}
