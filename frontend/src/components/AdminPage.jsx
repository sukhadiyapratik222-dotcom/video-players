import React, { useEffect, useMemo, useState } from 'react';
import {
  createAdminFolder,
  deleteAdminFolder,
  deleteAdminVideo,
  formatDuration,
  getAllVideos,
  getFolders,
  logoutAdmin,
  updateAdminVideo,
  uploadAdminVideo,
} from '../api.js';

function formatTimeLeft(expiresAt) {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return 'Expired';
  const totalSec = Math.floor(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  return `${hrs}h ${String(mins).padStart(2, '0')}m left`;
}

function formatMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AdminPage({ session, onSessionExpired, onLogout, onBackHome }) {
  const [folders, setFolders] = useState([]);
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterFolderId, setFilterFolderId] = useState('all');
  const [timeLeft, setTimeLeft] = useState(() => formatTimeLeft(session.expiresAt));

  // Add Folder state
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [folderBusy, setFolderBusy] = useState(false);

  // Add Video state
  const [folderId, setFolderId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationSeconds, setDurationSeconds] = useState('');
  const [folderSlug, setFolderSlug] = useState('');
  const [uploadType, setUploadType] = useState('zip'); // zip | mp4 | url
  const [selectedFile, setSelectedFile] = useState(null);
  const [hlsUrl, setHlsUrl] = useState('');
  const [thumbUrl, setThumbUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(null);

  // Edit state
  const [editing, setEditing] = useState(null);

  // Feedback messages
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleAuthError = (err) => {
    if (err && err.status === 401) {
      onSessionExpired();
      return true;
    }
    return false;
  };

  const refreshData = async () => {
    setLoading(true);
    try {
      const [fList, vList] = await Promise.all([getFolders(), getAllVideos()]);
      setFolders(fList);
      setVideos(vList);
      setFolderId((prev) => prev || (fList[0] ? String(fList[0].id) : ''));
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || 'Could not load folders and videos.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  // Live 24-hour countdown timer
  useEffect(() => {
    const id = setInterval(() => {
      const left = formatTimeLeft(session.expiresAt);
      setTimeLeft(left);
      if (left === 'Expired') {
        clearInterval(id);
        onSessionExpired();
      }
    }, 30000);
    return () => clearInterval(id);
  }, [session.expiresAt, onSessionExpired]);

  // Auto-read duration when choosing a raw .mp4 file
  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    if (file && uploadType === 'mp4') {
      const tempVideo = document.createElement('video');
      tempVideo.preload = 'metadata';
      const objectUrl = URL.createObjectURL(file);
      tempVideo.onloadedmetadata = () => {
        if (Number.isFinite(tempVideo.duration)) {
          setDurationSeconds(String(Math.round(tempVideo.duration)));
        }
        URL.revokeObjectURL(objectUrl);
      };
      tempVideo.onerror = () => URL.revokeObjectURL(objectUrl);
      tempVideo.src = objectUrl;
    }
  };

  const handleCreateFolder = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (!newFolderName.trim()) return;
    setFolderBusy(true);
    try {
      const res = await createAdminFolder({
        name: newFolderName.trim(),
        description: newFolderDesc.trim(),
      });
      setNewFolderName('');
      setNewFolderDesc('');
      setMessage(`Folder "${res.folder.name}" created!`);
      await refreshData();
      setFolderId(String(res.folder.id));
    } catch (err) {
      if (!handleAuthError(err)) setError(err.message);
    } finally {
      setFolderBusy(false);
    }
  };

  const handleDeleteFolder = async (folder) => {
    if (
      !window.confirm(
        `Delete "${folder.name}" and its ${folder.video_count} video entries from MySQL?`
      )
    ) {
      return;
    }
    setError('');
    setMessage('');
    try {
      await deleteAdminFolder(folder.id);
      setMessage(`Deleted folder "${folder.name}".`);
      await refreshData();
    } catch (err) {
      if (!handleAuthError(err)) setError(err.message);
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setProgress(null);

    if (!folderId) {
      setError('Please select a folder first.');
      return;
    }
    if (!title.trim()) {
      setError('Please enter a video title.');
      return;
    }
    if ((uploadType === 'zip' || uploadType === 'mp4') && !selectedFile) {
      setError(
        uploadType === 'zip'
          ? 'Please choose an HLS .zip file to upload.'
          : 'Please choose an .mp4 video file to upload.'
      );
      return;
    }
    if (uploadType === 'url' && !hlsUrl.trim()) {
      setError('Please enter the master.m3u8 or .mp4 URL.');
      return;
    }

    const fd = new FormData();
    fd.append('folder_id', folderId);
    fd.append('title', title.trim());
    fd.append('description', description.trim());
    fd.append('duration_seconds', String(Math.max(0, Number(durationSeconds) || 0)));
    fd.append('upload_type', uploadType);
    if (folderSlug.trim()) fd.append('folder_name', folderSlug.trim());
    if (thumbUrl.trim()) fd.append('thumbnail_url', thumbUrl.trim());

    if (uploadType === 'url') {
      fd.append('hls_url', hlsUrl.trim());
    } else if (selectedFile) {
      fd.append('file', selectedFile);
    }

    setUploading(true);
    try {
      const res = await uploadAdminVideo(fd, (p) => setProgress(p));
      setMessage(
        `Video "${res.video.title}" added to folder! URL: ${res.video.hls_url}`
      );
      setTitle('');
      setDescription('');
      setDurationSeconds('');
      setFolderSlug('');
      setSelectedFile(null);
      setHlsUrl('');
      setThumbUrl('');
      setProgress(null);
      const inputEl = document.getElementById('admin-file-input');
      if (inputEl) inputEl.value = '';
      await refreshData();
    } catch (err) {
      if (!handleAuthError(err)) setError(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setError('');
    setMessage('');
    try {
      await updateAdminVideo(editing);
      setMessage(`Updated "${editing.title}".`);
      setEditing(null);
      await refreshData();
    } catch (err) {
      if (!handleAuthError(err)) setError(err.message);
    }
  };

  const handleDeleteVideo = async (video) => {
    if (!window.confirm(`Remove "${video.title}" from the video list?`)) return;
    setError('');
    setMessage('');
    try {
      await deleteAdminVideo(video.id);
      setMessage(`Removed "${video.title}".`);
      await refreshData();
    } catch (err) {
      if (!handleAuthError(err)) setError(err.message);
    }
  };

  const handleLogoutClick = async () => {
    await logoutAdmin();
    onLogout();
  };

  const filteredVideos = useMemo(() => {
    if (filterFolderId === 'all') return videos;
    return videos.filter((v) => String(v.folder_id) === String(filterFolderId));
  }, [videos, filterFolderId]);

  const folderNameMap = useMemo(() => {
    const map = {};
    folders.forEach((f) => {
      map[f.id] = f.name;
    });
    return map;
  }, [folders]);

  return (
    <section className="section admin-section">
      <div className="admin-header">
        <div>
          <h1>Admin Dashboard</h1>
          <p className="subtitle">
            Signed in as <strong>{session.user?.username || 'admin'}</strong> · Manage folders,
            upload videos, and update titles shown to users.
          </p>
        </div>

        <div className="admin-header-actions">
          <span className="status-pill accent" title="24-hour token limit">
            <span className="status-dot" />
            {timeLeft}
          </span>
          <button type="button" className="nav-btn" onClick={onBackHome}>
            View Site
          </button>
          <button type="button" className="nav-btn danger" onClick={handleLogoutClick}>
            Logout
          </button>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}
      {message && <div className="alert success">{message}</div>}

      <div className="admin-grid">
        {/* Upload / Add Video Card */}
        <div className="admin-card span-2">
          <h2>Add / Upload Video</h2>
          <div className="info-note">
            <strong>Hostinger Shared Hosting note:</strong> Server-side FFmpeg (<code>exec</code>)
            is disabled on Shared Hosting. For fast chunked HLS playback, convert on your PC with{' '}
            <code>convert-to-hls.ps1</code>, zip the output folder, and upload the{' '}
            <strong>.zip</strong> below (auto-extracted, up to 2 GB). Or upload a raw{' '}
            <strong>.mp4</strong> directly.
          </div>

          <form onSubmit={handleUploadSubmit} className="admin-form">
            <div className="form-row">
              <div className="field">
                <label htmlFor="video-folder">1. Select Folder</label>
                <select
                  id="video-folder"
                  value={folderId}
                  onChange={(e) => setFolderId(e.target.value)}
                  required
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.video_count} videos)
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="video-title">2. Video Title (shown to users)</label>
                <input
                  id="video-title"
                  type="text"
                  placeholder="e.g. 02 - Load Balancing Basics"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="video-desc">Description</label>
                <input
                  id="video-desc"
                  type="text"
                  placeholder="Short lesson summary"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="field small">
                <label htmlFor="video-dur">Duration (sec)</label>
                <input
                  id="video-dur"
                  type="number"
                  min="0"
                  placeholder="e.g. 1800"
                  value={durationSeconds}
                  onChange={(e) => setDurationSeconds(e.target.value)}
                />
              </div>
            </div>

            <div className="upload-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                className={uploadType === 'zip' ? 'tab active' : 'tab'}
                onClick={() => {
                  setUploadType('zip');
                  setSelectedFile(null);
                }}
              >
                HLS Chunks (.zip)
              </button>
              <button
                type="button"
                role="tab"
                className={uploadType === 'mp4' ? 'tab active' : 'tab'}
                onClick={() => {
                  setUploadType('mp4');
                  setSelectedFile(null);
                }}
              >
                Direct Video (.mp4)
              </button>
              <button
                type="button"
                role="tab"
                className={uploadType === 'url' ? 'tab active' : 'tab'}
                onClick={() => setUploadType('url')}
              >
                Link Uploaded Path
              </button>
            </div>

            {uploadType !== 'url' ? (
              <div className="form-row">
                <div className="field">
                  <label htmlFor="admin-file-input">
                    {uploadType === 'zip'
                      ? 'Choose zipped HLS folder (must contain master.m3u8 + seg_*.ts)'
                      : 'Choose .mp4 video file'}
                  </label>
                  <input
                    id="admin-file-input"
                    type="file"
                    accept={uploadType === 'zip' ? '.zip' : '.mp4,video/mp4'}
                    onChange={handleFileChange}
                    required
                  />
                </div>
                <div className="field small">
                  <label htmlFor="video-slug">Folder Name (optional)</label>
                  <input
                    id="video-slug"
                    type="text"
                    placeholder="e.g. video-02"
                    value={folderSlug}
                    onChange={(e) => setFolderSlug(e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div className="form-row">
                <div className="field">
                  <label htmlFor="video-hls-url">Existing HLS / MP4 URL</label>
                  <input
                    id="video-hls-url"
                    type="text"
                    placeholder="/videos/folder-1/video-02/master.m3u8"
                    value={hlsUrl}
                    onChange={(e) => setHlsUrl(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="video-thumb-url">Thumbnail URL (optional)</label>
                  <input
                    id="video-thumb-url"
                    type="text"
                    placeholder="/videos/folder-1/video-02/thumb.jpg"
                    value={thumbUrl}
                    onChange={(e) => setThumbUrl(e.target.value)}
                  />
                </div>
              </div>
            )}

            {progress && (
              <div className="upload-progress">
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${progress.percent}%` }} />
                </div>
                <span>
                  {progress.percent}% ({formatMB(progress.loaded)} / {formatMB(progress.total)})
                  {progress.percent === 100 ? ' — saving on server...' : ''}
                </span>
              </div>
            )}

            <button type="submit" className="nav-btn primary" disabled={uploading}>
              {uploading ? 'Uploading...' : 'Save & Publish Video'}
            </button>
          </form>
        </div>

        {/* Folder Manager Card */}
        <div className="admin-card">
          <h2>Folders ({folders.length})</h2>
          <form onSubmit={handleCreateFolder} className="admin-form compact">
            <div className="field">
              <label htmlFor="new-folder-name">New Folder Name</label>
              <input
                id="new-folder-name"
                type="text"
                placeholder="e.g. Folder 3 - Projects"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="new-folder-desc">Description</label>
              <input
                id="new-folder-desc"
                type="text"
                placeholder="Optional description"
                value={newFolderDesc}
                onChange={(e) => setNewFolderDesc(e.target.value)}
              />
            </div>
            <button type="submit" className="nav-btn primary" disabled={folderBusy}>
              {folderBusy ? 'Creating...' : '+ Add Folder'}
            </button>
          </form>

          <div className="folder-list-mini">
            {folders.map((f) => (
              <div key={f.id} className="folder-list-row">
                <div>
                  <strong>{f.name}</strong>
                  <span>{f.video_count} videos</span>
                </div>
                <button
                  type="button"
                  className="mini-btn danger"
                  onClick={() => handleDeleteFolder(f)}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Manage Existing Videos */}
      <div className="admin-card" style={{ marginTop: '1.35rem' }}>
        <div className="table-header">
          <h2>Videos ({filteredVideos.length})</h2>
          <select
            className="search-input"
            value={filterFolderId}
            onChange={(e) => setFilterFolderId(e.target.value)}
          >
            <option value="all">All Folders ({videos.length})</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.video_count})
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p className="subtitle">Loading videos...</p>
        ) : (
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Title</th>
                  <th>Folder</th>
                  <th>Duration</th>
                  <th>Stream Path</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredVideos.map((v) => (
                  <tr key={v.id}>
                    <td>{v.id}</td>
                    <td>
                      <strong>{v.title}</strong>
                    </td>
                    <td>{folderNameMap[v.folder_id] || `Folder ${v.folder_id}`}</td>
                    <td>{formatDuration(v.duration_seconds)}</td>
                    <td className="mono-cell">{v.hls_url}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() => setEditing({ ...v, thumbnail_url: v.thumbnail_url || '' })}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="mini-btn danger"
                          onClick={() => handleDeleteVideo(v)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Video Modal */}
      {editing && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <h2>Edit Video #{editing.id}</h2>
            <form onSubmit={handleSaveEdit} className="admin-form">
              <div className="field">
                <label>Folder</label>
                <select
                  value={editing.folder_id}
                  onChange={(e) => setEditing({ ...editing, folder_id: Number(e.target.value) })}
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Title</label>
                <input
                  type="text"
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label>Description</label>
                <input
                  type="text"
                  value={editing.description || ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Duration (seconds)</label>
                <input
                  type="number"
                  min="0"
                  value={editing.duration_seconds}
                  onChange={(e) =>
                    setEditing({ ...editing, duration_seconds: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div className="field">
                <label>Stream URL (master.m3u8 or .mp4)</label>
                <input
                  type="text"
                  value={editing.hls_url}
                  onChange={(e) => setEditing({ ...editing, hls_url: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label>Thumbnail URL</label>
                <input
                  type="text"
                  value={editing.thumbnail_url || ''}
                  onChange={(e) => setEditing({ ...editing, thumbnail_url: e.target.value })}
                />
              </div>
              <div className="row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="nav-btn" onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button type="submit" className="nav-btn primary">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
