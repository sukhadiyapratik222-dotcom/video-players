<?php
// POST /api/logout.php -> Fully destroy session & clear cookie
require_once __DIR__ . '/auth.php';
api_method(['POST']);
require_csrf();

destroy_session_data();
api_json(['logged_out' => true]);
