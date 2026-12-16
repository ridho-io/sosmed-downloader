export type PlatformId =
  | 'youtube'
  | 'tiktok'
  | 'instagram'
  | 'facebook'
  | 'x'
  | 'pinterest'
  | 'reddit'
  | 'other';

export type MediaType = 'video' | 'audio';

export type DownloadStatus =
  | 'queued'
  | 'downloading'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface MediaFormat {
  format_id: string;
  label: string;
  quality: string;
  height: number | null;
  ext: string;
  media_type: MediaType;
  filesize_approx: number | null;
  has_audio: boolean;
  fps: number | null;
}

export interface ExtractResponse {
  url: string;
  canonical_url: string;
  platform: PlatformId;
  platform_label: string;
  media_id: string | null;
  title: string;
  uploader: string | null;
  duration_seconds: number | null;
  duration_formatted: string | null;
  thumbnail_url: string | null;
  is_live: boolean;
  formats: MediaFormat[];
}

export interface DownloadTask {
  id: number;
  task_id: string;
  url: string;
  platform: PlatformId;
  platform_label: string;
  title: string;
  thumbnail_url: string | null;
  duration_seconds: number | null;
  media_type: MediaType;
  quality: string;
  ext: string;
  format_id: string;
  status: DownloadStatus;
  progress: number;
  speed_bytes_per_sec: number | null;
  eta_seconds: number | null;
  downloaded_bytes: number | null;
  total_bytes: number | null;
  filesize_bytes: number | null;
  filename: string | null;
  file_available: boolean;
  error_message: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  expires_at: string | null;
}

export interface HistoryResponse {
  items: DownloadTask[];
  total: number;
}

export interface StorageStats {
  files_count: number;
  total_bytes: number;
  max_storage_bytes: number;
  ttl_minutes: number;
}

export interface HealthResponse {
  status: string;
  version: string;
  ffmpeg_available: boolean;
  yt_dlp_version: string;
  active_downloads: number;
  max_concurrent_downloads: number;
  storage: StorageStats;
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  defaultQuality: string;
  defaultFormat: 'mp4' | 'webm' | 'mp3' | 'm4a';
  autoSaveToBrowser: boolean;
  showRecentOnHome: boolean;
}

export type AppTab = 'home' | 'downloads' | 'history' | 'settings';
