import {
  DownloadTask,
  ExtractResponse,
  HealthResponse,
  HistoryResponse,
  MediaType,
  PlatformId,
} from '../types/media';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code = 'HTTP_ERROR';
    try {
      const data = await res.json();
      if (data?.error?.message) {
        message = data.error.message;
        code = data.error.code || code;
      } else if (typeof data?.detail === 'string') {
        message = data.detail;
      } else if (data?.detail?.message) {
        message = data.detail.message;
      }
    } catch {
      // ignore json parse errors
    }
    throw new ApiError(message, res.status, code);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export interface StartDownloadPayload {
  url: string;
  format_id: string;
  media_type: MediaType;
  quality: string;
  ext: string;
  title?: string;
  thumbnail_url?: string | null;
  platform?: PlatformId;
  duration_seconds?: number | null;
}

export const api = {
  health: () => request<HealthResponse>('/api/health'),

  extract: (url: string) =>
    request<ExtractResponse>('/api/extract', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),

  startDownload: (payload: StartDownloadPayload) =>
    request<DownloadTask>('/api/download', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDownload: (taskId: string) =>
    request<DownloadTask>(`/api/download/${encodeURIComponent(taskId)}`),

  cancelDownload: (taskId: string) =>
    request<DownloadTask>(`/api/download/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
    }),

  retryDownload: (taskId: string) =>
    request<DownloadTask>(`/api/download/${encodeURIComponent(taskId)}/retry`, {
      method: 'POST',
    }),

  getFileUrl: (taskId: string) =>
    `${API_BASE}/api/download/${encodeURIComponent(taskId)}/file`,

  getHistory: (params?: { search?: string; platform?: string; status?: string; limit?: number }) => {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.platform && params.platform !== 'all') query.set('platform', params.platform);
    if (params?.status) query.set('status', params.status);
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return request<HistoryResponse>(`/api/history${qs ? `?${qs}` : ''}`);
  },

  deleteHistoryItem: (id: number | string) =>
    request<void>(`/api/history/${encodeURIComponent(String(id))}`, {
      method: 'DELETE',
    }),

  clearHistory: () =>
    request<void>('/api/history', {
      method: 'DELETE',
    }),
};

export function getWebSocketUrl(): string {
  if (API_BASE) {
    return `${API_BASE.replace(/^http/i, 'ws')}/ws/downloads`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/downloads`;
}
