import React, { useCallback, useEffect, useState } from 'react';
import { getFolders, getFolderVideos, sanitizeReturnTo } from './api.js';
import { AuthProvider, useAuth } from './AuthContext.jsx';
import FolderGrid from './components/FolderGrid.jsx';
import VideoGrid from './components/VideoGrid.jsx';
import VideoPlayer from './components/VideoPlayer.jsx';
import LoginPage from './components/LoginPage.jsx';
import RegisterPage from './components/RegisterPage.jsx';
import AdminPage from './components/AdminPage.jsx';

function getRoutePath() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/admin' || path.startsWith('/admin/')) return '/admin';
  if (path === '/login') return '/login';
  if (path === '/register') return '/register';
  return '/';
}

function getReturnToFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return sanitizeReturnTo(params.get('returnTo') || '/');
}

function AppShell({ route, navigate }) {
  const { user, loading: authLoading, isAdmin, logout } = useAuth();

  const [folders, setFolders] = useState([]);
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [videos, setVideos] = useState([]);
  const [activeVideo, setActiveVideo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Redirect unauthenticated users away from protected routes
  useEffect(() => {
    if (authLoading) return;
    const isProtected = route === '/' || route === '/admin';
    if (isProtected && !user) {
      const current = `${window.location.pathname}${window.location.search}`;
      const safe = sanitizeReturnTo(current);
      const target = safe !== '/' ? `/login?returnTo=${encodeURIComponent(safe)}` : '/login';
      navigate(target, true);
    }
  }, [authLoading, route, user, navigate]);

  const loadFolders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getFolders();
      setFolders(data);
    } catch (err) {
      if (err.status !== 401) {
        setError(err.message || 'Failed to load video library.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user && route === '/') {
      loadFolders();
    }
  }, [authLoading, user, route, loadFolders]);

  const handleSelectFolder = async (folder) => {
    setLoading(true);
    setError('');
    setActiveVideo(null);
    try {
      const data = await getFolderVideos(folder.id);
      setSelectedFolder(data.folder || folder);
      setVideos(data.videos || []);
    } catch (err) {
      if (err.status !== 401) {
        setError(err.message || 'Could not load folder videos.');
      }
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

  const handleAuthSuccess = (loggedInUser) => {
    const returnTo = getReturnToFromUrl();
    if (returnTo.startsWith('/admin') && loggedInUser?.role !== 'admin') {
      navigate('/');
      return;
    }
    navigate(returnTo);
  };

  const handleLogout = async () => {
    await logout();
    setFolders([]);
    setSelectedFolder(null);
    setVideos([]);
    setActiveVideo(null);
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
          {route === '/' && user && (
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
          {route === '/login' && <span className="crumb current">Sign In</span>}
          {route === '/register' && <span className="crumb current">Create Account</span>}
          {route === '/admin' && <span className="crumb current">Admin Panel</span>}
        </nav>

        <div className="topbar-right">
          {user && (
            <>
              <span className="user-pill" title={user.email}>
                {user.name}
              </span>
              {isAdmin && route !== '/admin' && (
                <button type="button" className="admin-link-btn" onClick={() => navigate('/admin')}>
                  Admin
                </button>
              )}
              <button type="button" className="admin-link-btn" onClick={handleLogout}>
                Logout
              </button>
            </>
          )}
          {!user && !authLoading && route !== '/login' && (
            <button type="button" className="admin-link-btn" onClick={() => navigate('/login')}>
              Sign In
            </button>
          )}
        </div>
      </header>

      <main className="main-content">
        {authLoading && (
          <div className="center-state">
            <div className="spinner" />
            <p>Checking session...</p>
          </div>
        )}

        {!authLoading && route === '/login' && (
          <LoginPage
            onSuccess={handleAuthSuccess}
            onGoRegister={() => navigate('/register')}
          />
        )}

        {!authLoading && route === '/register' && (
          <RegisterPage
            onSuccess={handleAuthSuccess}
            onGoLogin={() => navigate('/login')}
          />
        )}

        {!authLoading && route === '/admin' && user && !isAdmin && (
          <div className="error-card">
            <h2>Access Denied (403)</h2>
            <p>You do not have admin permission to view this page.</p>
            <div className="error-actions">
              <button type="button" className="nav-btn primary" onClick={handleGoHome}>
                Back to Videos
              </button>
            </div>
          </div>
        )}

        {!authLoading && route === '/admin' && user && isAdmin && (
          <AdminPage onBackHome={handleGoHome} />
        )}

        {!authLoading && route === '/' && user && loading && (
          <div className="center-state">
            <div className="spinner" />
            <p>Loading library...</p>
          </div>
        )}

        {!authLoading && route === '/' && user && !loading && error && (
          <div className="error-card">
            <h2>Could not load library</h2>
            <p>{error}</p>
            <div className="error-actions">
              <button type="button" className="nav-btn primary" onClick={loadFolders}>
                Retry
              </button>
            </div>
          </div>
        )}

        {!authLoading && route === '/' && user && !loading && !error && !selectedFolder && (
          <FolderGrid folders={folders} onSelectFolder={handleSelectFolder} />
        )}

        {!authLoading &&
          route === '/' &&
          user &&
          !loading &&
          !error &&
          selectedFolder &&
          !activeVideo && (
            <VideoGrid
              folder={selectedFolder}
              videos={videos}
              onSelectVideo={setActiveVideo}
              onBack={handleGoHome}
            />
          )}

        {!authLoading &&
          route === '/' &&
          user &&
          !loading &&
          !error &&
          selectedFolder &&
          activeVideo && (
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

export default function App() {
  const [route, setRoute] = useState(getRoutePath);

  const navigate = useCallback((path, replace = false) => {
    if (window.location.pathname + window.location.search !== path) {
      if (replace) {
        window.history.replaceState({}, '', path);
      } else {
        window.history.pushState({}, '', path);
      }
    }
    setRoute(getRoutePath());
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(getRoutePath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleUnauthorized = useCallback(() => {
    const current = `${window.location.pathname}${window.location.search}`;
    const safe = sanitizeReturnTo(current);
    const target =
      safe !== '/' && safe !== '/login' && safe !== '/register'
        ? `/login?returnTo=${encodeURIComponent(safe)}`
        : '/login';
    navigate(target, true);
  }, [navigate]);

  return (
    <AuthProvider onUnauthorized={handleUnauthorized}>
      <AppShell route={route} navigate={navigate} />
    </AuthProvider>
  );
}
