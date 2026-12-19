<?php
// GET /api/me.php -> Verifies current 24-hour Bearer token
require_once __DIR__ . '/auth.php';
api_method(['GET']);

$session = require_admin();
$expTs = strtotime($session['expires_at'] . ' UTC');

api_json([
    'user'       => $session['user'],
    'expires_at' => $expTs ? gmdate('c', $expTs) : $session['expires_at'],
]);
