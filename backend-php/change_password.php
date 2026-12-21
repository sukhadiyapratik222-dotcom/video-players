<?php
// POST /api/change_password.php -> Change password for the signed-in user
require_once __DIR__ . '/auth.php';
api_method(['POST']);
require_csrf();

$user = require_auth();
$body = read_json_body();
$currentPassword = (string)($body['current_password'] ?? '');
$newPassword = (string)($body['new_password'] ?? '');

if ($currentPassword === '' || strlen($newPassword) < MIN_PASSWORD_LENGTH) {
    api_error('Current password and a new password (min 8 chars) are required.', 400);
}

$pdo = get_db();
$stmt = $pdo->prepare("SELECT password_hash FROM users WHERE id = :id LIMIT 1");
$stmt->execute([':id' => $user['id']]);
$row = $stmt->fetch();

if (!$row || !password_verify($currentPassword, $row['password_hash'])) {
    api_error('Current password is incorrect.', 401);
}

$newHash = password_hash_secure($newPassword);
$pdo->prepare("UPDATE users SET password_hash = :hash WHERE id = :id")
    ->execute([':hash' => $newHash, ':id' => $user['id']]);

session_regenerate_id(true);
$csrf = rotate_csrf_token();

api_json([
    'changed'    => true,
    'csrf_token' => $csrf,
]);
