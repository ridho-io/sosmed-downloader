import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, getWebSocketUrl, StartDownloadPayload } from '../services/api';
import { DownloadTask } from '../types/media';

interface UseDownloadsOptions {
  autoSaveToBrowser: boolean;
  onNotify: (title: string, variant: 'success' | 'error' | 'info', message?: string) => void;
}

export function triggerFileDownload(url: string, filename?: string | null) {
  const link = document.createElement('a');
  link.href = url;
  if (filename) {
    link.download = filename;
  }
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function useDownloads({ autoSaveToBrowser, onNotify }: UseDownloadsOptions) {
  const [tasks, setTasks] = useState<DownloadTask[]>([]);
  const [loading, setLoading] = useState(true);
  const previousStatusRef = useRef<Map<string, string>>(new Map());
  const autoSavedRef = useRef<Set<string>>(new Set());
  const autoSaveRef = useRef(autoSaveToBrowser);
  autoSaveRef.current = autoSaveToBrowser;

  const syncTransitions = useCallback(
    (incoming: DownloadTask[]) => {
      for (const task of incoming) {
        const prevStatus = previousStatusRef.current.get(task.task_id);
        if (
          prevStatus &&
          prevStatus !== 'completed' &&
          task.status === 'completed'
        ) {
          onNotify('Download ready', 'success', task.title);
          if (
            autoSaveRef.current &&
            task.file_available &&
            !autoSavedRef.current.has(task.task_id)
          ) {
            autoSavedRef.current.add(task.task_id);
            triggerFileDownload(api.getFileUrl(task.task_id), task.filename);
          }
        } else if (
          prevStatus &&
          prevStatus !== 'failed' &&
          task.status === 'failed'
        ) {
          onNotify(
            'Download failed',
            'error',
            task.error_message || 'Unable to download media.'
          );
        }
        previousStatusRef.current.set(task.task_id, task.status);
      }
    },
    [onNotify]
  );

  const refreshHistory = useCallback(async () => {
    try {
      const res = await api.getHistory({ limit: 100 });
      syncTransitions(res.items);
      setTasks(res.items);
    } catch {
      // silent during background refresh; explicit actions surface errors
    } finally {
      setLoading(false);
    }
  }, [syncTransitions]);

  useEffect(() => {
    void refreshHistory();
  }, [refreshHistory]);

  // WebSocket live updates with reconnect
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      try {
        ws = new WebSocket(getWebSocketUrl());
        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data) as {
              type?: string;
              task?: DownloadTask;
            };
            if (payload.type === 'task_update' && payload.task) {
              const updated = payload.task;
              syncTransitions([updated]);
              setTasks((prev) => {
                const idx = prev.findIndex((t) => t.task_id === updated.task_id);
                if (idx === -1) {
                  return [updated, ...prev];
                }
                const next = [...prev];
                next[idx] = updated;
                return next;
              });
            }
          } catch {
            // ignore malformed frames
          }
        };
        ws.onclose = () => {
          if (!unmounted) {
            reconnectTimer = window.setTimeout(connect, 3000);
          }
        };
        ws.onerror = () => {
          ws?.close();
        };
      } catch {
        reconnectTimer = window.setTimeout(connect, 4000);
      }
    };

    connect();
    return () => {
      unmounted = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [syncTransitions]);

  const activeCount = useMemo(
    () =>
      tasks.filter((t) =>
        ['queued', 'downloading', 'processing'].includes(t.status)
      ).length,
    [tasks]
  );

  // Fallback polling while active tasks are running
  useEffect(() => {
    if (activeCount === 0) return;
    const interval = window.setInterval(() => {
      void refreshHistory();
    }, 2000);
    return () => window.clearInterval(interval);
  }, [activeCount, refreshHistory]);

  const startDownload = useCallback(
    async (payload: StartDownloadPayload) => {
      const created = await api.startDownload(payload);
      previousStatusRef.current.set(created.task_id, created.status);
      setTasks((prev) => [created, ...prev.filter((t) => t.task_id !== created.task_id)]);
      onNotify('Download started', 'info', `${created.title} (${created.quality})`);
      return created;
    },
    [onNotify]
  );

  const cancelDownload = useCallback(
    async (taskId: string) => {
      const updated = await api.cancelDownload(taskId);
      previousStatusRef.current.set(updated.task_id, updated.status);
      setTasks((prev) =>
        prev.map((t) => (t.task_id === taskId ? updated : t))
      );
      onNotify('Download cancelled', 'info', updated.title);
      return updated;
    },
    [onNotify]
  );

  const retryDownload = useCallback(
    async (taskId: string) => {
      const updated = await api.retryDownload(taskId);
      previousStatusRef.current.set(updated.task_id, updated.status);
      autoSavedRef.current.delete(updated.task_id);
      setTasks((prev) =>
        prev.map((t) => (t.task_id === taskId ? updated : t))
      );
      onNotify('Retrying download', 'info', updated.title);
      return updated;
    },
    [onNotify]
  );

  const deleteRecord = useCallback(
    async (id: number) => {
      await api.deleteHistoryItem(id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
      onNotify('Removed from history', 'info');
    },
    [onNotify]
  );

  const clearHistory = useCallback(async () => {
    await api.clearHistory();
    await refreshHistory();
    onNotify('History cleared', 'success');
  }, [onNotify, refreshHistory]);

  return {
    tasks,
    loading,
    activeCount,
    refreshHistory,
    startDownload,
    cancelDownload,
    retryDownload,
    deleteRecord,
    clearHistory,
  };
}
