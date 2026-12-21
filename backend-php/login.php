<?php
// POST /api/login.php -> Authenticate user/admin with PHP session cookie
require_once __DIR__ . '/auth.php';
api_method(['POST']);
require_csrf();

$body = read_json_body();
$email = normalize_email((string)($body['email'] ?? ''));
$password = (string)($body['password'] ?? '');
$ip = client_ip();

if ($email === '' || $password === '') {
    api_error('Invalid email or password.', 401);
}

$pdo = get_db();

if (is_rate_limited($pdo, $email, $ip)) {
    api_error('Too many failed attempts. Please try again in 15 minutes.', 429);
}

$stmt = $pdo->prepare("
    SELECT id, name, email, password_hash, role, is_active
    FROM users
    WHERE email = :email
    LIMIT 1
");
$stmt->execute([':email' => $email]);
$user = $stmt->fetch();

if (!$user || !(int)$user['is_active'] || !password_verify($password, $user['password_hash'])) {
    record_failed_login($pdo, $email, $ip);
    api_error('Invalid email or password.', 401);
}

clear_failed_logins($pdo, $email);

$pdo->prepare("UPDATE users SET last_login_at = :now WHERE id = :id")
    ->execute([':now' => gmdate('Y-m-d H:i:s'), ':id' => $user['id']]);

session_regenerate_id(true);
$_SESSION['user_id'] = (int)$user['id'];
$csrf = rotate_csrf_token();

api_json([
    'user' => [
        'id'        => (int)$user['id'],
        'name'      => $user['name'],
        'email'     => $user['email'],
        'role'      => $user['role'],
        'is_active' => true,
    ],
    'csrf_token' => $csrf,
]);
