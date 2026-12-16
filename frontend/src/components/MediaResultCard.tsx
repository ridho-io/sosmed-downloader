import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  Download,
  Film,
  Loader2,
  Music,
  SlidersHorizontal,
} from 'lucide-react';
import { ExtractResponse, MediaFormat, MediaType } from '../types/media';
import { formatBytes, formatDuration } from '../utils/format';
import { BottomSheet } from './BottomSheet';
import { PlatformBadge } from './PlatformBadge';
import './MediaResultCard.css';

interface MediaResultCardProps {
  media: ExtractResponse;
  defaultFormat: 'mp4' | 'webm' | 'mp3' | 'm4a';
  defaultQuality: string;
  downloading: boolean;
  onDownload: (format: MediaFormat) => void;
}

export function MediaResultCard({
  media,
  defaultFormat,
  defaultQuality,
  downloading,
  onDownload,
}: MediaResultCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  const videoFormats = useMemo(
    () => media.formats.filter((f) => f.media_type === 'video'),
    [media.formats]
  );
  const audioFormats = useMemo(
    () => media.formats.filter((f) => f.media_type === 'audio'),
    [media.formats]
  );

  const preferredType: MediaType = useMemo(() => {
    if ((defaultFormat === 'mp3' || defaultFormat === 'm4a') && audioFormats.length > 0) {
      return 'audio';
    }
    return videoFormats.length > 0 ? 'video' : 'audio';
  }, [defaultFormat, videoFormats.length, audioFormats.length]);

  const [mediaType, setMediaType] = useState<MediaType>(preferredType);
  const [selectedId, setSelectedId] = useState<string>('');

  const activeList = mediaType === 'video' ? videoFormats : audioFormats;

  useEffect(() => {
    setImgFailed(false);
    setMediaType(preferredType);
  }, [media.url, preferredType]);

  useEffect(() => {
    if (activeList.length === 0) return;
    const exactMatch = activeList.find(
      (f) =>
        f.quality.toLowerCase() === defaultQuality.toLowerCase() &&
        f.ext.toLowerCase() === defaultFormat.toLowerCase()
    );
    const qualityMatch = activeList.find(
      (f) => f.quality.toLowerCase() === defaultQuality.toLowerCase()
    );
    const extMatch = activeList.find(
      (f) => f.ext.toLowerCase() === defaultFormat.toLowerCase()
    );
    const pick = exactMatch || qualityMatch || extMatch || activeList[0];
    setSelectedId(pick.format_id);
  }, [activeList, defaultFormat, defaultQuality, media.url]);

  const selectedFormat =
    activeList.find((f) => f.format_id === selectedId) || activeList[0];

  const durationText =
    media.duration_formatted || formatDuration(media.duration_seconds);

  return (
    <>
      <motion.section
        className="card media-card"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        aria-label="Extracted media details"
      >
        <div className="media-card__preview">
          <div className="media-card__thumb-wrap">
            {media.thumbnail_url && !imgFailed ? (
              <img
                src={media.thumbnail_url}
                alt={media.title}
                className="media-card__thumb"
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
              />
            ) : (
              <div className="media-card__thumb-fallback">
                <Film size={28} />
              </div>
            )}
            {durationText && (
              <span className="media-card__duration">{durationText}</span>
            )}
          </div>

          <div className="media-card__info">
            <div className="media-card__badges">
              <PlatformBadge
                platform={media.platform}
                customLabel={media.platform_label}
              />
              {media.uploader && (
                <span className="media-card__uploader">{media.uploader}</span>
              )}
            </div>
            <h2 className="media-card__title">{media.title}</h2>
          </div>
        </div>

        <div className="media-card__controls">
          <div className="media-card__type-tabs" role="tablist" aria-label="Format type">
            <button
              type="button"
              role="tab"
              aria-selected={mediaType === 'video'}
              className={`media-card__type-tab ${mediaType === 'video' ? 'is-active' : ''}`}
              disabled={videoFormats.length === 0}
              onClick={() => setMediaType('video')}
            >
              <Film size={16} />
              <span>Video ({videoFormats.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mediaType === 'audio'}
              className={`media-card__type-tab ${mediaType === 'audio' ? 'is-active' : ''}`}
              disabled={audioFormats.length === 0}
              onClick={() => setMediaType('audio')}
            >
              <Music size={16} />
              <span>Audio ({audioFormats.length})</span>
            </button>
          </div>

          {selectedFormat && (
            <div className="media-card__action-row">
              <button
                type="button"
                className="media-card__selector-btn"
                onClick={() => setSheetOpen(true)}
                aria-label="Choose format and quality"
              >
                <div className="media-card__selector-label">
                  <span className="media-card__selector-title">
                    {selectedFormat.label} · {selectedFormat.ext.toUpperCase()}
                  </span>
                  <span className="media-card__selector-sub">
                    {selectedFormat.filesize_approx
                      ? `Est. ${formatBytes(selectedFormat.filesize_approx)}`
                      : 'Tap to change quality'}
                  </span>
                </div>
                <ChevronDown size={18} />
              </button>

              <button
                type="button"
                className="btn btn-primary media-card__download-btn"
                disabled={downloading}
                onClick={() => onDownload(selectedFormat)}
              >
                {downloading ? (
                  <>
                    <Loader2 size={18} className="spin" />
                    <span>Starting...</span>
                  </>
                ) : (
                  <>
                    <Download size={18} />
                    <span>Download {selectedFormat.quality}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </motion.section>

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={`Select ${mediaType === 'video' ? 'Video' : 'Audio'} Quality`}
        subtitle={media.title}
      >
        <div className="format-list">
          {activeList.map((fmt) => {
            const isSelected = selectedFormat?.format_id === fmt.format_id;
            return (
              <button
                key={fmt.format_id}
                type="button"
                className={`format-option ${isSelected ? 'is-selected' : ''}`}
                onClick={() => {
                  setSelectedId(fmt.format_id);
                  setSheetOpen(false);
                }}
              >
                <div className="format-option__left">
                  <span className="format-option__title">{fmt.label}</span>
                  <span className="format-option__meta">
                    {fmt.filesize_approx
                      ? `Est. ${formatBytes(fmt.filesize_approx)}`
                      : 'Adaptive stream'}
                    {fmt.fps ? ` · ${fmt.fps}fps` : ''}
                  </span>
                </div>
                <div className="format-option__right">
                  <span className="format-option__ext">{fmt.ext}</span>
                  {isSelected ? (
                    <Check size={18} color="var(--accent)" />
                  ) : (
                    <SlidersHorizontal size={16} color="var(--text-tertiary)" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </>
  );
}
