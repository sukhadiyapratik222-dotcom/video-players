# Hostinger Shared Hosting Setup Guide (StreamVault)

This project runs on **every Hostinger Shared Hosting plan** (Single, Premium, Business, Cloud) using **React + `hls.js` + PHP API + MySQL + `.htaccess`**.

> **Why no Nginx?** Shared Hosting runs Hostinger's managed **LiteSpeed** server — you cannot edit `nginx.conf`. Put `.htaccess` in `public_html/` and `public_html/videos/` instead. (LiteSpeed reads `.htaccess` and serves `.m3u8`/`.ts` files fast.)
>
> **Why not store videos in MySQL?** Only store folder names, titles, thumbnails, and `.m3u8` URLs in MySQL. Upload the actual video chunk folders to `public_html/videos/`.

---

## Step 1 — Create the MySQL Database in Hostinger
1. Open **Hostinger hPanel → Databases → Management**.
2. Create a new MySQL database, username, and strong password. Copy all 3 values.
3. Click **Enter phpMyAdmin** for that database.
4. Go to the **Import** tab and upload `database/schema.sql` from this project.
   - This creates the `folders` table (2 folders) and `videos` table (10 videos per folder = 20 videos).

---

## Step 2 — Convert Your 20 MP4 Videos into HLS Chunks (on Your PC)
Shared hosting usually does not include FFmpeg, so convert videos once on your Windows PC:

1. Install FFmpeg (one time):
   ```powershell
   winget install Gyan.FFmpeg
   ```
   Close and reopen PowerShell after installing.
2. Convert each video (repeat for all 20 videos):
   ```powershell
   cd hls-tools
   .\convert-to-hls.ps1 -InputFile "C:\path\to\video1.mp4" -OutputDir ".\out\folder-1\video-01"
   .\convert-to-hls.ps1 -InputFile "C:\path\to\video2.mp4" -OutputDir ".\out\folder-1\video-02"
   # ... up to folder-1\video-10 and folder-2\video-11 ... video-20
   ```
   This creates `360p/`, `480p/`, `720p/`, `1080p/`, `master.m3u8`, and `thumb.jpg` (using 6-second chunks so total file count stays small on shared hosting).

---

## Step 3 — Upload Video Folders to Hostinger
1. Connect via **FileZilla (FTP)** (recommended for large uploads — credentials are in **hPanel → Files → FTP Accounts**).
2. Upload your `out\folder-1\` and `out\folder-2\` folders into:
   ```text
   public_html/videos/folder-1/video-01/master.m3u8
   public_html/videos/folder-1/video-01/360p/...
   ...
   public_html/videos/folder-2/video-20/master.m3u8
   ```
3. Upload `hls-tools/videos.htaccess` into `public_html/videos/` and **rename it to `.htaccess`**.
4. Test in your browser: open `https://yourdomain.com/videos/folder-1/video-01/master.m3u8` — it should download/display text starting with `#EXTM3U`.

---

## Step 4 — Upload the PHP Backend API (`backend-php/`)
1. Edit `backend-php/config.php` and fill in your real Hostinger MySQL details:
   - `DB_NAME`
   - `DB_USER`
   - `DB_PASS`
   - `ALLOWED_ORIGIN` (set to `'https://yourdomain.com'`)
2. Upload the contents of `backend-php/` into `public_html/api/`:
   ```text
   public_html/api/config.php
   public_html/api/folders.php
   public_html/api/videos.php
   public_html/api/video.php
   public_html/api/.htaccess
   ```
3. Test in your browser:
   - `https://yourdomain.com/api/folders.php` → should show JSON with 2 folders (`video_count: 10`).
   - `https://yourdomain.com/api/videos.php?folder_id=1` → should show JSON with 10 videos.

---

## Step 5 — Build & Upload the React Frontend (`frontend/`)
1. On your PC:
   ```powershell
   cd frontend
   npm install
   npm run build
   ```
2. Upload everything **inside** `frontend/dist/` directly into `public_html/` (so `public_html/index.html` and `public_html/assets/...` exist).
3. Upload `public-root.htaccess` into `public_html/` and **rename it to `.htaccess`**.
4. Open `https://yourdomain.com`!
   - Click **Folder 1** → shows its 10 videos.
   - Click **Folder 2** → shows its 10 videos.
   - Play any video → `hls.js` automatically switches between `360p` / `480p` / `720p` / `1080p` based on the viewer's internet speed!

---

## Step 6 — Update Your Real Video Titles & Paths
In **phpMyAdmin**, edit the rows in `folders` and `videos` to match your real video titles, descriptions, durations, and `hls_url` paths.

---

## Optional: CDN & Cloudflare Notes
- **Hostinger CDN:** Enable it in **hPanel → Performance → CDN** for faster global delivery of your site and small/moderate video traffic.
- **Cloudflare Free:** Great for DNS, SSL, security, and caching your website (`HTML/CSS/JS/images`). **Warning:** Cloudflare's Free Terms of Service restrict proxying heavy video streaming through the free CDN proxy.
- **If traffic grows later (Best Free/Cheap Upgrade):** Upload `public_html/videos/` to **Cloudflare R2** (10 GB free storage, zero bandwidth/egress fees) or **Bunny Stream**, then set `VITE_VIDEO_CDN_BASE=https://your-r2-public-url` in `frontend/.env.production` and rebuild — no code changes required!

---

## Optional: Node.js + Express Backend (`backend-node/`)
If your Hostinger plan includes Node.js (Business/Cloud) or you upgrade to a VPS later:
1. Run `npm install` inside `backend-node/`, copy `.env.example` to `.env`, fill in MySQL credentials, and run `npm start`.
2. In `frontend/.env.production`, set `VITE_API_MODE=node` and rebuild `frontend/`.
