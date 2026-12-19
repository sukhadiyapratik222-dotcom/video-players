# video-players

Adaptive HLS video player web app built for **Hostinger Shared Hosting** (works on all plans) with optional **Node.js + Express** backend support.

## Features
- **Folder-based video library** (e.g., Folder 1 → 10 videos, Folder 2 → 10 videos) powered by **MySQL** metadata only
- **Adaptive Bitrate Streaming (HLS)** via **`hls.js`** — automatically increases/decreases quality (`360p` / `480p` / `720p` / `1080p`) based on internet speed
- Manual quality selector, playback speed (`0.5×`–`2×`), live Mbps speed indicator, Prev/Next navigation, and folder playlist sidebar
- **PHP + MySQL API** (`backend-php/`) for Hostinger Shared Hosting (no Node.js required)
- **Optional Node.js + Express API** (`backend-node/`) for Hostinger Business/Cloud or VPS
- **FFmpeg HLS converter script** (`hls-tools/convert-to-hls.ps1`) for Windows
- **`.htaccess` files** replacing Nginx on LiteSpeed/Apache shared hosting

## Project Structure
```text
├── frontend/              # React + Vite + hls.js video player
├── backend-php/           # PHP + MySQL REST API (Hostinger Shared Hosting)
├── backend-node/          # Optional Node.js + Express + MySQL API
├── database/schema.sql    # MySQL schema + sample 2 folders x 10 videos
├── hls-tools/             # FFmpeg PowerShell script & videos/.htaccess
├── public-root.htaccess   # React SPA routing + API/video exclusions
└── HOSTINGER_SETUP.md     # Step-by-step Hostinger deployment guide
```

## Quick Start
1. See [HOSTINGER_SETUP.md](HOSTINGER_SETUP.md) for full Hostinger Shared Hosting deployment steps.
2. Preview locally:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
   Click **"Try Demo Preview (2 Folders × 10 Videos)"** to test adaptive HLS playback before connecting MySQL.
