// API client that works seamlessly with BOTH:
// - Hostinger Shared Hosting PHP backend (VITE_API_MODE=php, default)
// - Optional Node.js + Express backend (VITE_API_MODE=node)

const API_MODE = (import.meta.env.VITE_API_MODE || 'php').toLowerCase();
const API_BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/+$/, '');
const VIDEO_CDN_BASE = (import.meta.env.VITE_VIDEO_CDN_BASE || '').replace(/\/+$/, '');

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

async function fetchJson(path) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body && body.error) message = body.error;
    } catch {
      // Keep default error message
    }
    throw new Error(message);
  }
  return res.json();
}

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
