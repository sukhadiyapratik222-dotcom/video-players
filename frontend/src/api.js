// API client using HTTP-only PHP session cookies + in-memory CSRF token.
// NO tokens are stored in localStorage.

const API_MODE = (import.meta.env.VITE_API_MODE || 'php').toLowerCase();
const API_BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/+$/, '');
const VIDEO_CDN_BASE = (import.meta.env.VITE_VIDEO_CDN_BASE || '').replace(/\/+$/, '');

let csrfToken = '';
let unauthorizedHandler = null;

export function setCsrfToken(token) {
  csrfToken = typeof token === 'string' ? token : '';
}

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === 'function' ? fn : null;
}

function getCredentialsMode() {
  if (/^https?:\/\//i.test(API_BASE)) {
    try {
      const apiOrigin = new URL(API_BASE).origin;
      return apiOrigin === window.location.origin ? 'same-origin' : 'include';
    } catch {
      return 'include';
    }
  }
  return 'same-origin';
}

// Allow relative returnTo paths only; reject "//", "http://", "https://", backslashes
export function sanitizeReturnTo(raw) {
  if (typeof raw !== 'string') return '/';
  const value = raw.trim();
  if (
    value === '' ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value) ||
    /[\x00-\x1F\x7F]/.test(value)
  ) {
    return '/';
  }
  return value;
}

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

async function fetchJson(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const isMutation = method === 'POST' || method === 'PUT' || method === 'DELETE';

  const headers = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(isMutation && csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    credentials: getCredentialsMode(),
    headers,
  });

  let body = {};
  try {
    body = await res.json();
  } catch {
    body = {};
  }

  if (body && typeof body.csrf_token === 'string') {
    setCsrfToken(body.csrf_token);
  }

  if (!res.ok) {
    const err = new Error(body.error || `Request failed (${res.status})`);
    err.status = res.status;

    const skipAutoRedirect =
      path === '/login.php' ||
      path === '/register.php' ||
      path === '/change_password.php' ||
      path === '/me.php';

    if (res.status === 401 && !skipAutoRedirect && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw err;
  }

  return body;
}

// ---------- Auth API ----------

export async function fetchMe() {
  const data = await fetchJson('/me.php');
  return { user: data.user || null, csrf_token: data.csrf_token || '' };
}

export async function registerUser({ name, email, password }) {
  if (!csrfToken) await fetchMe();
  return fetchJson('/register.php', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
}

export async function loginUser({ email, password }) {
  if (!csrfToken) await fetchMe();
  return fetchJson('/login.php', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function logoutUser() {
  if (!csrfToken) await fetchMe();
  return fetchJson('/logout.php', { method: 'POST' });
}

export async function changePassword({ current_password, new_password }) {
  return fetchJson('/change_password.php', {
    method: 'POST',
    body: JSON.stringify({ current_password, new_password }),
  });
}

// ---------- Library API (requires login) ----------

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

// ---------- Admin API (admin role + CSRF required on server) ----------

export async function getAdminFolders() {
  const data = await fetchJson('/admin_folders.php');
  return data.folders || [];
}

export async function createAdminFolder(payload) {
  return fetchJson('/admin_folders.php', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminFolder(payload) {
  return fetchJson('/admin_folders.php', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function reorderAdminFolders(orderIds) {
  return fetchJson('/admin_folders.php', {
    method: 'PUT',
    body: JSON.stringify({ action: 'reorder', order: orderIds }),
  });
}

export async function deleteAdminFolder(folderId) {
  return fetchJson(`/admin_folders.php?id=${encodeURIComponent(folderId)}`, {
    method: 'DELETE',
  });
}

export async function getAdminVideos(folderId = null) {
  const qs = folderId ? `?folder_id=${encodeURIComponent(folderId)}` : '';
  const data = await fetchJson(`/admin_videos.php${qs}`);
  return data.videos || [];
}

export async function createAdminVideo(payload) {
  return fetchJson('/admin_videos.php', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminVideo(payload) {
  return fetchJson('/admin_videos.php', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function reorderAdminVideos(orderIds) {
  return fetchJson('/admin_videos.php', {
    method: 'PUT',
    body: JSON.stringify({ action: 'reorder', order: orderIds }),
  });
}

export async function deleteAdminVideo(videoId) {
  return fetchJson(`/admin_videos.php?id=${encodeURIComponent(videoId)}`, {
    method: 'DELETE',
  });
}

export async function getAdminUsers() {
  const data = await fetchJson('/admin_users.php');
  return data.users || [];
}

export async function updateAdminUser(payload) {
  return fetchJson('/admin_users.php', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}
