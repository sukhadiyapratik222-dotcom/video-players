# video-players (StreamVault)

Adaptive HLS video player web app with **User & Admin Login** built for **Hostinger Shared Hosting** (PHP 8.x + MySQL + LiteSpeed `.htaccess`, no Node.js required).

## Features
- **User & Admin Authentication (PHP Sessions + CSRF):**
  - HTTP-only, `SameSite=Lax`, `Secure` (on HTTPS) session cookies — **no tokens in `localStorage`**
  - Per-session CSRF token enforced on all `POST`, `PUT`, and `DELETE` requests
  - Role-based access (`user` vs `admin`) enforced on the server (401 / 403)
  - Login rate limiting (5 failed attempts → 15-minute lockout by IP and email)
  - Password hashing with `PASSWORD_ARGON2ID` (or `PASSWORD_DEFAULT` fallback)
- **Admin Panel (`/admin`):**
  - Dashboard counts, create / edit / delete / reorder folders and videos (published or hidden)
  - Enter FTP-uploaded HLS paths/URLs only (no PHP file uploads)
  - User management: list, activate/deactivate, promote/demote role, reset password
- **Adaptive Bitrate Streaming (HLS)** via `hls.js` (`360p` / `480p` / `720p` / `1080p`)

## Video Protection Note (Option A)
> **Important:** Login protects the **React app pages and PHP API metadata** (`folders.php`, `videos.php`, `video.php`, `admin_*.php`). The actual HLS video files inside `public_html/videos/` remain **publicly accessible** if someone knows the direct `.m3u8` / `.ts` URL. Do not store highly confidential videos there without moving to signed URLs or a protected video CDN later.

## Local Development
Start the PHP built-in server (requires PHP 8.x and a local MySQL DB with `database/schema.sql` + `database/auth.sql` imported and `backend-php/config.local.php` created):
```powershell
php -S 127.0.0.1:8000 -t backend-php
```
In another terminal, start the Vite dev server (proxies `/api` to `http://127.0.0.1:8000`):
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

To create the first admin locally:
```powershell
php backend-php/create-admin.php
```

For full Hostinger Shared Hosting deployment steps, see [HOSTINGER_SETUP.md](HOSTINGER_SETUP.md).
