<?php
// ============================================================
// Copy this file to config.local.php (which is gitignored).
// Or store a copy outside public_html as ~/streamvault-config.php
// — auth.php automatically checks one level above public_html first.
// NEVER commit real database passwords to git.
// ============================================================

return [
    'DB_HOST' => getenv('DB_HOST') ?: 'localhost',
    'DB_NAME' => getenv('DB_NAME') ?: 'u123456789_videoplayer',
    'DB_USER' => getenv('DB_USER') ?: 'u123456789_vpuser',
    'DB_PASS' => getenv('DB_PASS') ?: 'REPLACE_WITH_YOUR_DB_PASSWORD',

    // Comma-separated exact origins allowed for CORS with credentials.
    // Never use "*" with credentials. Include www and non-www if you use both.
    // Example: 'https://yourdomain.com,https://www.yourdomain.com'
    'ALLOWED_ORIGIN' => getenv('ALLOWED_ORIGIN') ?: 'http://localhost:5173',

    // Session cookie lifetime in seconds (7 days)
    'SESSION_LIFETIME' => 7 * 24 * 60 * 60,

    // Optional: set a long random string if you ever use setup-admin.php over HTTP.
    // Leave empty to disable web setup (recommended: use CLI `php create-admin.php`).
    'SETUP_TOKEN' => getenv('SETUP_TOKEN') ?: '',
];
