-- ============================================================
-- StreamVault Video Player - MySQL Schema (Hostinger Ready)
-- NOTE: Store ONLY metadata & HLS playlist URLs in MySQL.
-- Upload actual video chunk folders (.m3u8 + .ts) to
-- public_html/videos/ (or Cloudflare R2 / Bunny Stream).
-- ============================================================

CREATE TABLE IF NOT EXISTS folders (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  description VARCHAR(255) DEFAULT '',
  thumbnail_url VARCHAR(500) DEFAULT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS videos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  folder_id INT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT DEFAULT NULL,
  duration_seconds INT UNSIGNED NOT NULL DEFAULT 0,
  thumbnail_url VARCHAR(500) DEFAULT NULL,
  hls_url VARCHAR(500) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_videos_folder
    FOREIGN KEY (folder_id) REFERENCES folders(id)
    ON DELETE CASCADE,
  INDEX idx_videos_folder_sort (folder_id, sort_order, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Sample Data: 2 Folders x 10 Videos = 20 Videos
-- Replace hls_url and thumbnail_url with your actual uploaded
-- paths (or CDN / Cloudflare R2 URLs).
-- ------------------------------------------------------------

INSERT INTO folders (id, name, slug, description, thumbnail_url, sort_order) VALUES
(1, 'Folder 1 - Basics', 'folder-1-basics', 'First 10 videos covering core fundamentals.', '/videos/folder-1/thumb.jpg', 1),
(2, 'Folder 2 - Advanced', 'folder-2-advanced', 'Next 10 videos covering advanced lessons.', '/videos/folder-2/thumb.jpg', 2)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  description = VALUES(description);

INSERT INTO videos (folder_id, title, description, duration_seconds, thumbnail_url, hls_url, sort_order) VALUES
-- Folder 1 (10 videos)
(1, 'Video 01 - Introduction',      'Lesson 1 in Folder 1.',  185, '/videos/folder-1/video-01/thumb.jpg', '/videos/folder-1/video-01/master.m3u8', 1),
(1, 'Video 02 - Getting Started',   'Lesson 2 in Folder 1.',  240, '/videos/folder-1/video-02/thumb.jpg', '/videos/folder-1/video-02/master.m3u8', 2),
(1, 'Video 03 - Core Concepts',     'Lesson 3 in Folder 1.',  312, '/videos/folder-1/video-03/thumb.jpg', '/videos/folder-1/video-03/master.m3u8', 3),
(1, 'Video 04 - First Walkthrough', 'Lesson 4 in Folder 1.',  275, '/videos/folder-1/video-04/thumb.jpg', '/videos/folder-1/video-04/master.m3u8', 4),
(1, 'Video 05 - Key Techniques',    'Lesson 5 in Folder 1.',  360, '/videos/folder-1/video-05/thumb.jpg', '/videos/folder-1/video-05/master.m3u8', 5),
(1, 'Video 06 - Practical Demo',    'Lesson 6 in Folder 1.',  420, '/videos/folder-1/video-06/thumb.jpg', '/videos/folder-1/video-06/master.m3u8', 6),
(1, 'Video 07 - Common Mistakes',   'Lesson 7 in Folder 1.',  295, '/videos/folder-1/video-07/thumb.jpg', '/videos/folder-1/video-07/master.m3u8', 7),
(1, 'Video 08 - Tips & Shortcuts',  'Lesson 8 in Folder 1.',  215, '/videos/folder-1/video-08/thumb.jpg', '/videos/folder-1/video-08/master.m3u8', 8),
(1, 'Video 09 - Mini Project',      'Lesson 9 in Folder 1.',  480, '/videos/folder-1/video-09/thumb.jpg', '/videos/folder-1/video-09/master.m3u8', 9),
(1, 'Video 10 - Folder 1 Summary',  'Lesson 10 in Folder 1.', 198, '/videos/folder-1/video-10/thumb.jpg', '/videos/folder-1/video-10/master.m3u8', 10),

-- Folder 2 (10 videos)
(2, 'Video 11 - Advanced Setup',    'Lesson 1 in Folder 2.',  260, '/videos/folder-2/video-11/thumb.jpg', '/videos/folder-2/video-11/master.m3u8', 1),
(2, 'Video 12 - Deep Dive Part 1',  'Lesson 2 in Folder 2.',  390, '/videos/folder-2/video-12/thumb.jpg', '/videos/folder-2/video-12/master.m3u8', 2),
(2, 'Video 13 - Deep Dive Part 2',  'Lesson 3 in Folder 2.',  410, '/videos/folder-2/video-13/thumb.jpg', '/videos/folder-2/video-13/master.m3u8', 3),
(2, 'Video 14 - Performance Tips',  'Lesson 4 in Folder 2.',  345, '/videos/folder-2/video-14/thumb.jpg', '/videos/folder-2/video-14/master.m3u8', 4),
(2, 'Video 15 - Scaling Patterns',  'Lesson 5 in Folder 2.',  380, '/videos/folder-2/video-15/thumb.jpg', '/videos/folder-2/video-15/master.m3u8', 5),
(2, 'Video 16 - Error Handling',    'Lesson 6 in Folder 2.',  290, '/videos/folder-2/video-16/thumb.jpg', '/videos/folder-2/video-16/master.m3u8', 6),
(2, 'Video 17 - Security Basics',   'Lesson 7 in Folder 2.',  325, '/videos/folder-2/video-17/thumb.jpg', '/videos/folder-2/video-17/master.m3u8', 7),
(2, 'Video 18 - Real World Case',   'Lesson 8 in Folder 2.',  510, '/videos/folder-2/video-18/thumb.jpg', '/videos/folder-2/video-18/master.m3u8', 8),
(2, 'Video 19 - Live Debugging',    'Lesson 9 in Folder 2.',  445, '/videos/folder-2/video-19/thumb.jpg', '/videos/folder-2/video-19/master.m3u8', 9),
(2, 'Video 20 - Final Wrap-Up',     'Lesson 10 in Folder 2.', 230, '/videos/folder-2/video-20/thumb.jpg', '/videos/folder-2/video-20/master.m3u8', 10);
