import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TopNav } from '../components/TopNav.tsx';
import { api, getErrorMessage } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';

export function LoginPage() {
  const { loginWithSession } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // First-run admin claim state (only shown if no admin is configured on server yet)
  const [adminClaimed, setAdminClaimed] = useState(true);
  const [showAdminSetup, setShowAdminSetup] = useState(false);
  const [adminName, setAdminName] = useState('Platform Administrator');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [setupMsg, setSetupMsg] = useState('');

  useEffect(() => {
    api
      .get('/auth/setup-status')
      .then((res) => {
        setAdminClaimed(Boolean(res.data.adminClaimed));
      })
      .catch(() => undefined);
  }, []);

  const redirectForRole = (role: string) => {
    if (role === 'admin') navigate('/admin');
    else if (role === 'official') navigate('/official');
    else if (role === 'trader') navigate('/trader');
    else navigate('/farmer');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/auth/login', { email, password });
      loginWithSession(res.data.token, res.data.user);
      redirectForRole(res.data.user.role);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleClaimAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSetupMsg('');
    setLoading(true);
    try {
      const res = await api.post('/auth/bootstrap-admin', {
        fullName: adminName,
        email: adminEmail,
        password: adminPassword,
      });
      setSetupMsg('Administrator account created and locked. Signing you in...');
      loginWithSession(res.data.token, res.data.user);
      navigate('/admin');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas">
      <TopNav />
      <div className="max-w-lg mx-auto px-6 py-12 lg:py-16">
        <div className="bg-surface border border-line rounded-xl p-7 lg:p-8">
          <h1 className="font-display text-2xl font-bold text-ink">
            {showAdminSetup ? 'First-Run Administrator Setup' : 'Sign in to AgriIntelligence'}
          </h1>
          <p className="text-sm text-ink-muted mt-1.5">
            {showAdminSetup
              ? 'No administrator account is configured yet. Create the primary administrator credentials once; this setup locks immediately afterwards.'
              : 'Access your farmer dashboard, official yard desk, trader quotes, or administration console.'}
          </p>

          {error && (
            <div className="mt-5 p-3.5 text-sm text-danger bg-[#fdf2f2] border border-[#f2c6c6] rounded-md">
              {error}
            </div>
          )}
          {setupMsg && (
            <div className="mt-5 p-3.5 text-sm text-positive bg-forest-50 border border-[#b7dcc6] rounded-md">
              {setupMsg}
            </div>
          )}

          {!showAdminSetup ? (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md focus:outline-none focus:ring-2 focus:ring-forest-800"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md focus:outline-none focus:ring-2 focus:ring-forest-800"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-sm font-semibold text-white bg-forest-800 hover:bg-forest-900 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleClaimAdmin} className="mt-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md focus:outline-none focus:ring-2 focus:ring-forest-800"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">Admin Email</label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@yourdomain.org"
                  className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md focus:outline-none focus:ring-2 focus:ring-forest-800"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">
                  Admin Password (min 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Choose a strong password"
                  className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line rounded-md focus:outline-none focus:ring-2 focus:ring-forest-800"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-sm font-semibold text-white bg-forest-800 hover:bg-forest-900 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
              >
                {loading ? 'Creating admin account...' : 'Claim Administrator Account'}
              </button>
              <button
                type="button"
                onClick={() => setShowAdminSetup(false)}
                className="w-full py-2 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                Back to standard sign in
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-line flex flex-col gap-3 text-sm text-ink-muted">
            <p>
              New to AgriIntelligence?{' '}
              <Link to="/register" className="font-semibold text-forest-800 hover:underline">
                Create an account
              </Link>
            </p>
            <p>
              Just exploring prices?{' '}
              <Link to="/farmer" className="font-semibold text-forest-800 hover:underline">
                Open public Farmer Market Intelligence
              </Link>
            </p>
            {!adminClaimed && !showAdminSetup && (
              <div className="pt-2 border-t border-line">
                <button
                  type="button"
                  onClick={() => setShowAdminSetup(true)}
                  className="text-xs font-semibold text-caution hover:underline cursor-pointer"
                >
                  First-time setup: claim administrator account
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
