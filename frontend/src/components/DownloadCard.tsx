import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Film,
  Loader2,
  Play,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { DownloadTask } from '../types/media';
import {
  formatBytes,
  formatEta,
  formatRelativeTime,
  formatSpeed,
} from '../utils/format';
import { triggerFileDownload } from '../hooks/useDownloads';
import { PlatformBadge } from './PlatformBadge';
import './DownloadCard.css';

interface DownloadCardProps {
  task: DownloadTask;
  compact?: boolean;
  onCancel?: (taskId: string) => void;
  onRetry?: (taskId: string) => void;
  onDelete?: (id: number) => void;
}

export function DownloadCard({
  task,
  compact = false,
  onCancel,
  onRetry,
  onDelete,
}: DownloadCardProps) {
  const [imgError, setImgError] = useState(false);

  const isActive =
    task.status === 'queued' ||
    task.status === 'downloading' ||
    task.status === 'processing';

  const statusLabel =
    task.status === 'processing'
      ? 'Processing'
      : task.status.charAt(0).toUpperCase() + task.status.slice(1);

  const renderStatusIcon = () => {
    switch (task.status) {
      case 'downloading':
      case 'processing':
        return <Loader2 size={13} className="spin" />;
      case 'completed':
        return <CheckCircle2 size={13} />;
      case 'failed':
        return <AlertCircle size={13} />;
      default:
        return <Clock size={13} />;
    }
  };

  const progressPct = Math.min(100, Math.max(0, Math.round(task.progress || 0)));

  return (
    <motion.article
      layout
      className={`card download-card ${compact ? 'download-card--compact' : ''}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.2 }}
    >
      <div className="download-card__top">
        <div className="download-card__thumb">
          {task.thumbnail_url && !imgError ? (
            <>
              <img
                src={task.thumbnail_url}
                alt={task.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
              />
              {task.media_type === 'video' && (
                <span className="download-card__play-dot" aria-hidden="true">
                  <Play size={11} fill="#FFFFFF" />
                </span>
              )}
            </>
          ) : (
            <Film size={20} />
          )}
        </div>

        <div className="download-card__body">
          <div className="download-card__title" title={task.title}>
            {task.title}
          </div>
          <div className="download-card__meta-row">
            <PlatformBadge
              platform={task.platform}
              customLabel={task.platform_label}
              inline
            />
            <span className="download-card__dot-sep" aria-hidden="true">•</span>
            <span>
              {task.quality} · {task.ext.toUpperCase()}
            </span>
            {task.filesize_bytes ? (
              <>
                <span className="download-card__dot-sep" aria-hidden="true">•</span>
                <span>{formatBytes(task.filesize_bytes)}</span>
              </>
            ) : (
              <>
                <span className="download-card__dot-sep" aria-hidden="true">•</span>
                <span>{formatRelativeTime(task.created_at)}</span>
              </>
            )}
          </div>
        </div>

        <div className="download-card__right-compact">
          <span className={`status-pill status-pill--${task.status}`}>
            {renderStatusIcon()}
            <span className={compact ? 'status-pill--compact-text' : ''}>
              {statusLabel}
            </span>
          </span>

          {compact && task.status === 'completed' && task.file_available && (
            <button
              type="button"
              className="download-card__quick-save"
              onClick={() =>
                triggerFileDownload(api.getFileUrl(task.task_id), task.filename)
              }
              aria-label={`Save ${task.title}`}
            >
              <Download size={16} />
            </button>
          )}
        </div>
      </div>

      {isActive && (
        <div className="download-card__progress-wrap">
          <div
            className="download-card__progress-track"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="download-card__progress-fill"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>
          <div className="download-card__progress-stats">
            <span>
              {task.status === 'queued'
                ? 'Waiting in queue...'
                : task.status === 'processing'
                ? 'Finalizing media...'
                : [
                    formatSpeed(task.speed_bytes_per_sec),
                    formatEta(task.eta_seconds),
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Downloading...'}
            </span>
            <strong>{progressPct}%</strong>
          </div>
        </div>
      )}

      {!compact && task.status === 'failed' && task.error_message && (
        <div className="download-card__error">{task.error_message}</div>
      )}

      {!compact && (
        <div className="download-card__actions">
          {isActive && onCancel && (
            <button
              type="button"
              className="btn btn-secondary btn-sm btn-main"
              onClick={() => onCancel(task.task_id)}
            >
              <X size={16} />
              <span>Cancel</span>
            </button>
          )}

          {task.status === 'completed' && task.file_available && (
            <button
              type="button"
              className="btn btn-primary btn-sm btn-main"
              onClick={() =>
                triggerFileDownload(api.getFileUrl(task.task_id), task.filename)
              }
            >
              <Download size={16} />
              <span>Save File</span>
            </button>
          )}

          {(task.status === 'failed' ||
            task.status === 'cancelled' ||
            (task.status === 'completed' && !task.file_available)) &&
            onRetry && (
              <button
                type="button"
                className="btn btn-secondary btn-sm btn-main"
                onClick={() => onRetry(task.task_id)}
              >
                <RotateCcw size={16} />
                <span>
                  {task.status === 'completed' ? 'Download Again' : 'Retry'}
                </span>
              </button>
            )}

          {!isActive && onDelete && (
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => onDelete(task.id)}
              aria-label={`Delete ${task.title} from history`}
            >
              <Trash2 size={17} />
            </button>
          )}
        </div>
      )}
    </motion.article>
  );
}
