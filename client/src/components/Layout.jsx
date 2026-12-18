import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  LayoutDashboard,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Layout({
  children,
  flakyCount = 0,
  topbarLeft = null,
}) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('pipewatch_theme') || 'dark');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('pipewatch_theme', theme);
  }, [theme]);

  const initials = (user?.email || 'AD').slice(0, 2).toUpperCase();
  const path = location.pathname;
  const isDashboard = path === '/';
  const isRuns = path === '/runs' || path.startsWith('/runs/');
  const isFlaky = path === '/flaky';
  const isInsights = path === '/insights';

  return (
    <div className="app-shell">
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-top">
          <div className="brand-row">
            <Link to="/" className="brand-link">
              <span className="brand-icon">
                <Activity size={16} aria-hidden="true" />
              </span>
              <span className="brand-title sidebar-label">PipeWatch</span>
            </Link>
            <button
              type="button"
              className="icon-btn sidebar-icon-btn"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={() => setCollapsed((v) => !v)}
            >
              {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            </button>
          </div>

          <nav className="nav-list" aria-label="Main navigation">
            <Link to="/" className={`nav-item ${isDashboard ? 'active' : ''}`}>
              <span className="nav-item-left">
                <LayoutDashboard size={16} className="nav-icon" aria-hidden="true" />
                <span className="sidebar-label">Dashboard</span>
              </span>
            </Link>
            <Link to="/runs" className={`nav-item ${isRuns ? 'active' : ''}`}>
              <span className="nav-item-left">
                <PlayCircle size={16} className="nav-icon" aria-hidden="true" />
                <span className="sidebar-label">Runs</span>
              </span>
            </Link>
            <Link to="/flaky" className={`nav-item ${isFlaky ? 'active' : ''}`}>
              <span className="nav-item-left">
                <AlertTriangle size={16} className="nav-icon" aria-hidden="true" />
                <span className="sidebar-label">Flaky Jobs</span>
              </span>
              {flakyCount > 0 && (
                <span className="pill pill-warning tabular sidebar-label">{flakyCount}</span>
              )}
            </Link>
            <Link to="/insights" className={`nav-item ${isInsights ? 'active' : ''}`}>
              <span className="nav-item-left">
                <Sparkles size={16} className="nav-icon" aria-hidden="true" />
                <span className="sidebar-label">Insights</span>
              </span>
            </Link>
          </nav>
        </div>

        <div className="sidebar-footer">
          <span className="dot-live" />
          <span className="sidebar-label">Webhook endpoint ready</span>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">{topbarLeft}</div>
          <div className="topbar-right">
            <button
              type="button"
              className="icon-btn"
              aria-label="Toggle color theme"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <span className="chip mono">{initials}</span>
            <span className="text-sm muted">{user?.email}</span>
            <button type="button" className="btn btn-sm" onClick={logout}>
              <LogOut size={14} aria-hidden="true" />
              Sign out
            </button>
          </div>
        </header>

        <main className="content-area">
          <div className="container">{children}</div>
        </main>
      </div>
    </div>
  );
}
