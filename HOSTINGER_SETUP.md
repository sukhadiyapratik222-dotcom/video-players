# Hostinger Shared Hosting Setup Guide (StreamVault)

This project runs on **Hostinger Shared Hosting** (PHP 8.x + MySQL + LiteSpeed `.htaccess`, no Node.js required).

> **Video Protection (Option A):** Login protects the app pages and PHP metadata API. Video files in `public_html/videos/` remain public by direct URL.

---

## Step 1 — Backup & Import MySQL Schemas
1. Open **Hostinger hPanel → Databases → Management**.
2. Create a database (or **back up** your existing database first).
3. Open **phpMyAdmin → Import**:
   - First-time install only: import `database/schema.sql`.
   - Auth upgrade: import `database/auth.sql` (adds `users`, `login_attempts`, and `is_published` on `folders`/`videos`).
   - **No default admin password is created.**

---

## Step 2 — Configure Database Secrets & CORS
1. Copy `backend-php/config.example.php` to `backend-php/config.local.php` (or place it outside `public_html` as `~/streamvault-config.php` — preferred if your plan allows it).
2. Fill in:
   - `DB_HOST` (usually `localhost`)
   - `DB_NAME`, `DB_USER`, `DB_PASS`
   - `ALLOWED_ORIGIN`: your exact domain(s), comma-separated (never `*`):
     ```php
     'ALLOWED_ORIGIN' => 'https://yourdomain.com,https://www.yourdomain.com',
     ```
   - `SETUP_TOKEN`: leave empty `''` unless you have no SSH and need one-time web setup (see Step 4).
3. `config.local.php` is gitignored — never commit real passwords.

---

## Step 3 — Upload the PHP Backend (`backend-php/`)
Upload the contents of `backend-php/` into `public_html/api/`:
- `.htaccess` (blocks direct access to `config*.php`, `auth.php`, `create-admin.php`)
- `config.php`
- `config.local.php` (skip if stored outside `public_html`)
- `auth.php`
- `register.php`, `login.php`, `logout.php`, `me.php`, `change_password.php`
- `folders.php`, `videos.php`, `video.php`
- `admin_folders.php`, `admin_videos.php`, `admin_users.php`
- `create-admin.php` (CLI-only)
- `setup-admin.php` (optional, disabled unless `SETUP_TOKEN` is set)

---

## Step 4 — Create the First Admin Account
### Option A (Recommended — SSH)
1. Enable SSH in **hPanel → Advanced → SSH Access**, connect, and run:
   ```bash
   cd ~/domains/yourdomain.com/public_html/api
   php create-admin.php
   ```
2. Enter your Name, Email, and Password (min 8 chars).

### Option B (If SSH is unavailable — one-time web setup)
1. Temporarily set a long random `SETUP_TOKEN` (16+ chars) in `config.local.php`.
2. Send one `POST` request to `https://yourdomain.com/api/setup-admin.php` with JSON body:
   ```json
   {
     "setup_token": "YOUR_RANDOM_TOKEN",
     "name": "Your Name",
     "email": "you@yourdomain.com",
     "password": "YourStrongPassword"
   }
   ```
3. Immediately clear `SETUP_TOKEN` back to `''` in `config.local.php`. Setup is also permanently locked once 1 admin exists.

---

## Step 5 — Upload Videos via FTP
1. Convert MP4s on your PC with `hls-tools/convert-to-hls.ps1`:
   ```powershell
   cd "C:\Users\SukhadiyaPratikPares\vrdayini-sweet\cource app\video-players\hls-tools"
   powershell -ExecutionPolicy Bypass -File ".\convert-to-hls.ps1" -InputFile "C:\path\to\video.mp4" -OutputDir ".\out\folder-1\video-02"
   ```
   (Add `-Mode abr` if you want multi-quality `360p` + `720p` adaptive streaming instead of fast copy mode.)
2. Upload output folders via FTP into `public_html/videos/`.
3. Upload `hls-tools/videos.htaccess` into `public_html/videos/` and rename to `.htaccess`.
4. Add video metadata paths (e.g. `/videos/folder-1/video-01/master.m3u8`) in `/admin`.

---

## Step 6 — Build & Upload the React Frontend
1. Build on your PC:
   ```powershell
   cd frontend
   npm install
   npm run build
   ```
2. Upload everything inside `frontend/dist/` directly into `public_html/`.
3. Upload `public-root.htaccess` into `public_html/` and rename to `.htaccess`.
   - Keeps `/api/` and `/videos/` bypassed.
   - Routes `/login`, `/register`, `/admin`, and `/admin/...` to `index.html`.

---

## Step 7 — Test Checklist (localhost + Hostinger www & non-www)
- [ ] Register a new user at `/register` → redirects to `/`, header shows user name.
- [ ] Wrong password on `/login` → generic `"Invalid email or password."` error.
- [ ] 5 failed logins → 6th attempt returns HTTP `429` (15-min lockout).
- [ ] Refresh page & open a new browser tab → session persists.
- [ ] Logout → session destroyed, redirected to `/login`.
- [ ] Direct URL to `/` or `/admin` while logged out → redirects to `/login?returnTo=...`.
- [ ] Regular user opens `/admin` → blocked (UI shows 403; API returns `403`).
- [ ] Admin creates, edits, reorders, hides/publishes, and deletes a folder and video.
- [ ] Deactivated user cannot log in (and active session ends on next request).
- [ ] `POST`/`PUT`/`DELETE` without `X-CSRF-Token` header → returns `403`.
- [ ] SQL injection strings in email/password (e.g. `' OR '1'='1`) → rejected with generic error.
- [ ] DevTools → Application → Cookies → `sv_session` has `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` on HTTPS.
- [ ] No tokens in `localStorage`.
- [ ] Repeat login/refresh on both `https://yourdomain.com` and `https://www.yourdomain.com`.
