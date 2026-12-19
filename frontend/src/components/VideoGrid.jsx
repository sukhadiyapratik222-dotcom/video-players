import React, { useMemo, useState } from 'react';
import { formatDuration, resolveMediaUrl } from '../api.js';

export default function VideoGrid({ folder, videos, onSelectVideo, onBack }) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return videos;
    return videos.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        (v.description && v.description.toLowerCase().includes(q))
    );
  }, [videos, query]);

  return (
    <section className="section">
      <button type="button" className="back-btn" onClick={onBack}>
        ← Back to Folders
      </button>

      <div className="section-header">
        <div>
          <h1>{folder.name}</h1>
          <p className="subtitle">
            {folder.description || 'Adaptive HLS streaming — quality adjusts automatically.'}
          </p>
        </div>

        <div className="toolbar">
          <input
            type="search"
            className="search-input"
            placeholder="Search videos..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search videos in folder"
          />
          <span className="pill">{videos.length} Videos</span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <h2>No matching videos</h2>
          <p>Try clearing your search filter.</p>
        </div>
      ) : (
        <div className="video-grid">
          {filtered.map((video, idx) => {
            const thumb = resolveMediaUrl(video.thumbnail_url);
            return (
              <button
                key={video.id}
                type="button"
                className="video-card"
                onClick={() => onSelectVideo(video)}
              >
                <div className={`video-thumb gradient-${((idx + folder.id) % 4) + 1}`}>
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={video.title}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : null}
                  <div className="play-overlay" aria-hidden="true">
                    <span className="play-circle">▶</span>
                  </div>
                  <span className="index-badge">#{String(idx + 1).padStart(2, '0')}</span>
                  {video.duration_seconds > 0 && (
                    <span className="duration-badge">
                      {formatDuration(video.duration_seconds)}
                    </span>
                  )}
                </div>

                <div className="video-body">
                  <h3>{video.title}</h3>
                  {video.description && <p>{video.description}</p>}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
