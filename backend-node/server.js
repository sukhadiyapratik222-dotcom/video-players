require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*',
    methods: ['GET'],
  })
);
app.use(express.json());

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  database: process.env.DB_NAME || 'videoplayer',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || '',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch (err) {
    console.error('Health check failed:', err.message);
    res.status(500).json({ status: 'error', error: 'Database unavailable' });
  }
});

// GET /api/folders  -> List all folders with video counts
app.get('/api/folders', async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        f.id,
        f.name,
        f.slug,
        f.description,
        f.thumbnail_url,
        f.sort_order,
        f.created_at,
        COUNT(v.id) AS video_count,
        COALESCE(SUM(v.duration_seconds), 0) AS total_duration_seconds
      FROM folders f
      LEFT JOIN videos v ON v.folder_id = f.id
      GROUP BY f.id
      ORDER BY f.sort_order ASC, f.id ASC
    `);
    res.json({ folders: rows });
  } catch (err) {
    console.error('Failed to load folders:', err.message);
    res.status(500).json({ error: 'Failed to load folders' });
  }
});

// GET /api/folders/:id/videos  -> List videos in a folder
app.get('/api/folders/:id/videos', async (req, res) => {
  const folderId = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(folderId) || folderId <= 0) {
    return res.status(400).json({ error: 'Invalid folder id' });
  }

  try {
    const [folderRows] = await pool.query(
      'SELECT id, name, slug, description, thumbnail_url, sort_order, created_at FROM folders WHERE id = ?',
      [folderId]
    );
    if (folderRows.length === 0) {
      return res.status(404).json({ error: 'Folder not found' });
    }

    const [videoRows] = await pool.query(
      `SELECT id, folder_id, title, description, duration_seconds, thumbnail_url, hls_url, sort_order, created_at
       FROM videos
       WHERE folder_id = ?
       ORDER BY sort_order ASC, id ASC`,
      [folderId]
    );
    res.json({ folder: folderRows[0], videos: videoRows });
  } catch (err) {
    console.error('Failed to load videos:', err.message);
    res.status(500).json({ error: 'Failed to load videos' });
  }
});

// GET /api/videos/:id  -> Get a single video with folder metadata
app.get('/api/videos/:id', async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid video id' });
  }

  try {
    const [rows] = await pool.query(
      `SELECT
         v.id, v.folder_id, v.title, v.description, v.duration_seconds,
         v.thumbnail_url, v.hls_url, v.sort_order, v.created_at,
         f.name AS folder_name, f.slug AS folder_slug
       FROM videos v
       INNER JOIN folders f ON f.id = v.folder_id
       WHERE v.id = ?`,
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Video not found' });
    }
    res.json({ video: rows[0] });
  } catch (err) {
    console.error('Failed to load video:', err.message);
    res.status(500).json({ error: 'Failed to load video' });
  }
});

app.listen(PORT, () => {
  console.log(`Video Player API listening on http://localhost:${PORT}`);
});
