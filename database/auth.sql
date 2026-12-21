-- ============================================================
-- StreamVault User & Admin Authentication Schema
-- Import this file in phpMyAdmin AFTER backing up your DB.
-- Does NOT insert any default admin password.
-- Create your first admin via CLI: php create-admin.php
-- (See HOSTINGER_SETUP.md for Hostinger SSH / one-time setup.)
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_login_at DATETIME DEFAULT NULL,
  INDEX idx_users_role_active (role, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_attempts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL DEFAULT '',
  ip_address VARCHAR(45) NOT NULL DEFAULT '',
  attempted_at DATETIME NOT NULL,
  INDEX idx_login_attempts_email_time (email, attempted_at),
  INDEX idx_login_attempts_ip_time (ip_address, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add publish/hide support to existing folders and videos tables.
-- Run once (skip if these columns already exist).
ALTER TABLE folders
  ADD COLUMN is_published TINYINT(1) NOT NULL DEFAULT 1 AFTER sort_order;

ALTER TABLE videos
  ADD COLUMN is_published TINYINT(1) NOT NULL DEFAULT 1 AFTER sort_order;
