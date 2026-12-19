import React, { useEffect, useState } from 'react';
import {
  clearAuthSession,
  getAuthSession,
  getDemoFolders,
  getDemoFolderVideos,
  getFolders,
  getFolderVideos,
  verifyAdminSession,
} from './api.js';
import FolderGrid from './components/FolderGrid.jsx';
import VideoGrid from './components/VideoGrid.jsx';
import VideoPlayer from './components/VideoPlayer.jsx';
import LoginPage from './components/LoginPage.jsx';
import AdminPage from './components/AdminPage.jsx';

function getRoutePath() {
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/admin') return '/admin';
  if (path === '/login') return '/login';
  return '/';
}

export default function App() {
  const [route, setRoute] = useState(getRoutePath);
  const [session, setSession] = useState(() => getAuthSession());
  const [checkingAuth, setCheckingAuth] = useState(false);

  const [folders, setFolders] = useState([]);
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [videos, setVideos] = useState([]);
  const [activeVideo, setActiveVideo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [demoMode, setDemoMode] = useState(false);

  const navigate = (path) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(path);
  };

  useEffect(() => {
    const onPopState = () => setRoute(getRoutePath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Verify 24-hour token on the server whenever opening /admin
  useEffect(() => {
    if (route !== '/admin') return;
    const local = getAuthSession();
    if (!local) {
      setSession(null);
      navigate('/login');
      return;
    }
    let active = true;
    setCheckingAuth(true);
    verifyAdminSession()
      .then((verified) => {
        if (!active) return;
        if (verified) {
          setSession(verified);
        } else {
          setSession(null);
          navigate('/login');
        }
      })
      .catch(() => {
        if (!active) return;
        clearAuthSession();
        setSession(null);
        navigate('/login');
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, [route]);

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
    if (route === '/') {
      loadFolders();
    }
  }, [route]);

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
    navigate('/');
  };

  const handleLoginSuccess = (data) => {
    setSession({
      token: data.token,
      expiresAt: data.expires_at,
      user: data.user,
    });
    navigate('/admin');
  };

  const handleSessionExpired = () => {
    clearAuthSession();
    setSession(null);
    navigate('/login');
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
          {route === '/' && (
            <>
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
            </>
          )}
          {route === '/login' && <span className="crumb current">Admin Login</span>}
          {route === '/admin' && <span className="crumb current">Admin Panel</span>}
        </nav>

        <div className="topbar-right">
          {demoMode ? (
            <span className="demo-badge">Demo Preview</span>
          ) : (
            <span className="live-badge">HLS Adaptive</span>
          )}
          {route === '/' && (
            <button
              type="button"
              className="admin-link-btn"
              onClick={() => navigate(getAuthSession() ? '/admin' : '/login')}
            >
              Admin
            </button>
          )}
        </div>
      </header>

      <main className="main-content">
        {route === '/login' && (
          <LoginPage onSuccess={handleLoginSuccess} onBackHome={handleGoHome} />
        )}

        {route === '/admin' &&
          (checkingAuth || !session ? (
            <div className="center-state">
              <div className="spinner" />
              <p>Verifying 24-hour admin session...</p>
            </div>
          ) : (
            <AdminPage
              session={session}
              onSessionExpired={handleSessionExpired}
              onLogout={handleSessionExpired}
              onBackHome={handleGoHome}
            />
          ))}

        {route === '/' && loading && (
          <div className="center-state">
            <div className="spinner" />
            <p>Loading library...</p>
          </div>
        )}

        {route === '/' && !loading && error && (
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

        {route === '/' && !loading && !error && !selectedFolder && (
          <FolderGrid folders={folders} onSelectFolder={handleSelectFolder} />
        )}

        {route === '/' && !loading && !error && selectedFolder && !activeVideo && (
          <VideoGrid
            folder={selectedFolder}
            videos={videos}
            onSelectVideo={setActiveVideo}
            onBack={handleGoHome}
          />
        )}

        {route === '/' && !loading && !error && selectedFolder && activeVideo && (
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
