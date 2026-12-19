import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { formatDuration, resolveMediaUrl } from '../api.js';

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export default function VideoPlayer({
  folder,
  videos,
  activeVideo,
  onSelectVideo,
  onBackToFolder,
}) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);

  const [levels, setLevels] = useState([]);
  const [selectedLevel, setSelectedLevel] = useState(-1); // -1 = Auto ABR
  const [currentLevel, setCurrentLevel] = useState(-1);
  const [bandwidthMbps, setBandwidthMbps] = useState(null);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [usingNativeHls, setUsingNativeHls] = useState(false);

  const activeIndex = videos.findIndex((v) => v.id === activeVideo.id);
  const prevVideo = activeIndex > 0 ? videos[activeIndex - 1] : null;
  const nextVideo = activeIndex >= 0 && activeIndex < videos.length - 1 ? videos[activeIndex + 1] : null;

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !activeVideo) return;

    const src = resolveMediaUrl(activeVideo.hls_url);
    setError('');
    setIsLoading(true);
    setLevels([]);
    setSelectedLevel(-1);
    setCurrentLevel(-1);
    setBandwidthMbps(null);
    setUsingNativeHls(false);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    // Direct .mp4 fallback (for raw MP4s uploaded through /admin)
    if (/\.mp4($|\?)/i.test(src)) {
      setUsingNativeHls(true);
      videoEl.src = src;
      const onLoaded = () => {
        setIsLoading(false);
        videoEl.play().catch(() => {});
      };
      const onErr = () => {
        setError('Could not play this MP4 video.');
        setIsLoading(false);
      };
      videoEl.addEventListener('loadedmetadata', onLoaded);
      videoEl.addEventListener('error', onErr);
      return () => {
        videoEl.removeEventListener('loadedmetadata', onLoaded);
        videoEl.removeEventListener('error', onErr);
      };
    }

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startLevel: -1, // Auto pick initial quality from bandwidth estimate
        capLevelToPlayerSize: true,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        abrEwmaDefaultEstimate: 1_500_000, // 1.5 Mbps conservative initial guess
      });

      hlsRef.current = hls;

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        const parsed = data.levels.map((level, index) => ({
          index,
          height: level.height || 0,
          bitrate: level.bitrate || 0,
          label: level.height ? `${level.height}p` : `${Math.round((level.bitrate || 0) / 1000)} kbps`,
        }));
        setLevels(parsed);
        setIsLoading(false);
        videoEl.play().catch(() => {
          // Autoplay may be blocked by browser policy until user clicks play
        });
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        setCurrentLevel(data.level);
      });

      hls.on(Hls.Events.FRAG_LOADED, (_event, data) => {
        if (hls.bandwidthEstimate) {
          setBandwidthMbps(hls.bandwidthEstimate / 1_000_000);
        } else if (data?.frag?.stats) {
          const { loaded, loading } = data.frag.stats;
          const seconds = (loading.end - loading.start) / 1000;
          if (seconds > 0 && loaded > 0) {
            setBandwidthMbps((loaded * 8) / seconds / 1_000_000);
          }
        }
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        switch (data.type) {
          case Hls.ErrorTypes.NETWORK_ERROR:
            setError('Network error while loading video chunks. Check your HLS URL or server CORS.');
            setIsLoading(false);
            hls.startLoad();
            break;
          case Hls.ErrorTypes.MEDIA_ERROR:
            hls.recoverMediaError();
            break;
          default:
            setError('Could not play this video stream. Verify master.m3u8 and .ts files exist.');
            setIsLoading(false);
            hls.destroy();
            break;
        }
      });

      hls.loadSource(src);
      hls.attachMedia(videoEl);
    } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
      // Safari / iOS supports HLS natively with built-in adaptive quality
      setUsingNativeHls(true);
      videoEl.src = src;
      const onLoaded = () => {
        setIsLoading(false);
        videoEl.play().catch(() => {});
      };
      const onErr = () => {
        setError('Unable to load HLS stream.');
        setIsLoading(false);
      };
      videoEl.addEventListener('loadedmetadata', onLoaded);
      videoEl.addEventListener('error', onErr);
      return () => {
        videoEl.removeEventListener('loadedmetadata', onLoaded);
        videoEl.removeEventListener('error', onErr);
      };
    } else {
      setError('Your browser does not support HLS video streaming.');
      setIsLoading(false);
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeVideo]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, activeVideo]);

  // Basic keyboard shortcuts when playing
  useEffect(() => {
    const onKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      const videoEl = videoRef.current;
      if (!videoEl) return;

      if (e.key === ' ') {
        e.preventDefault();
        if (videoEl.paused) videoEl.play().catch(() => {});
        else videoEl.pause();
      } else if (e.key === 'ArrowRight') {
        videoEl.currentTime = Math.min(videoEl.duration || Infinity, videoEl.currentTime + 5);
      } else if (e.key === 'ArrowLeft') {
        videoEl.currentTime = Math.max(0, videoEl.currentTime - 5);
      } else if (e.key.toLowerCase() === 'm') {
        videoEl.muted = !videoEl.muted;
      } else if (e.key.toLowerCase() === 'f') {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else videoEl.requestFullscreen?.().catch(() => {});
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleQualityChange = (value) => {
    const levelIndex = Number(value);
    setSelectedLevel(levelIndex);
    if (hlsRef.current) {
      // -1 restores automatic adaptive bitrate switching
      hlsRef.current.currentLevel = levelIndex;
    }
  };

  const isMp4 = /\.mp4($|\?)/i.test(resolveMediaUrl(activeVideo.hls_url));
  const activeLevelObj = levels.find((l) => l.index === currentLevel);
  const currentQualityText = isMp4
    ? 'MP4 Direct'
    : activeLevelObj
      ? activeLevelObj.label
      : usingNativeHls
        ? 'Native Auto'
        : 'Detecting...';

  return (
    <section className="section">
      <div className="player-topbar">
        <button type="button" className="back-btn" onClick={onBackToFolder}>
          ← Back to {folder.name}
        </button>

        <div className="status-badges">
          <span className="status-pill accent">
            <span className="status-dot" />
            {isMp4
              ? 'MP4 Direct'
              : selectedLevel === -1
                ? `Auto (${currentQualityText})`
                : currentQualityText}
          </span>
          {bandwidthMbps !== null && (
            <span className="status-pill">{bandwidthMbps.toFixed(1)} Mbps</span>
          )}
        </div>
      </div>

      <div className="theater-layout">
        <div className="player-column">
          <div className="video-stage">
            <video
              ref={videoRef}
              controls
              playsInline
              preload="metadata"
              poster={resolveMediaUrl(activeVideo.thumbnail_url) || undefined}
              onEnded={() => {
                if (nextVideo) onSelectVideo(nextVideo);
              }}
            />
            {isLoading && !error && (
              <div className="stage-overlay">
                <div className="spinner" />
                <span>Loading adaptive stream...</span>
              </div>
            )}
            {error && (
              <div className="stage-overlay error">
                <strong>Playback issue</strong>
                <p>{error}</p>
              </div>
            )}
          </div>

          <div className="player-controls-bar">
            <div className="control-group">
              <label htmlFor="quality-select">Quality</label>
              <select
                id="quality-select"
                value={selectedLevel}
                onChange={(e) => handleQualityChange(e.target.value)}
                disabled={usingNativeHls || levels.length === 0}
              >
                <option value={-1}>
                  Auto {activeLevelObj ? `(${activeLevelObj.label})` : '(ABR)'}
                </option>
                {[...levels]
                  .sort((a, b) => b.height - a.height || b.bitrate - a.bitrate)
                  .map((lvl) => (
                    <option key={lvl.index} value={lvl.index}>
                      {lvl.label} ({(lvl.bitrate / 1_000_000).toFixed(1)} Mbps)
                    </option>
                  ))}
              </select>
            </div>

            <div className="control-group">
              <label htmlFor="speed-select">Speed</label>
              <select
                id="speed-select"
                value={playbackRate}
                onChange={(e) => setPlaybackRate(Number(e.target.value))}
              >
                {SPEED_OPTIONS.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate === 1 ? 'Normal (1×)' : `${rate}×`}
                  </option>
                ))}
              </select>
            </div>

            <div className="nav-buttons">
              <button
                type="button"
                className="nav-btn"
                disabled={!prevVideo}
                onClick={() => prevVideo && onSelectVideo(prevVideo)}
              >
                ← Prev
              </button>
              <button
                type="button"
                className="nav-btn primary"
                disabled={!nextVideo}
                onClick={() => nextVideo && onSelectVideo(nextVideo)}
              >
                Next →
              </button>
            </div>
          </div>

          <div className="video-info-card">
            <div className="video-info-header">
              <h1>{activeVideo.title}</h1>
              <span className="pill">
                Video {activeIndex + 1} of {videos.length}
              </span>
            </div>
            {activeVideo.description && <p>{activeVideo.description}</p>}
            <p className="stream-meta">
              HLS adaptive streaming: automatically increases quality on fast connections and steps
              down on slow networks. Shortcuts: <code>Space</code> play/pause · <code>←/→</code>{' '}
              seek 5s · <code>M</code> mute · <code>F</code> fullscreen.
            </p>
          </div>
        </div>

        <aside className="playlist-sidebar" aria-label="Folder playlist">
          <div className="playlist-header">
            <h2>{folder.name}</h2>
            <span>{videos.length} videos</span>
          </div>
          <div className="playlist-list">
            {videos.map((item, idx) => {
              const isCurrent = item.id === activeVideo.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`playlist-item ${isCurrent ? 'active' : ''}`}
                  onClick={() => onSelectVideo(item)}
                >
                  <span className="playlist-num">
                    {isCurrent ? '▶' : String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="playlist-text">
                    <strong>{item.title}</strong>
                    {item.duration_seconds > 0 && (
                      <span>{formatDuration(item.duration_seconds)}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </section>
  );
}
