<?php
// ============================================================
// Optional one-time web setup (disabled unless SETUP_TOKEN is set
// in config.local.php). Permanently locks after 1 admin exists.
// Prefer CLI `php create-admin.php` when SSH is available.
// ============================================================
require_once __DIR__ . '/auth.php';
api_method(['POST']);

$cfg = app_config();
$expectedToken = (string)($cfg['SETUP_TOKEN'] ?? '');
if ($expectedToken === '' || strlen($expectedToken) < 16) {
    api_error('Web setup is disabled. Use CLI: php create-admin.php (or set SETUP_TOKEN in config.local.php).', 403);
}

$pdo = get_db();
$adminCount = (int)$pdo->query("SELECT COUNT(*) FROM users WHERE role = 'admin'")->fetchColumn();
if ($adminCount > 0) {
    api_error('Admin account already exists. Setup is locked.', 403);
}

$body = read_json_body();
$providedToken = (string)($body['setup_token'] ?? '');
if (!hash_equals($expectedToken, $providedToken)) {
    api_error('Invalid setup token.', 403);
}

$name = trim((string)($body['name'] ?? 'Admin'));
$email = normalize_email((string)($body['email'] ?? ''));
$password = (string)($body['password'] ?? '');

if ($name === '' || mb_strlen($name) > 120) {
    api_error('Name is required (max 120 characters).', 400);
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    api_error('Please enter a valid email address.', 400);
}
if (strlen($password) < MIN_PASSWORD_LENGTH) {
    api_error('Password must be at least 8 characters long.', 400);
}

$hash = password_hash_secure($password);
$stmt = $pdo->prepare("
    INSERT INTO users (name, email, password_hash, role, is_active)
    VALUES (:name, :email, :hash, 'admin', 1)
");
$stmt->execute([
    ':name'  => $name,
    ':email' => $email,
    ':hash'  => $hash,
]);

api_json([
    'created' => true,
    'message' => 'Admin account created and setup is now locked. Delete SETUP_TOKEN from config.local.php.',
], 201);
