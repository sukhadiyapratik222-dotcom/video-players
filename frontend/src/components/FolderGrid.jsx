import React from 'react';
import { formatTotalDuration, resolveMediaUrl } from '../api.js';

export default function FolderGrid({ folders, onSelectFolder }) {
  if (!folders.length) {
    return (
      <div className="empty-state">
        <h2>No folders found</h2>
        <p>Import <code>database/schema.sql</code> into MySQL to create your folders.</p>
      </div>
    );
  }

  return (
    <section className="section">
      <div className="section-header">
        <div>
          <h1>Video Folders</h1>
          <p className="subtitle">Choose a folder to browse and stream its videos in adaptive HD.</p>
        </div>
        <span className="pill">{folders.length} Folders</span>
      </div>

      <div className="folder-grid">
        {folders.map((folder, index) => {
          const thumb = resolveMediaUrl(folder.thumbnail_url);
          return (
            <button
              key={folder.id}
              type="button"
              className="folder-card"
              onClick={() => onSelectFolder(folder)}
            >
              <div className={`folder-cover gradient-${(index % 4) + 1}`}>
                {thumb ? (
                  <img
                    src={thumb}
                    alt={folder.name}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : null}
                <div className="folder-icon" aria-hidden="true">
                  <svg width="36" height="36" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <path d="M10 11.5v4l3.5-2-3.5-2Z" fill="currentColor" />
                  </svg>
                </div>
                <span className="count-badge">{folder.video_count} videos</span>
              </div>

              <div className="folder-body">
                <h2>{folder.name}</h2>
                {folder.description && <p>{folder.description}</p>}
                <div className="folder-meta">
                  <span>{folder.video_count} lessons</span>
                  {folder.total_duration_seconds > 0 && (
                    <>
                      <span className="dot" />
                      <span>{formatTotalDuration(folder.total_duration_seconds)}</span>
                    </>
                  )}
                  <span className="open-link">Open →</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
