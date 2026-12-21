<?php
// POST /api/register.php -> Create a regular user account & sign in
require_once __DIR__ . '/auth.php';
api_method(['POST']);
require_csrf();

$body = read_json_body();
$name = trim((string)($body['name'] ?? ''));
$email = normalize_email((string)($body['email'] ?? ''));
$password = (string)($body['password'] ?? '');

if ($name === '' || mb_strlen($name) > 120) {
    api_error('Name is required (max 120 characters).', 400);
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) {
    api_error('Please enter a valid email address.', 400);
}
if (strlen($password) < MIN_PASSWORD_LENGTH) {
    api_error('Password must be at least 8 characters long.', 400);
}

$pdo = get_db();
$check = $pdo->prepare("SELECT id FROM users WHERE email = :email LIMIT 1");
$check->execute([':email' => $email]);
if ($check->fetch()) {
    api_error('An account with this email already exists.', 409);
}

$hash = password_hash_secure($password);
$ins = $pdo->prepare("
    INSERT INTO users (name, email, password_hash, role, is_active, last_login_at)
    VALUES (:name, :email, :hash, 'user', 1, :now)
");
$ins->execute([
    ':name'  => $name,
    ':email' => $email,
    ':hash'  => $hash,
    ':now'   => gmdate('Y-m-d H:i:s'),
]);

$userId = (int)$pdo->lastInsertId();
session_regenerate_id(true);
$_SESSION['user_id'] = $userId;
$csrf = rotate_csrf_token();

api_json([
    'user' => [
        'id'        => $userId,
        'name'      => $name,
        'email'     => $email,
        'role'      => 'user',
        'is_active' => true,
    ],
    'csrf_token' => $csrf,
], 201);
