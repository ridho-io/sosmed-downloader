import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ToastContainer } from './components/ToastContainer';
import { useDownloads } from './hooks/useDownloads';
import { usePreferences } from './hooks/usePreferences';
import { useToast } from './hooks/useToast';
import { AppShell } from './layouts/AppShell';
import { DownloadsPage } from './pages/DownloadsPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { SettingsPage } from './pages/SettingsPage';
import { AppTab } from './types/media';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const { preferences, updatePreference, toggleTheme, resetPreferences } =
    usePreferences();
  const { toasts, pushToast, dismissToast } = useToast();

  const {
    tasks,
    loading,
    activeCount,
    startDownload,
    cancelDownload,
    retryDownload,
    deleteRecord,
    clearHistory,
  } = useDownloads({
    autoSaveToBrowser: preferences.autoSaveToBrowser,
    onNotify: pushToast,
  });

  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <AppShell
        activeTab={activeTab}
        onTabChange={setActiveTab}
        activeDownloadsCount={activeCount}
        theme={preferences.theme}
        onToggleTheme={toggleTheme}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          >
            {activeTab === 'home' && (
              <HomePage
                preferences={preferences}
                recentTasks={tasks}
                onStartDownload={startDownload}
                onNavigate={setActiveTab}
                onNotify={pushToast}
              />
            )}

            {activeTab === 'downloads' && (
              <DownloadsPage
                tasks={tasks}
                loading={loading}
                onCancel={(taskId) => void cancelDownload(taskId)}
                onRetry={(taskId) => void retryDownload(taskId)}
                onDelete={(id) => void deleteRecord(id)}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'history' && (
              <HistoryPage
                tasks={tasks}
                loading={loading}
                onRetry={(taskId) => void retryDownload(taskId)}
                onCancel={(taskId) => void cancelDownload(taskId)}
                onDelete={deleteRecord}
                onClearAll={clearHistory}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsPage
                preferences={preferences}
                onUpdatePreference={updatePreference}
                onResetPreferences={resetPreferences}
                onNotify={pushToast}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </AppShell>
    </>
  );
}

export default App;
