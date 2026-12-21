<?php
// ============================================================
// Config loader for backward compatibility.
// Put real credentials in config.local.php (gitignored) or
// outside public_html as ../streamvault-config.php (or ../../streamvault-config.php).
// This file contains NO real secrets and enforces no HTTP method guard.
// ============================================================

$externalCandidates = [
    dirname(__DIR__, 2) . '/streamvault-config.php', // outside public_html when in public_html/api/
    dirname(__DIR__, 1) . '/streamvault-config.php',
    __DIR__ . '/config.local.php',
];

$loaded = null;
foreach ($externalCandidates as $candidate) {
    if (is_file($candidate) && is_readable($candidate)) {
        $result = require $candidate;
        if (is_array($result)) {
            $loaded = $result;
            break;
        }
    }
}

if ($loaded === null) {
    $loaded = [
        'DB_HOST'          => getenv('DB_HOST') ?: 'localhost',
        'DB_NAME'          => getenv('DB_NAME') ?: '',
        'DB_USER'          => getenv('DB_USER') ?: '',
        'DB_PASS'          => getenv('DB_PASS') ?: '',
        'ALLOWED_ORIGIN'   => getenv('ALLOWED_ORIGIN') ?: '',
        'SESSION_LIFETIME' => 7 * 24 * 60 * 60,
        'SETUP_TOKEN'      => getenv('SETUP_TOKEN') ?: '',
    ];
}

return $loaded;
