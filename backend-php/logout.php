<?php
// POST /api/logout.php -> Revokes current Bearer token immediately
require_once __DIR__ . '/auth.php';
api_method(['POST']);

$token = get_bearer_token();
if ($token) {
    $pdo = admin_db();
    $stmt = $pdo->prepare("DELETE FROM admin_tokens WHERE token_hash = :hash");
    $stmt->execute([':hash' => hash('sha256', $token)]);
}

api_json(['logged_out' => true]);
