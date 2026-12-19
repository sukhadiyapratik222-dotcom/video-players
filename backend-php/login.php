<?php
// POST /api/login.php -> Authenticates admin and issues a 24-hour Bearer token
require_once __DIR__ . '/auth.php';
api_method(['POST']);

$body = read_json_body();
$username = trim((string)($body['username'] ?? ''));
$password = (string)($body['password'] ?? '');

if ($username === '' || $password === '') {
    api_error('Username and password are required.', 400);
}

$pdo = admin_db();

// Remove expired tokens opportunistically
$pdo->exec("DELETE FROM admin_tokens WHERE expires_at <= UTC_TIMESTAMP()");

$stmt = $pdo->prepare("SELECT id, username, password_hash FROM admin_users WHERE username = :u LIMIT 1");
$stmt->execute([':u' => $username]);
$user = $stmt->fetch();

if (!$user || !password_verify($password, $user['password_hash'])) {
    api_error('Invalid username or password.', 401);
}

$rawToken = bin2hex(random_bytes(32)); // 64 hex chars (256-bit random)
$tokenHash = hash('sha256', $rawToken);
$expiresAt = gmdate('Y-m-d H:i:s', time() + (TOKEN_TTL_HOURS * 3600));

$insert = $pdo->prepare("
    INSERT INTO admin_tokens (user_id, token_hash, expires_at)
    VALUES (:uid, :hash, :exp)
");
$insert->execute([
    ':uid'  => $user['id'],
    ':hash' => $tokenHash,
    ':exp'  => $expiresAt,
]);

// Return ISO-8601 UTC timestamp so frontend timer is exact in every timezone
api_json([
    'token'              => $rawToken,
    'expires_at'         => gmdate('c', time() + (TOKEN_TTL_HOURS * 3600)),
    'expires_in_seconds' => TOKEN_TTL_HOURS * 3600,
    'user'               => [
        'id'       => (int)$user['id'],
        'username' => $user['username'],
    ],
]);
