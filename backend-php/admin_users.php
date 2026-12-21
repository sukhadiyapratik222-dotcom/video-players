<?php
// Protected Admin User Management API (admin role + CSRF)
// GET /api/admin_users.php -> List all users (without password_hash)
// PUT /api/admin_users.php -> { id, is_active?, role?, new_password? }
require_once __DIR__ . '/auth.php';
api_method(['GET', 'PUT']);
$admin = require_admin();
require_csrf();

$pdo = get_db();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->query("
        SELECT id, name, email, role, is_active, created_at, last_login_at
        FROM users
        ORDER BY id ASC
    ");
    $users = array_map(function ($row) {
        $row['id'] = (int)$row['id'];
        $row['is_active'] = (bool)$row['is_active'];
        return $row;
    }, $stmt->fetchAll());
    api_json(['users' => $users]);
}

// PUT
$body = read_json_body();
$targetId = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
if (!$targetId || $targetId <= 0) {
    api_error('Valid user id is required.', 400);
}

$check = $pdo->prepare("SELECT id, role, is_active FROM users WHERE id = :id LIMIT 1");
$check->execute([':id' => $targetId]);
$target = $check->fetch();
if (!$target) {
    api_error('User not found.', 404);
}

$updates = [];
$params = [':id' => $targetId];

if (array_key_exists('is_active', $body)) {
    $isActive = $body['is_active'] ? 1 : 0;
    if ($targetId === $admin['id'] && $isActive === 0) {
        api_error('You cannot deactivate your own admin account.', 400);
    }
    $updates[] = 'is_active = :is_active';
    $params[':is_active'] = $isActive;
}

if (array_key_exists('role', $body)) {
    $role = (string)$body['role'];
    if (!in_array($role, ['user', 'admin'], true)) {
        api_error('Role must be "user" or "admin".', 400);
    }
    if ($targetId === $admin['id'] && $role !== 'admin') {
        api_error('You cannot remove admin role from your own account.', 400);
    }
    $updates[] = 'role = :role';
    $params[':role'] = $role;
}

if (isset($body['new_password']) && (string)$body['new_password'] !== '') {
    $newPassword = (string)$body['new_password'];
    if (strlen($newPassword) < MIN_PASSWORD_LENGTH) {
        api_error('New password must be at least 8 characters long.', 400);
    }
    $updates[] = 'password_hash = :hash';
    $params[':hash'] = password_hash_secure($newPassword);
}

if (empty($updates)) {
    api_error('No valid changes provided.', 400);
}

$sql = 'UPDATE users SET ' . implode(', ', $updates) . ' WHERE id = :id';
$pdo->prepare($sql)->execute($params);

api_json(['updated' => true, 'id' => $targetId]);
