import { AnimatePresence } from 'framer-motion';
import { Download, Plus } from 'lucide-react';
import { DownloadCard } from '../components/DownloadCard';
import { SkeletonCard } from '../components/SkeletonCard';
import { AppTab, DownloadTask } from '../types/media';
import './DownloadsPage.css';

interface DownloadsPageProps {
  tasks: DownloadTask[];
  loading: boolean;
  onCancel: (taskId: string) => void;
  onRetry: (taskId: string) => void;
  onDelete: (id: number) => void;
  onNavigate: (tab: AppTab) => void;
}

export function DownloadsPage({
  tasks,
  loading,
  onCancel,
  onRetry,
  onDelete,
  onNavigate,
}: DownloadsPageProps) {
  const activeTasks = tasks.filter((t) =>
    ['queued', 'downloading', 'processing'].includes(t.status)
  );
  const finishedTasks = tasks
    .filter((t) => !['queued', 'downloading', 'processing'].includes(t.status))
    .slice(0, 20);

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-header__title">Downloads</h1>
          <p className="page-header__sub">
            {activeTasks.length > 0
              ? `${activeTasks.length} active transfer${activeTasks.length > 1 ? 's' : ''}`
              : 'Track active transfers and completed files'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => onNavigate('home')}
        >
          <Plus size={16} />
          <span>New</span>
        </button>
      </div>

      {loading && tasks.length === 0 ? (
        <div className="downloads-list">
          <SkeletonCard compact />
          <SkeletonCard compact />
        </div>
      ) : tasks.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-state__icon">
            <Download size={26} />
          </div>
          <h2 className="empty-state__title">No active downloads</h2>
          <p className="empty-state__text">
            Paste a link on Home and pick a format to watch real-time download
            progress here.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onNavigate('home')}
          >
            Fetch Media
          </button>
        </div>
      ) : (
        <>
          {activeTasks.length > 0 && (
            <section className="downloads-group">
              <h2 className="downloads-group__label">
                Active ({activeTasks.length})
              </h2>
              <div className="downloads-list">
                <AnimatePresence initial={false}>
                  {activeTasks.map((task) => (
                    <DownloadCard
                      key={task.task_id}
                      task={task}
                      onCancel={onCancel}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </section>
          )}

          {finishedTasks.length > 0 && (
            <section className="downloads-group">
              <h2 className="downloads-group__label">
                Completed &amp; Recent ({finishedTasks.length})
              </h2>
              <div className="downloads-list">
                <AnimatePresence initial={false}>
                  {finishedTasks.map((task) => (
                    <DownloadCard
                      key={task.task_id}
                      task={task}
                      onRetry={onRetry}
                      onDelete={onDelete}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
