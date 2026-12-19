// API client that works seamlessly with BOTH:
// - Hostinger Shared Hosting PHP backend (VITE_API_MODE=php, default)
// - Optional Node.js + Express backend (VITE_API_MODE=node)

const API_MODE = (import.meta.env.VITE_API_MODE || 'php').toLowerCase();
const API_BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/+$/, '');
const VIDEO_CDN_BASE = (import.meta.env.VITE_VIDEO_CDN_BASE || '').replace(/\/+$/, '');

const TOKEN_KEY = 'sv_admin_token';
const EXPIRES_KEY = 'sv_admin_expires_at';
const USER_KEY = 'sv_admin_user';

export function resolveMediaUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  if (VIDEO_CDN_BASE && url.startsWith('/')) {
    return `${VIDEO_CDN_BASE}${url}`;
  }
  return url;
}

export function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatTotalDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hrs = Math.floor(total / 3600);
  const mins = Math.round((total % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins} min`;
}

// ---------- Auth session helpers (24-hour token) ----------

export function getAuthSession() {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const expiresAt = localStorage.getItem(EXPIRES_KEY);
    const rawUser = localStorage.getItem(USER_KEY);
    if (!token || !expiresAt) return null;
    if (Date.now() >= new Date(expiresAt).getTime()) {
      clearAuthSession();
      return null;
    }
    return {
      token,
      expiresAt,
      user: rawUser ? JSON.parse(rawUser) : null,
    };
  } catch {
    return null;
  }
}

export function saveAuthSession({ token, expires_at, user }) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(EXPIRES_KEY, expires_at);
  localStorage.setItem(USER_KEY, JSON.stringify(user || null));
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(EXPIRES_KEY);
  localStorage.removeItem(USER_KEY);
}

function authHeaders(extra = {}) {
  const session = getAuthSession();
  return {
    Accept: 'application/json',
    ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
    ...extra,
  };
}

async function fetchJson(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.headers || {}),
    },
  });

  let body = {};
  try {
    body = await res.json();
  } catch {
    body = {};
  }

  if (!res.ok) {
    const err = new Error(body.error || `Request failed (${res.status})`);
    err.status = res.status;
    if (res.status === 401 && path !== '/login.php') {
      clearAuthSession();
    }
    throw err;
  }
  return body;
}

// ---------- Public library API ----------

export async function getFolders() {
  const endpoint = API_MODE === 'node' ? '/folders' : '/folders.php';
  const data = await fetchJson(endpoint);
  return data.folders || [];
}

export async function getFolderVideos(folderId) {
  const endpoint =
    API_MODE === 'node'
      ? `/folders/${encodeURIComponent(folderId)}/videos`
      : `/videos.php?folder_id=${encodeURIComponent(folderId)}`;
  return fetchJson(endpoint);
}

export async function getAllVideos() {
  const data = await fetchJson('/videos.php');
  return data.videos || [];
}

// ---------- Admin Auth API ----------

export async function checkAdminSetup() {
  return fetchJson('/setup-admin.php');
}

export async function createFirstAdmin(username, password) {
  return fetchJson('/setup-admin.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
}

export async function loginAdmin(username, password) {
  const data = await fetchJson('/login.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  saveAuthSession(data);
  return data;
}

export async function verifyAdminSession() {
  const session = getAuthSession();
  if (!session) return null;
  const data = await fetchJson('/me.php', {
    headers: authHeaders(),
  });
  saveAuthSession({
    token: session.token,
    expires_at: data.expires_at,
    user: data.user,
  });
  return { ...data, token: session.token };
}

export async function logoutAdmin() {
  const session = getAuthSession();
  try {
    if (session) {
      await fetchJson('/logout.php', {
        method: 'POST',
        headers: authHeaders(),
      });
    }
  } finally {
    clearAuthSession();
  }
}

// ---------- Admin Content API ----------

export async function createAdminFolder({ name, description }) {
  return fetchJson('/admin_folders.php', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ name, description }),
  });
}

export async function deleteAdminFolder(folderId) {
  return fetchJson(`/admin_folders.php?id=${encodeURIComponent(folderId)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
}

export function uploadAdminVideo(formData, onProgress) {
  return new Promise((resolve, reject) => {
    const session = getAuthSession();
    if (!session) {
      const err = new Error('Please log in again.');
      err.status = 401;
      return reject(err);
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/admin_videos.php`, true);
    xhr.setRequestHeader('Authorization', `Bearer ${session.token}`);
    xhr.setRequestHeader('Accept', 'application/json');

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && typeof onProgress === 'function') {
        onProgress({
          loaded: e.loaded,
          total: e.total,
          percent: Math.round((e.loaded / e.total) * 100),
        });
      }
    };

    xhr.onload = () => {
      let body = {};
      try {
        body = JSON.parse(xhr.responseText || '{}');
      } catch {
        body = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(body);
      } else {
        const err = new Error(body.error || `Upload failed (${xhr.status})`);
        err.status = xhr.status;
        if (xhr.status === 401) clearAuthSession();
        reject(err);
      }
    };

    xhr.onerror = () => reject(new Error('Network error during upload. Please try again.'));
    xhr.send(formData);
  });
}

export async function updateAdminVideo(payload) {
  return fetchJson('/admin_videos.php', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ action: 'update', ...payload }),
  });
}

export async function deleteAdminVideo(videoId) {
  return fetchJson(`/admin_videos.php?id=${encodeURIComponent(videoId)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
}

// Local preview fallback data (used ONLY if you click "Try Demo Preview")
const DEMO_HLS_URL = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

export function getDemoFolders() {
  return [
    {
      id: 1,
      name: 'Folder 1 - Basics',
      slug: 'folder-1-basics',
      description: 'First 10 videos covering core fundamentals.',
      thumbnail_url: '',
      video_count: 10,
      total_duration_seconds: 2980,
    },
    {
      id: 2,
      name: 'Folder 2 - Advanced',
      slug: 'folder-2-advanced',
      description: 'Next 10 videos covering advanced lessons.',
      thumbnail_url: '',
      video_count: 10,
      total_duration_seconds: 3585,
    },
  ];
}

export function getDemoFolderVideos(folderId) {
  const folder = getDemoFolders().find((f) => f.id === Number(folderId));
  if (!folder) return { folder: null, videos: [] };
  const start = folder.id === 1 ? 1 : 11;
  const videos = Array.from({ length: 10 }, (_, idx) => {
    const num = start + idx;
    return {
      id: num,
      folder_id: folder.id,
      title: `Video ${String(num).padStart(2, '0')} - Sample Lesson ${idx + 1}`,
      description:
        'Demo adaptive HLS stream (Mux test stream) showing automatic quality switching based on internet speed.',
      duration_seconds: 180 + idx * 35,
      thumbnail_url: '',
      hls_url: DEMO_HLS_URL,
      sort_order: idx + 1,
    };
  });
  return { folder, videos };
}
