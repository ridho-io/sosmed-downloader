import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { api } from '../services/api';
import { HealthResponse, UserPreferences } from '../types/media';
import { formatBytes } from '../utils/format';
import './SettingsPage.css';

interface SettingsPageProps {
  preferences: UserPreferences;
  onUpdatePreference: <K extends keyof UserPreferences>(
    key: K,
    value: UserPreferences[K]
  ) => void;
  onResetPreferences: () => void;
  onNotify: (title: string, variant: 'success' | 'error' | 'info', message?: string) => void;
}

export function SettingsPage({
  preferences,
  onUpdatePreference,
  onResetPreferences,
  onNotify,
}: SettingsPageProps) {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(false);

  const loadHealth = useCallback(async () => {
    setLoadingHealth(true);
    try {
      const data = await api.health();
      setHealth(data);
    } catch {
      setHealth(null);
    } finally {
      setLoadingHealth(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const storagePercent = health
    ? Math.min(
        100,
        Math.round(
          (health.storage.total_bytes /
            Math.max(1, health.storage.max_storage_bytes)) *
            100
        )
      )
    : 0;

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-header__title">Settings</h1>
          <p className="page-header__sub">
            Appearance, defaults, and temporary storage
          </p>
        </div>
      </div>

      <div className="settings-list">
        {/* Appearance */}
        <section className="card settings-card">
          <h2 className="settings-card__title">Appearance</h2>

          <div className="setting-row">
            <div className="setting-row__info">
              <span className="setting-row__label">Dark Mode</span>
              <span className="setting-row__desc">
                Switch between light and dark surface palettes
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.theme === 'dark'}
              aria-label="Toggle dark mode"
              className={`switch ${preferences.theme === 'dark' ? 'is-on' : ''}`}
              onClick={() =>
                onUpdatePreference(
                  'theme',
                  preferences.theme === 'dark' ? 'light' : 'dark'
                )
              }
            >
              <span className="switch__thumb" />
            </button>
          </div>
        </section>

        {/* Download Preferences */}
        <section className="card settings-card">
          <h2 className="settings-card__title">Download Preferences</h2>

          <div className="setting-row">
            <div className="setting-row__info">
              <span className="setting-row__label">Default Video Quality</span>
              <span className="setting-row__desc">
                Pre-selected resolution when available
              </span>
            </div>
            <select
              className="setting-select"
              value={preferences.defaultQuality}
              onChange={(e) =>
                onUpdatePreference('defaultQuality', e.target.value)
              }
              aria-label="Default video quality"
            >
              <option value="2160p">2160p (4K)</option>
              <option value="1080p">1080p (Full HD)</option>
              <option value="720p">720p (HD)</option>
              <option value="480p">480p (SD)</option>
              <option value="360p">360p</option>
            </select>
          </div>

          <div className="setting-row">
            <div className="setting-row__info">
              <span className="setting-row__label">Default Format</span>
              <span className="setting-row__desc">
                Preferred container or audio format
              </span>
            </div>
            <select
              className="setting-select"
              value={preferences.defaultFormat}
              onChange={(e) =>
                onUpdatePreference(
                  'defaultFormat',
                  e.target.value as UserPreferences['defaultFormat']
                )
              }
              aria-label="Default format"
            >
              <option value="mp4">MP4 (Video)</option>
              <option value="webm">WEBM (Video)</option>
              <option value="mp3">MP3 (Audio)</option>
              <option value="m4a">M4A (Audio)</option>
            </select>
          </div>

          <div className="setting-row">
            <div className="setting-row__info">
              <span className="setting-row__label">Auto-save completed files</span>
              <span className="setting-row__desc">
                Trigger browser download automatically when ready
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.autoSaveToBrowser}
              aria-label="Auto-save completed files"
              className={`switch ${preferences.autoSaveToBrowser ? 'is-on' : ''}`}
              onClick={() =>
                onUpdatePreference(
                  'autoSaveToBrowser',
                  !preferences.autoSaveToBrowser
                )
              }
            >
              <span className="switch__thumb" />
            </button>
          </div>

          <div className="setting-row">
            <div className="setting-row__info">
              <span className="setting-row__label">Show recent on Home</span>
              <span className="setting-row__desc">
                Display compact recent downloads below supported platforms
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.showRecentOnHome}
              aria-label="Show recent downloads on Home"
              className={`switch ${preferences.showRecentOnHome ? 'is-on' : ''}`}
              onClick={() =>
                onUpdatePreference(
                  'showRecentOnHome',
                  !preferences.showRecentOnHome
                )
              }
            >
              <span className="switch__thumb" />
            </button>
          </div>

          <div className="setting-row">
            <div className="setting-row__info">
              <span className="setting-row__label">Reset Preferences</span>
              <span className="setting-row__desc">
                Restore default quality, format, and display options
              </span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                onResetPreferences();
                onNotify('Preferences reset', 'info');
              }}
            >
              <RotateCcw size={15} />
              <span>Reset</span>
            </button>
          </div>
        </section>

        {/* Storage & Engine Status */}
        <section className="card settings-card">
          <div className="section-header">
            <h2 className="settings-card__title">Storage &amp; Engine</h2>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => void loadHealth()}
              aria-label="Refresh storage information"
            >
              <RefreshCw size={16} className={loadingHealth ? 'spin' : ''} />
            </button>
          </div>

          {health ? (
            <>
              <div className="storage-bar">
                <div
                  className="storage-bar__fill"
                  style={{ width: `${storagePercent}%` }}
                />
              </div>
              <div className="storage-stats">
                <span>
                  {formatBytes(health.storage.total_bytes)} used ·{' '}
                  {health.storage.files_count} cached file
                  {health.storage.files_count === 1 ? '' : 's'}
                </span>
                <span>
                  Cap {formatBytes(health.storage.max_storage_bytes)} (TTL{' '}
                  {health.storage.ttl_minutes}m)
                </span>
              </div>

              <div className="engine-grid">
                <div className="engine-pill">
                  <span className="engine-pill__label">yt-dlp</span>
                  <span className="engine-pill__val">{health.yt_dlp_version}</span>
                </div>
                <div className="engine-pill">
                  <span className="engine-pill__label">FFmpeg</span>
                  <span className="engine-pill__val">
                    {health.ffmpeg_available ? 'Ready' : 'Not detected'}
                  </span>
                </div>
                <div className="engine-pill">
                  <span className="engine-pill__label">Concurrency</span>
                  <span className="engine-pill__val">
                    {health.active_downloads} / {health.max_concurrent_downloads}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <p className="about-copy">
              {loadingHealth
                ? 'Checking server status...'
                : 'Backend server is unreachable. Start the FastAPI backend to inspect storage and engine status.'}
            </p>
          )}
        </section>

        {/* About Fetchly */}
        <section className="card settings-card">
          <h2 className="settings-card__title">About Fetchly</h2>
          <p className="about-copy">
            Fetchly v{health?.version || '1.0.0'} is a lightweight, mobile-first
            media downloader powered by FastAPI, yt-dlp, and FFmpeg. Only
            download publicly accessible media that you own or have permission
            to save. Fetchly does not bypass logins, paywalls, or DRM
            protections.
          </p>
        </section>
      </div>
    </div>
  );
}
