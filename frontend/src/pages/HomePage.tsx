import { FormEvent, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  AudioLines,
  ClipboardPaste,
  Link2,
  Loader2,
  X,
} from 'lucide-react';
import { DownloadCard } from '../components/DownloadCard';
import { MediaResultCard } from '../components/MediaResultCard';
import { PlatformBadge } from '../components/PlatformBadge';
import { PlatformIcon } from '../components/PlatformIcon';
import { SkeletonCard } from '../components/SkeletonCard';
import { ApiError, api, StartDownloadPayload } from '../services/api';
import {
  AppTab,
  DownloadTask,
  ExtractResponse,
  MediaFormat,
  UserPreferences,
} from '../types/media';
import {
  SUPPORTED_PLATFORMS,
  detectPlatformFromUrl,
  validateInputUrl,
} from '../utils/platforms';
import './HomePage.css';

interface HomePageProps {
  preferences: UserPreferences;
  recentTasks: DownloadTask[];
  onStartDownload: (payload: StartDownloadPayload) => Promise<DownloadTask>;
  onNavigate: (tab: AppTab) => void;
  onNotify: (title: string, variant: 'success' | 'error' | 'info' | 'warning', message?: string) => void;
}

export function HomePage({
  preferences,
  recentTasks,
  onStartDownload,
  onNavigate,
  onNotify,
}: HomePageProps) {
  const [urlInput, setUrlInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [startingDownload, setStartingDownload] = useState(false);
  const [mediaResult, setMediaResult] = useState<ExtractResponse | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const detectedPlatform = useMemo(
    () => detectPlatformFromUrl(urlInput),
    [urlInput]
  );

  const runExtraction = async (rawValue: string) => {
    const checked = validateInputUrl(rawValue);
    if (!checked.valid) {
      setValidationError(checked.error || 'Invalid URL');
      setExtractError(null);
      return;
    }

    setValidationError(null);
    setExtractError(null);
    setExtracting(true);
    setMediaResult(null);

    try {
      const result = await api.extract(checked.normalized);
      setMediaResult(result);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Could not reach the Fetchly server. Please check your connection.';
      setExtractError(message);
    } finally {
      setExtracting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runExtraction(urlInput);
  };

  const handlePaste = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        onNotify(
          'Clipboard unavailable',
          'warning',
          'Long-press or Ctrl+V inside the URL box to paste.'
        );
        inputRef.current?.focus();
        return;
      }
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        onNotify('Clipboard is empty', 'info', 'Copy a media link and try again.');
        return;
      }
      setUrlInput(text);
      setValidationError(null);
      setExtractError(null);
      const checked = validateInputUrl(text);
      if (checked.valid) {
        void runExtraction(checked.normalized);
      }
    } catch {
      onNotify(
        'Clipboard permission needed',
        'warning',
        'Paste directly into the URL field.'
      );
      inputRef.current?.focus();
    }
  };

  const handleClear = () => {
    setUrlInput('');
    setValidationError(null);
    setExtractError(null);
    setMediaResult(null);
    inputRef.current?.focus();
  };

  const handleDownload = async (format: MediaFormat) => {
    if (!mediaResult) return;
    setStartingDownload(true);
    try {
      await onStartDownload({
        url: mediaResult.url,
        format_id: format.format_id,
        media_type: format.media_type,
        quality: format.quality,
        ext: format.ext,
        title: mediaResult.title,
        thumbnail_url: mediaResult.thumbnail_url,
        platform: mediaResult.platform,
        duration_seconds: mediaResult.duration_seconds,
      });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to start download right now.';
      onNotify('Could not queue download', 'error', msg);
    } finally {
      setStartingDownload(false);
    }
  };

  const visibleRecent = recentTasks.slice(0, 3);

  return (
    <div className="home-page">
      {/* Hero Headline + Liquid Glass Download Emblem */}
      <section className="hero-stage">
        <div className="hero-header">
          <h1 className="hero-header__title">
            Download anything.
            <br />
            <span className="hero-title__accent">Simply.</span>
          </h1>
          <p className="hero-header__subtitle">
            Paste a link, choose quality, and download in seconds.
          </p>
        </div>

        <div className="hero-glass-emblem" aria-hidden="true">
          <span className="hero-glass-emblem__ring" />
          <span className="hero-glass-emblem__tile">
            <ArrowDown size={28} strokeWidth={2.5} />
          </span>
        </div>
      </section>

      {/* Primary URL Composer */}
      <section className="card url-composer" aria-label="Media link input">
        <form className="url-form" onSubmit={handleSubmit} noValidate>
          <div className="url-form__row">
            <div
              className={`url-input-box ${validationError ? 'has-error' : ''}`}
            >
              <span className="url-input-box__lead" aria-hidden="true">
                <Link2 size={18} />
              </span>
              <input
                ref={inputRef}
                type="url"
                inputMode="url"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                className="url-input-box__input"
                placeholder="Paste video or reel URL..."
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                aria-label="Media URL"
              />
              <div className="url-input-box__actions">
                {urlInput ? (
                  <button
                    type="button"
                    className="url-input-box__chip-btn"
                    onClick={handleClear}
                    aria-label="Clear URL"
                  >
                    <X size={15} />
                    <span>Clear</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="url-input-box__chip-btn"
                    onClick={handlePaste}
                    aria-label="Paste URL from clipboard"
                  >
                    <ClipboardPaste size={15} />
                    <span>Paste</span>
                  </button>
                )}
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary url-form__submit"
              disabled={extracting}
            >
              {extracting ? (
                <>
                  <Loader2 size={18} className="spin" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <span>Fetch Media</span>
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </div>

          <div className="url-form__meta-row">
            {validationError ? (
              <span className="url-form__error" role="alert">
                <AlertCircle size={14} />
                <span>{validationError}</span>
              </span>
            ) : detectedPlatform ? (
              <PlatformBadge platform={detectedPlatform.id} />
            ) : (
              <span className="url-form__hint">
                Publicly accessible links only. No login or DRM bypass.
              </span>
            )}
          </div>
        </form>
      </section>

      {/* Supported Platforms Frosted Strip */}
      <section className="card platforms-strip" aria-label="Supported platforms">
        <span className="platforms-strip__label">Supported Platforms</span>
        <div className="platforms-tiles">
          {SUPPORTED_PLATFORMS.map((platform) => {
            const isMatched = detectedPlatform?.id === platform.id;
            return (
              <span
                key={platform.id}
                className={`platform-tile ${isMatched ? 'is-matched' : ''}`}
                title={platform.label}
                aria-label={platform.label}
              >
                <PlatformIcon platform={platform.id} size={20} />
              </span>
            );
          })}
        </div>
      </section>

      {/* Media Extraction Result / Loading / Error */}
      {extracting && (
        <section aria-label="Extracting media">
          <SkeletonCard />
        </section>
      )}

      {!extracting && extractError && (
        <section className="card extract-error-card" role="alert">
          <AlertCircle size={19} className="extract-error-card__icon" />
          <div>
            <div className="extract-error-card__title">
              Unable to extract media
            </div>
            <div className="extract-error-card__msg">{extractError}</div>
          </div>
        </section>
      )}

      {!extracting && mediaResult && (
        <MediaResultCard
          media={mediaResult}
          defaultFormat={preferences.defaultFormat}
          defaultQuality={preferences.defaultQuality}
          downloading={startingDownload}
          onDownload={handleDownload}
        />
      )}

      {/* Recent Downloads Frosted Card */}
      {preferences.showRecentOnHome && visibleRecent.length > 0 && (
        <section className="card recent-section" aria-label="Recent downloads">
          <div className="recent-section__header">
            <div className="recent-section__title-wrap">
              <span className="recent-section__icon" aria-hidden="true">
                <AudioLines size={16} />
              </span>
              <h2 className="recent-section__title">Recent Downloads</h2>
            </div>
            <button
              type="button"
              className="section-link"
              onClick={() => onNavigate('downloads')}
            >
              <span>View all</span>
              <ArrowRight size={14} />
            </button>
          </div>
          <div className="recent-list">
            {visibleRecent.map((task) => (
              <DownloadCard key={task.task_id} task={task} compact />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
