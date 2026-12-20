import { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../lib/auth.tsx';
import { useI18n } from '../lib/i18n.tsx';

export interface NavItem {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: number;
}

interface DashboardShellProps {
  title: string;
  subtitle: string;
  navItems: NavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  actions?: ReactNode;
  children: ReactNode;
}

export function DashboardShell({
  title,
  subtitle,
  navItems,
  activeTab,
  onTabChange,
  actions,
  children,
}: DashboardShellProps) {
  const { user, logout } = useAuth();
  const { lang, setLang, t } = useI18n();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const roleLabels: Record<string, string> = {
    farmer: 'Farmer',
    official: 'Market Official',
    trader: 'Trader',
    admin: 'Administrator',
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-surface border-r border-line sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-line">
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-tight text-forest-900 whitespace-nowrap"
          >
            AgriIntelligence
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors text-left cursor-pointer ${
                  active
                    ? 'bg-forest-800 text-white'
                    : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`font-data text-xs ${
                      active ? 'text-white/90' : 'text-danger font-semibold'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-line space-y-3">
          {/* Language Switcher */}
          <div className="flex items-center gap-1 p-1 bg-surface-muted rounded-md">
            <button
              onClick={() => setLang('en')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                lang === 'en' ? 'bg-surface text-forest-900 shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              English
            </button>
            <button
              onClick={() => setLang('te')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                lang === 'te' ? 'bg-surface text-forest-900 shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              తెలుగు
            </button>
          </div>

          {user ? (
            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink truncate">{user.fullName}</p>
                <p className="text-xs text-ink-muted truncate">
                  {roleLabels[user.role] || user.role}
                  {user.approvalStatus === 'pending' ? ' · Pending' : ''}
                </p>
              </div>
              <button
                onClick={handleLogout}
                title={t('signOut')}
                className="p-2 text-ink-muted hover:text-danger rounded-md hover:bg-surface-muted transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 pt-1">
              <Link
                to="/login"
                className="flex-1 text-center py-2 text-xs font-semibold text-forest-800 border border-line rounded-md hover:bg-surface-muted transition-colors"
              >
                {t('navSignIn')}
              </Link>
              <Link
                to="/register"
                className="flex-1 text-center py-2 text-xs font-semibold text-white bg-forest-800 rounded-md hover:bg-forest-900 transition-colors"
              >
                {t('navGetStarted')}
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-40 bg-surface border-b border-line px-4 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
            className="p-2 -ml-2 text-ink hover:bg-surface-muted rounded-md cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <Link to="/" className="font-display text-base font-bold text-forest-900 truncate">
            AgriIntelligence
          </Link>
        </div>

        <div className="flex items-center gap-1 p-0.5 bg-surface-muted rounded-md shrink-0">
          <button
            onClick={() => setLang('en')}
            className={`px-2 py-1 text-xs font-semibold rounded cursor-pointer ${
              lang === 'en' ? 'bg-surface text-forest-900' : 'text-ink-muted'
            }`}
          >
            EN
          </button>
          <button
            onClick={() => setLang('te')}
            className={`px-2 py-1 text-xs font-semibold rounded cursor-pointer ${
              lang === 'te' ? 'bg-surface text-forest-900' : 'text-ink-muted'
            }`}
          >
            తె
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-ink/40" onClick={() => setMobileOpen(false)}>
          <div
            className="w-72 max-w-[85vw] h-full bg-surface border-r border-line flex flex-col p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-line">
              <span className="font-display text-lg font-bold text-forest-900">AgriIntelligence</span>
              <button onClick={() => setMobileOpen(false)} className="p-1.5 text-ink-muted">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 py-4 space-y-1">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onTabChange(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-md text-left ${
                      active ? 'bg-forest-800 text-white' : 'text-ink-muted hover:bg-surface-muted'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="font-data text-xs">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="pt-4 border-t border-line">
              {user ? (
                <button
                  onClick={handleLogout}
                  className="w-full py-2.5 text-sm font-medium text-danger border border-line rounded-md hover:bg-surface-muted"
                >
                  {t('signOut')}
                </button>
              ) : (
                <div className="flex gap-2">
                  <Link
                    to="/login"
                    className="flex-1 text-center py-2.5 text-sm font-semibold text-forest-800 border border-line rounded-md"
                  >
                    {t('navSignIn')}
                  </Link>
                  <Link
                    to="/register"
                    className="flex-1 text-center py-2.5 text-sm font-semibold text-white bg-forest-800 rounded-md"
                  >
                    {t('navGetStarted')}
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-w-0">
        <div className="border-b border-line bg-surface">
          <div className="max-w-6xl mx-auto px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-bold tracking-tight text-ink truncate">
                {title}
              </h1>
              <p className="text-sm text-ink-muted mt-0.5">{subtitle}</p>
            </div>
            {actions && <div className="flex items-center gap-3 shrink-0">{actions}</div>}
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-6 py-7">{children}</div>
      </main>
    </div>
  );
}
