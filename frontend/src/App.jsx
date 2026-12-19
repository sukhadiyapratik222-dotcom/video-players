import React, { useEffect, useState } from 'react';
import { getDemoFolders, getDemoFolderVideos, getFolders, getFolderVideos } from './api.js';
import FolderGrid from './components/FolderGrid.jsx';
import VideoGrid from './components/VideoGrid.jsx';
import VideoPlayer from './components/VideoPlayer.jsx';

export default function App() {
  const [folders, setFolders] = useState([]);
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [videos, setVideos] = useState([]);
  const [activeVideo, setActiveVideo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [demoMode, setDemoMode] = useState(false);

  const loadFolders = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getFolders();
      setFolders(data);
      setDemoMode(false);
    } catch (err) {
      setError(err.message || 'Failed to connect to API.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFolders();
  }, []);

  const handleEnableDemo = () => {
    setError('');
    setDemoMode(true);
    setSelectedFolder(null);
    setActiveVideo(null);
    setVideos([]);
    setFolders(getDemoFolders());
  };

  const handleSelectFolder = async (folder) => {
    setLoading(true);
    setError('');
    setActiveVideo(null);

    try {
      if (demoMode) {
        const data = getDemoFolderVideos(folder.id);
        setSelectedFolder(data.folder || folder);
        setVideos(data.videos);
      } else {
        const data = await getFolderVideos(folder.id);
        setSelectedFolder(data.folder || folder);
        setVideos(data.videos || []);
      }
    } catch (err) {
      setError(err.message || 'Could not load folder videos.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoHome = () => {
    setSelectedFolder(null);
    setActiveVideo(null);
    setVideos([]);
    setError('');
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <button type="button" className="brand" onClick={handleGoHome}>
          <span className="brand-mark" aria-hidden="true">
            ▶
          </span>
          <span>StreamVault</span>
        </button>

        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <button
            type="button"
            className={!selectedFolder ? 'crumb current' : 'crumb'}
            onClick={handleGoHome}
          >
            Folders
          </button>
          {selectedFolder && (
            <>
              <span className="crumb-sep">/</span>
              <button
                type="button"
                className={!activeVideo ? 'crumb current' : 'crumb'}
                onClick={() => setActiveVideo(null)}
              >
                {selectedFolder.name}
              </button>
            </>
          )}
          {activeVideo && (
            <>
              <span className="crumb-sep">/</span>
              <span className="crumb current truncate">{activeVideo.title}</span>
            </>
          )}
        </nav>

        <div className="topbar-right">
          {demoMode ? (
            <span className="demo-badge">Demo Preview</span>
          ) : (
            <span className="live-badge">HLS Adaptive</span>
          )}
        </div>
      </header>

      <main className="main-content">
        {loading && (
          <div className="center-state">
            <div className="spinner" />
            <p>Loading library...</p>
          </div>
        )}

        {!loading && error && (
          <div className="error-card">
            <h2>Could not reach the backend API</h2>
            <p>{error}</p>
            <p className="hint">
              Make sure your PHP API (<code>public_html/api/</code>) or local Node server is
              running and MySQL credentials in <code>config.php</code> are correct.
            </p>
            <div className="error-actions">
              <button type="button" className="nav-btn primary" onClick={loadFolders}>
                Retry
              </button>
              <button type="button" className="nav-btn" onClick={handleEnableDemo}>
                Try Demo Preview (2 Folders × 10 Videos)
              </button>
            </div>
          </div>
        )}

        {!loading && !error && !selectedFolder && (
          <FolderGrid folders={folders} onSelectFolder={handleSelectFolder} />
        )}

        {!loading && !error && selectedFolder && !activeVideo && (
          <VideoGrid
            folder={selectedFolder}
            videos={videos}
            onSelectVideo={setActiveVideo}
            onBack={handleGoHome}
          />
        )}

        {!loading && !error && selectedFolder && activeVideo && (
          <VideoPlayer
            folder={selectedFolder}
            videos={videos}
            activeVideo={activeVideo}
            onSelectVideo={setActiveVideo}
            onBackToFolder={() => setActiveVideo(null)}
          />
        )}
      </main>
    </div>
  );
}
