<?php
// GET /api/me.php -> Returns current logged-in user (or null) + CSRF token
require_once __DIR__ . '/auth.php';
api_method(['GET']);

$user = current_user();
$csrf = get_csrf_token();

api_json([
    'user'       => $user,
    'csrf_token' => $csrf,
]);
