import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth.tsx';
import { useI18n } from '../lib/i18n.tsx';

export function TopNav() {
  const { user } = useAuth();
  const { t } = useI18n();

  const dashboardPath =
    user?.role === 'admin'
      ? '/admin'
      : user?.role === 'official'
      ? '/official'
      : user?.role === 'trader'
      ? '/trader'
      : '/farmer';

  return (
    <header className="sticky top-0 z-40 bg-canvas/95 backdrop-blur-sm border-b border-line">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <Link
          to="/"
          className="font-display text-lg font-bold tracking-tight text-forest-900 whitespace-nowrap shrink-0"
        >
          AgriIntelligence
        </Link>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-ink-muted">
          <Link
            to="/farmer"
            className="hover:text-forest-800 transition-colors whitespace-nowrap shrink-0"
          >
            {t('navMarkets')}
          </Link>
          <Link
            to="/farmer?tab=profit"
            className="hover:text-forest-800 transition-colors whitespace-nowrap shrink-0"
          >
            {t('navProfit')}
          </Link>
          <Link
            to="/farmer?tab=forecast"
            className="hover:text-forest-800 transition-colors whitespace-nowrap shrink-0"
          >
            {t('navForecasts')}
          </Link>
          <Link
            to={user ? dashboardPath : '/login'}
            className="hover:text-forest-800 transition-colors whitespace-nowrap shrink-0"
          >
            {user ? t('navDashboard') : t('navSignIn')}
          </Link>
        </nav>

        {/* Zone 3: Single primary action */}
        <Link
          to={user ? dashboardPath : '/register'}
          className="px-4 py-2 text-sm font-semibold text-white bg-forest-800 hover:bg-forest-900 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          {user ? t('navDashboard') : t('navGetStarted')}
        </Link>
      </div>
    </header>
  );
}
