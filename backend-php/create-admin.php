<?php
// ============================================================
// One-time CLI script to create the first admin user.
// Usage (via SSH on Hostinger or local terminal):
//   php create-admin.php
// Never run this from a browser.
// ============================================================

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'CLI only.']);
    exit;
}

require_once __DIR__ . '/auth.php';

$pdo = get_db();
$existingAdmins = (int)$pdo->query("SELECT COUNT(*) FROM users WHERE role = 'admin'")->fetchColumn();
if ($existingAdmins > 0) {
    fwrite(STDERR, "An admin account already exists. Manage admins in the /admin panel.\n");
    exit(1);
}

echo "Name: ";
$name = trim((string)fgets(STDIN));
echo "Email: ";
$email = normalize_email((string)fgets(STDIN));

$password = getenv('ADMIN_PASSWORD');
if ($password === false || $password === '') {
    echo "Password (min 8 chars, input may echo): ";
    $password = rtrim((string)fgets(STDIN), "\r\n");
}

if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < MIN_PASSWORD_LENGTH) {
    fwrite(STDERR, "Invalid name, email, or password (minimum 8 characters).\n");
    exit(1);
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

echo "Admin account created for {$email}. You can now sign in at /login.\n";
