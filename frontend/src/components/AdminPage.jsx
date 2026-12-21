import React, { useEffect, useMemo, useState } from 'react';
import {
  createAdminFolder,
  createAdminVideo,
  deleteAdminFolder,
  deleteAdminVideo,
  formatDuration,
  getAdminFolders,
  getAdminUsers,
  getAdminVideos,
  reorderAdminFolders,
  reorderAdminVideos,
  updateAdminFolder,
  updateAdminUser,
  updateAdminVideo,
} from '../api.js';
import { useAuth } from '../AuthContext.jsx';

function moveItem(list, index, delta) {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const copy = list.slice();
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  return copy;
}

export default function AdminPage({ onBackHome }) {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState('videos'); // videos | folders | users
  const [folders, setFolders] = useState([]);
  const [videos, setVideos] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterFolderId, setFilterFolderId] = useState('all');

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Folder form
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [newFolderThumb, setNewFolderThumb] = useState('');
  const [newFolderPub, setNewFolderPub] = useState(true);
  const [editingFolder, setEditingFolder] = useState(null);

  // Video form (path/URL only; FTP upload)
  const [vFolderId, setVFolderId] = useState('');
  const [vTitle, setVTitle] = useState('');
  const [vDesc, setVDesc] = useState('');
  const [vDuration, setVDuration] = useState('');
  const [vHlsUrl, setVHlsUrl] = useState('');
  const [vThumbUrl, setVThumbUrl] = useState('');
  const [vPub, setVPub] = useState(true);
  const [editingVideo, setEditingVideo] = useState(null);

  // User password reset modal
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPassword, setResetPassword] = useState('');

  const refreshAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [fList, vList, uList] = await Promise.all([
        getAdminFolders(),
        getAdminVideos(),
        getAdminUsers(),
      ]);
      setFolders(fList);
      setVideos(vList);
      setUsers(uList);
      setVFolderId((prev) => prev || (fList[0] ? String(fList[0].id) : ''));
    } catch (err) {
      setError(err.message || 'Could not load admin data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshAll();
  }, []);

  const flash = (msg) => {
    setError('');
    setMessage(msg);
  };

  const folderNameMap = useMemo(() => {
    const map = {};
    folders.forEach((f) => {
      map[f.id] = f.name;
    });
    return map;
  }, [folders]);

  const filteredVideos = useMemo(() => {
    if (filterFolderId === 'all') return videos;
    return videos.filter((v) => String(v.folder_id) === String(filterFolderId));
  }, [videos, filterFolderId]);

  // ---------- Folders ----------
  const handleCreateFolder = async (e) => {
    e.preventDefault();
    try {
      const res = await createAdminFolder({
        name: newFolderName.trim(),
        description: newFolderDesc.trim(),
        thumbnail_url: newFolderThumb.trim(),
        is_published: newFolderPub,
      });
      setNewFolderName('');
      setNewFolderDesc('');
      setNewFolderThumb('');
      setNewFolderPub(true);
      flash(`Created folder "${res.folder.name}".`);
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveFolder = async (e) => {
    e.preventDefault();
    if (!editingFolder) return;
    try {
      await updateAdminFolder(editingFolder);
      setEditingFolder(null);
      flash('Folder updated.');
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteFolder = async (folder) => {
    if (!window.confirm(`Delete "${folder.name}" and its ${folder.video_count} videos?`)) return;
    try {
      await deleteAdminFolder(folder.id);
      flash(`Deleted folder "${folder.name}".`);
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReorderFolder = async (index, delta) => {
    const next = moveItem(folders, index, delta);
    if (next === folders) return;
    setFolders(next);
    try {
      await reorderAdminFolders(next.map((f) => f.id));
      flash('Folder order saved.');
    } catch (err) {
      setError(err.message);
      await refreshAll();
    }
  };

  // ---------- Videos ----------
  const handleCreateVideo = async (e) => {
    e.preventDefault();
    try {
      const res = await createAdminVideo({
        folder_id: Number(vFolderId),
        title: vTitle.trim(),
        description: vDesc.trim(),
        duration_seconds: Math.max(0, Number(vDuration) || 0),
        hls_url: vHlsUrl.trim(),
        thumbnail_url: vThumbUrl.trim(),
        is_published: vPub,
      });
      setVTitle('');
      setVDesc('');
      setVDuration('');
      setVHlsUrl('');
      setVThumbUrl('');
      setVPub(true);
      flash(`Added video "${res.video.title}".`);
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveVideo = async (e) => {
    e.preventDefault();
    if (!editingVideo) return;
    try {
      await updateAdminVideo(editingVideo);
      setEditingVideo(null);
      flash('Video updated.');
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteVideo = async (video) => {
    if (!window.confirm(`Delete "${video.title}"?`)) return;
    try {
      await deleteAdminVideo(video.id);
      flash(`Deleted "${video.title}".`);
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReorderVideo = async (index, delta) => {
    const next = moveItem(filteredVideos, index, delta);
    if (next === filteredVideos) return;
    try {
      await reorderAdminVideos(next.map((v) => v.id));
      flash('Video order saved.');
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  };

  // ---------- Users ----------
  const handleToggleActive = async (target) => {
    try {
      await updateAdminUser({ id: target.id, is_active: !target.is_active });
      flash(`${target.email} is now ${target.is_active ? 'deactivated' : 'active'}.`);
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleRole = async (target) => {
    const nextRole = target.role === 'admin' ? 'user' : 'admin';
    try {
      await updateAdminUser({ id: target.id, role: nextRole });
      flash(`${target.email} role changed to ${nextRole}.`);
      await refreshAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (resetPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    try {
      await updateAdminUser({ id: resetTarget.id, new_password: resetPassword });
      flash(`Password reset for ${resetTarget.email}.`);
      setResetTarget(null);
      setResetPassword('');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <section className="section admin-section">
      <div className="admin-header">
        <div>
          <h1>Admin Dashboard</h1>
          <p className="subtitle">
            Signed in as <strong>{user?.name}</strong> ({user?.email}) · Manage folders, video
            paths, and user accounts.
          </p>
        </div>

        <div className="admin-header-actions">
          <button type="button" className="nav-btn" onClick={onBackHome}>
            View Site
          </button>
          <button type="button" className="nav-btn danger" onClick={logout}>
            Logout
          </button>
        </div>
      </div>

      {/* Summary stats */}
      <div className="admin-stats">
        <div className="stat-card">
          <span>Folders</span>
          <strong>{folders.length}</strong>
        </div>
        <div className="stat-card">
          <span>Videos</span>
          <strong>{videos.length}</strong>
        </div>
        <div className="stat-card">
          <span>Users</span>
          <strong>{users.length}</strong>
        </div>
      </div>

      <div className="upload-tabs" role="tablist" style={{ marginBottom: '1.25rem' }}>
        <button
          type="button"
          role="tab"
          className={tab === 'videos' ? 'tab active' : 'tab'}
          onClick={() => setTab('videos')}
        >
          Videos ({videos.length})
        </button>
        <button
          type="button"
          role="tab"
          className={tab === 'folders' ? 'tab active' : 'tab'}
          onClick={() => setTab('folders')}
        >
          Folders ({folders.length})
        </button>
        <button
          type="button"
          role="tab"
          className={tab === 'users' ? 'tab active' : 'tab'}
          onClick={() => setTab('users')}
        >
          Users ({users.length})
        </button>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}
      {message && <div className="alert success">{message}</div>}

      {loading ? (
        <div className="center-state">
          <div className="spinner" />
          <p>Loading admin data...</p>
        </div>
      ) : null}

      {/* VIDEOS TAB */}
      {!loading && tab === 'videos' && (
        <>
          <div className="admin-card" style={{ marginBottom: '1.35rem' }}>
            <h2>Add Video (FTP Path / URL)</h2>
            <div className="info-note">
              Convert videos on your PC with <code>convert-to-hls.ps1</code>, upload to{' '}
              <code>public_html/videos/</code> via FTP, then enter the path below. PHP file uploads
              are disabled.
            </div>
            <form onSubmit={handleCreateVideo} className="admin-form">
              <div className="form-row">
                <div className="field">
                  <label htmlFor="v-folder">Folder</label>
                  <select
                    id="v-folder"
                    value={vFolderId}
                    onChange={(e) => setVFolderId(e.target.value)}
                    required
                  >
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="v-title">Title</label>
                  <input
                    id="v-title"
                    type="text"
                    placeholder="e.g. Video 01 - Introduction"
                    value={vTitle}
                    onChange={(e) => setVTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="field small">
                  <label htmlFor="v-dur">Duration (sec)</label>
                  <input
                    id="v-dur"
                    type="number"
                    min="0"
                    placeholder="e.g. 600"
                    value={vDuration}
                    onChange={(e) => setVDuration(e.target.value)}
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="field">
                  <label htmlFor="v-hls">HLS URL / Path</label>
                  <input
                    id="v-hls"
                    type="text"
                    placeholder="/videos/folder-1/video-01/master.m3u8"
                    value={vHlsUrl}
                    onChange={(e) => setVHlsUrl(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="v-thumb">Thumbnail URL / Path (optional)</label>
                  <input
                    id="v-thumb"
                    type="text"
                    placeholder="/videos/folder-1/video-01/thumb.jpg"
                    value={vThumbUrl}
                    onChange={(e) => setVThumbUrl(e.target.value)}
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="field">
                  <label htmlFor="v-desc">Description</label>
                  <input
                    id="v-desc"
                    type="text"
                    placeholder="Short lesson summary"
                    value={vDesc}
                    onChange={(e) => setVDesc(e.target.value)}
                  />
                </div>
                <div className="field small" style={{ justifyContent: 'flex-end' }}>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={vPub}
                      onChange={(e) => setVPub(e.target.checked)}
                    />
                    Published
                  </label>
                </div>
              </div>
              <button type="submit" className="nav-btn primary" disabled={!folders.length}>
                + Add Video
              </button>
            </form>
          </div>

          <div className="admin-card">
            <div className="table-header">
              <h2>Manage Videos ({filteredVideos.length})</h2>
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
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Title</th>
                    <th>Folder</th>
                    <th>Duration</th>
                    <th>Status</th>
                    <th>HLS Path</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredVideos.map((v, idx) => (
                    <tr key={v.id}>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="mini-btn"
                            disabled={idx === 0 || filterFolderId === 'all'}
                            onClick={() => handleReorderVideo(idx, -1)}
                            title={
                              filterFolderId === 'all'
                                ? 'Filter by a folder to reorder'
                                : 'Move up'
                            }
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="mini-btn"
                            disabled={
                              idx === filteredVideos.length - 1 || filterFolderId === 'all'
                            }
                            onClick={() => handleReorderVideo(idx, 1)}
                            title={
                              filterFolderId === 'all'
                                ? 'Filter by a folder to reorder'
                                : 'Move down'
                            }
                          >
                            ↓
                          </button>
                        </div>
                      </td>
                      <td><strong>{v.title}</strong></td>
                      <td>{folderNameMap[v.folder_id] || `Folder ${v.folder_id}`}</td>
                      <td>{formatDuration(v.duration_seconds)}</td>
                      <td>
                        <span className={v.is_published ? 'badge-ok' : 'badge-muted'}>
                          {v.is_published ? 'Published' : 'Hidden'}
                        </span>
                      </td>
                      <td className="mono-cell">{v.hls_url}</td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="mini-btn"
                            onClick={() =>
                              setEditingVideo({
                                ...v,
                                description: v.description || '',
                                thumbnail_url: v.thumbnail_url || '',
                              })
                            }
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
          </div>
        </>
      )}

      {/* FOLDERS TAB */}
      {!loading && tab === 'folders' && (
        <div className="admin-grid">
          <div className="admin-card">
            <h2>Add Folder</h2>
            <form onSubmit={handleCreateFolder} className="admin-form">
              <div className="field">
                <label htmlFor="f-name">Folder Name</label>
                <input
                  id="f-name"
                  type="text"
                  placeholder="e.g. Folder 3 - Projects"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="f-desc">Description</label>
                <input
                  id="f-desc"
                  type="text"
                  value={newFolderDesc}
                  onChange={(e) => setNewFolderDesc(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="f-thumb">Thumbnail URL / Path (optional)</label>
                <input
                  id="f-thumb"
                  type="text"
                  placeholder="/videos/folder-3/thumb.jpg"
                  value={newFolderThumb}
                  onChange={(e) => setNewFolderThumb(e.target.value)}
                />
              </div>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={newFolderPub}
                  onChange={(e) => setNewFolderPub(e.target.checked)}
                />
                Published
              </label>
              <button type="submit" className="nav-btn primary">
                + Add Folder
              </button>
            </form>
          </div>

          <div className="admin-card span-2">
            <h2>Manage Folders ({folders.length})</h2>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Name</th>
                    <th>Videos</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {folders.map((f, idx) => (
                    <tr key={f.id}>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="mini-btn"
                            disabled={idx === 0}
                            onClick={() => handleReorderFolder(idx, -1)}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="mini-btn"
                            disabled={idx === folders.length - 1}
                            onClick={() => handleReorderFolder(idx, 1)}
                          >
                            ↓
                          </button>
                        </div>
                      </td>
                      <td>
                        <strong>{f.name}</strong>
                        {f.description && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                            {f.description}
                          </div>
                        )}
                      </td>
                      <td>{f.video_count}</td>
                      <td>
                        <span className={f.is_published ? 'badge-ok' : 'badge-muted'}>
                          {f.is_published ? 'Published' : 'Hidden'}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="mini-btn"
                            onClick={() =>
                              setEditingFolder({
                                ...f,
                                description: f.description || '',
                                thumbnail_url: f.thumbnail_url || '',
                              })
                            }
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="mini-btn danger"
                            onClick={() => handleDeleteFolder(f)}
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
          </div>
        </div>
      )}

      {/* USERS TAB */}
      {!loading && tab === 'users' && (
        <div className="admin-card">
          <h2>Manage Users ({users.length})</h2>
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Last Login</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = u.id === user?.id;
                  return (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.name}</strong> {isSelf && <span className="badge-muted">You</span>}
                      </td>
                      <td>{u.email}</td>
                      <td>
                        <span className={u.role === 'admin' ? 'badge-accent' : 'badge-muted'}>
                          {u.role}
                        </span>
                      </td>
                      <td>
                        <span className={u.is_active ? 'badge-ok' : 'badge-danger'}>
                          {u.is_active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="mono-cell">{u.last_login_at || 'Never'}</td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="mini-btn"
                            disabled={isSelf}
                            onClick={() => handleToggleRole(u)}
                          >
                            Make {u.role === 'admin' ? 'User' : 'Admin'}
                          </button>
                          <button
                            type="button"
                            className="mini-btn"
                            disabled={isSelf}
                            onClick={() => handleToggleActive(u)}
                          >
                            {u.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            className="mini-btn"
                            onClick={() => {
                              setResetTarget(u);
                              setResetPassword('');
                            }}
                          >
                            Reset Password
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Video Modal */}
      {editingVideo && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <h2>Edit Video #{editingVideo.id}</h2>
            <form onSubmit={handleSaveVideo} className="admin-form">
              <div className="field">
                <label>Folder</label>
                <select
                  value={editingVideo.folder_id}
                  onChange={(e) =>
                    setEditingVideo({ ...editingVideo, folder_id: Number(e.target.value) })
                  }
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
                  value={editingVideo.title}
                  onChange={(e) => setEditingVideo({ ...editingVideo, title: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label>Description</label>
                <input
                  type="text"
                  value={editingVideo.description}
                  onChange={(e) =>
                    setEditingVideo({ ...editingVideo, description: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Duration (seconds)</label>
                <input
                  type="number"
                  min="0"
                  value={editingVideo.duration_seconds}
                  onChange={(e) =>
                    setEditingVideo({
                      ...editingVideo,
                      duration_seconds: Number(e.target.value) || 0,
                    })
                  }
                />
              </div>
              <div className="field">
                <label>HLS URL / Path</label>
                <input
                  type="text"
                  value={editingVideo.hls_url}
                  onChange={(e) => setEditingVideo({ ...editingVideo, hls_url: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label>Thumbnail URL / Path</label>
                <input
                  type="text"
                  value={editingVideo.thumbnail_url}
                  onChange={(e) =>
                    setEditingVideo({ ...editingVideo, thumbnail_url: e.target.value })
                  }
                />
              </div>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={Boolean(editingVideo.is_published)}
                  onChange={(e) =>
                    setEditingVideo({ ...editingVideo, is_published: e.target.checked })
                  }
                />
                Published
              </label>
              <div className="row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="nav-btn" onClick={() => setEditingVideo(null)}>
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

      {/* Edit Folder Modal */}
      {editingFolder && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <h2>Edit Folder #{editingFolder.id}</h2>
            <form onSubmit={handleSaveFolder} className="admin-form">
              <div className="field">
                <label>Name</label>
                <input
                  type="text"
                  value={editingFolder.name}
                  onChange={(e) => setEditingFolder({ ...editingFolder, name: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label>Description</label>
                <input
                  type="text"
                  value={editingFolder.description}
                  onChange={(e) =>
                    setEditingFolder({ ...editingFolder, description: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Thumbnail URL / Path</label>
                <input
                  type="text"
                  value={editingFolder.thumbnail_url}
                  onChange={(e) =>
                    setEditingFolder({ ...editingFolder, thumbnail_url: e.target.value })
                  }
                />
              </div>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={Boolean(editingFolder.is_published)}
                  onChange={(e) =>
                    setEditingFolder({ ...editingFolder, is_published: e.target.checked })
                  }
                />
                Published
              </label>
              <div className="row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="nav-btn" onClick={() => setEditingFolder(null)}>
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

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <h2>Reset Password</h2>
            <p className="subtitle" style={{ marginBottom: '1rem' }}>
              Set a new password for <strong>{resetTarget.email}</strong> (minimum 8 characters).
            </p>
            <form onSubmit={handleResetPassword} className="admin-form">
              <div className="field">
                <label htmlFor="reset-pw">New Password</label>
                <input
                  id="reset-pw"
                  type="password"
                  autoComplete="new-password"
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  required
                />
              </div>
              <div className="row-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="nav-btn" onClick={() => setResetTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="nav-btn primary">
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
