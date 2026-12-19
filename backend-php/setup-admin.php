<?php
// GET  /api/setup-admin.php -> { needs_setup: true|false }
// POST /api/setup-admin.php -> Create the FIRST admin account (permanently locks after 1 admin exists)
require_once __DIR__ . '/auth.php';
api_method(['GET', 'POST']);

$pdo = admin_db();
$count = (int)$pdo->query("SELECT COUNT(*) FROM admin_users")->fetchColumn();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    api_json(['needs_setup' => $count === 0]);
}

if ($count > 0) {
    api_error('Admin account already exists. Setup is locked.', 403);
}

$body = read_json_body();
$username = trim((string)($body['username'] ?? ''));
$password = (string)($body['password'] ?? '');

if (!preg_match('/^[a-zA-Z0-9._-]{3,40}$/', $username)) {
    api_error('Username must be 3–40 characters (letters, numbers, ., _, -).', 400);
}
if (strlen($password) < 8) {
    api_error('Password must be at least 8 characters long.', 400);
}

$hash = password_hash($password, PASSWORD_BCRYPT);
$stmt = $pdo->prepare("INSERT INTO admin_users (username, password_hash) VALUES (:u, :p)");
$stmt->execute([':u' => $username, ':p' => $hash]);

api_json([
    'created' => true,
    'username' => $username,
    'message' => 'Admin account created. You can now sign in.',
], 201);
