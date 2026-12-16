import { useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { History, Search, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DownloadCard } from '../components/DownloadCard';
import { SkeletonCard } from '../components/SkeletonCard';
import { AppTab, DownloadTask } from '../types/media';
import { formatDateGroup } from '../utils/format';
import { SUPPORTED_PLATFORMS } from '../utils/platforms';
import './HistoryPage.css';

interface HistoryPageProps {
  tasks: DownloadTask[];
  loading: boolean;
  onRetry: (taskId: string) => void;
  onCancel: (taskId: string) => void;
  onDelete: (id: number) => Promise<void>;
  onClearAll: () => Promise<void>;
  onNavigate: (tab: AppTab) => void;
}

export function HistoryPage({
  tasks,
  loading,
  onRetry,
  onCancel,
  onDelete,
  onClearAll,
  onNavigate,
}: HistoryPageProps) {
  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [busyClear, setBusyClear] = useState(false);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((item) => {
      if (platformFilter !== 'all' && item.platform !== platformFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        item.platform_label.toLowerCase().includes(q)
      );
    });
  }, [tasks, search, platformFilter]);

  const grouped = useMemo(() => {
    const map = new Map<string, DownloadTask[]>();
    for (const item of filteredTasks) {
      const label = formatDateGroup(item.created_at);
      const bucket = map.get(label) || [];
      bucket.push(item);
      map.set(label, bucket);
    }
    return Array.from(map.entries());
  }, [filteredTasks]);

  const handleConfirmClear = async () => {
    setBusyClear(true);
    try {
      await onClearAll();
      setConfirmClearOpen(false);
    } finally {
      setBusyClear(false);
    }
  };

  const handleConfirmDeleteSingle = async () => {
    if (pendingDeleteId == null) return;
    setBusyClear(true);
    try {
      await onDelete(pendingDeleteId);
      setPendingDeleteId(null);
    } finally {
      setBusyClear(false);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-header__title">History</h1>
          <p className="page-header__sub">
            {tasks.length} saved record{tasks.length === 1 ? '' : 's'}
          </p>
        </div>

        {tasks.length > 0 && (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => setConfirmClearOpen(true)}
          >
            <Trash2 size={15} />
            <span>Clear</span>
          </button>
        )}
      </div>

      <div className="history-controls">
        <div className="search-box">
          <Search size={18} className="search-box__icon" />
          <input
            type="search"
            className="search-box__input"
            placeholder="Search by title, platform, or link..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search download history"
          />
          {search && (
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => setSearch('')}
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div className="filter-chips" role="tablist" aria-label="Filter by platform">
          <button
            type="button"
            role="tab"
            aria-selected={platformFilter === 'all'}
            className={`filter-chip ${platformFilter === 'all' ? 'is-active' : ''}`}
            onClick={() => setPlatformFilter('all')}
          >
            All
          </button>
          {SUPPORTED_PLATFORMS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={platformFilter === p.id}
              className={`filter-chip ${platformFilter === p.id ? 'is-active' : ''}`}
              onClick={() => setPlatformFilter(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {loading && tasks.length === 0 ? (
        <div className="history-group__list">
          <SkeletonCard compact />
          <SkeletonCard compact />
        </div>
      ) : grouped.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-state__icon">
            <History size={26} />
          </div>
          <h2 className="empty-state__title">
            {tasks.length === 0 ? 'No download history yet' : 'No matching items'}
          </h2>
          <p className="empty-state__text">
            {tasks.length === 0
              ? 'Your completed and past downloads will appear here grouped by date.'
              : 'Try adjusting your search text or platform filter.'}
          </p>
          {tasks.length === 0 ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onNavigate('home')}
            >
              Start Downloading
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setSearch('');
                setPlatformFilter('all');
              }}
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="history-groups">
          {grouped.map(([dateLabel, items]) => (
            <section key={dateLabel} className="history-group">
              <h2 className="history-group__title">{dateLabel}</h2>
              <div className="history-group__list">
                <AnimatePresence initial={false}>
                  {items.map((task) => (
                    <DownloadCard
                      key={task.task_id}
                      task={task}
                      onCancel={onCancel}
                      onRetry={onRetry}
                      onDelete={(id) => setPendingDeleteId(id)}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </section>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear download history?"
        message="This removes all finished history records and deletes any remaining temporary files from the server."
        confirmLabel="Clear History"
        variant="danger"
        loading={busyClear}
        onConfirm={handleConfirmClear}
        onCancel={() => setConfirmClearOpen(false)}
      />

      <ConfirmDialog
        open={pendingDeleteId !== null}
        title="Delete record?"
        message="This record and its temporary file (if still cached) will be removed."
        confirmLabel="Delete"
        variant="danger"
        loading={busyClear}
        onConfirm={handleConfirmDeleteSingle}
        onCancel={() => setPendingDeleteId(null)}
      />
    </div>
  );
}
