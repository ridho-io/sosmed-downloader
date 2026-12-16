import { ReactNode } from 'react';
import { motion } from 'framer-motion';
import {
  Download,
  History,
  Home,
  Moon,
  Settings,
  Sun,
  Zap,
} from 'lucide-react';
import { AppTab } from '../types/media';
import './AppShell.css';

interface AppShellProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  activeDownloadsCount: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  children: ReactNode;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'downloads', label: 'Downloads', icon: Download },
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell({
  activeTab,
  onTabChange,
  activeDownloadsCount,
  theme,
  onToggleTheme,
  children,
}: AppShellProps) {
  return (
    <div className="app-shell">
      {/* Compact Mobile Header */}
      <header className="mobile-header">
        <button
          type="button"
          className="brand"
          onClick={() => onTabChange('home')}
          aria-label="Fetchly Home"
        >
          <span className="brand__mark">
            <Zap size={18} strokeWidth={2.4} />
          </span>
          <span className="brand__name">Fetchly</span>
        </button>

        <button
          type="button"
          className="glass-circle-btn"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
        >
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
        </button>
      </header>

      {/* Tablet Top Navigation */}
      <header className="tablet-nav">
        <button
          type="button"
          className="brand"
          onClick={() => onTabChange('home')}
        >
          <span className="brand__mark">
            <Zap size={18} strokeWidth={2.4} />
          </span>
          <span className="brand__name">Fetchly</span>
        </button>

        <nav className="tablet-nav__links" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`tablet-nav__btn ${isActive ? 'is-active' : ''}`}
                onClick={() => onTabChange(item.id)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
                {item.id === 'downloads' && activeDownloadsCount > 0 && (
                  <span className="tablet-nav__badge">{activeDownloadsCount}</span>
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          className="glass-circle-btn"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
        >
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
        </button>
      </header>

      {/* Desktop Frosted Glass Sidebar */}
      <aside className="desktop-sidebar">
        <div className="desktop-sidebar__top">
          <div className="desktop-sidebar__brand">
            <button
              type="button"
              className="brand"
              onClick={() => onTabChange('home')}
            >
              <span className="brand__mark">
                <Zap size={18} strokeWidth={2.4} />
              </span>
              <span className="brand__name">Fetchly</span>
            </button>
          </div>

          <nav className="desktop-sidebar__nav" aria-label="Sidebar navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`sidebar-nav__btn ${isActive ? 'is-active' : ''}`}
                  onClick={() => onTabChange(item.id)}
                >
                  <span className="sidebar-nav__left">
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'downloads' && activeDownloadsCount > 0 && (
                    <span className="tablet-nav__badge">
                      {activeDownloadsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="desktop-sidebar__bottom">
          <div className="sidebar-theme-row">
            <span className="sidebar-theme-row__label">
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
              <span>Dark Mode</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={theme === 'dark'}
              aria-label="Toggle dark mode"
              className={`sidebar-switch ${theme === 'dark' ? 'is-on' : ''}`}
              onClick={onToggleTheme}
            >
              <span className="sidebar-switch__thumb" />
            </button>
          </div>

          <div className="sidebar-promo-card">
            <div className="sidebar-promo-card__title">Fast. Simple. Reliable.</div>
            <p className="sidebar-promo-card__text">
              Save publicly accessible media with ease.
            </p>
          </div>
        </div>
      </aside>

      {/* Workspace (Desktop top utility bar + Main Page Content) */}
      <div className="app-workspace">
        <div className="desktop-topbar">
          <div className="theme-pill-toggle" role="group" aria-label="Theme switcher">
            <button
              type="button"
              className={`theme-pill-toggle__btn ${theme === 'light' ? 'is-active' : ''}`}
              onClick={() => theme === 'dark' && onToggleTheme()}
              aria-label="Light mode"
            >
              <Sun size={16} />
            </button>
            <button
              type="button"
              className={`theme-pill-toggle__btn ${theme === 'dark' ? 'is-active' : ''}`}
              onClick={() => theme === 'light' && onToggleTheme()}
              aria-label="Dark mode"
            >
              <Moon size={16} />
            </button>
          </div>
        </div>

        <main className="app-main">{children}</main>
      </div>

      {/* Mobile Floating Liquid Glass Bottom Navigation */}
      <nav className="bottom-nav" aria-label="Bottom navigation">
        <div className="bottom-nav__list">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`bottom-nav__item ${isActive ? 'is-active' : ''}`}
                onClick={() => onTabChange(item.id)}
                aria-current={isActive ? 'page' : undefined}
              >
                {isActive && (
                  <motion.span
                    layoutId="bottomNavPill"
                    className="bottom-nav__pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  />
                )}
                <span className="bottom-nav__icon-wrap">
                  <Icon size={20} strokeWidth={isActive ? 2.3 : 1.9} />
                  {item.id === 'downloads' && activeDownloadsCount > 0 && (
                    <span className="nav-badge">{activeDownloadsCount}</span>
                  )}
                </span>
                <span className="bottom-nav__label">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
