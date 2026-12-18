import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Activity, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to sign in. Check your credentials and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-wrap">
        <div className="login-brand">
          <div className="brand-icon" style={{ width: 40, height: 40, borderRadius: 8 }}>
            <Activity size={20} aria-hidden="true" />
          </div>
          <h1 className="page-title" style={{ fontSize: 22, lineHeight: '30px' }}>
            Sign in to PipeWatch
          </h1>
          <p className="muted" style={{ margin: 0 }}>
            Monitor GitHub Actions health, build duration, and flaky jobs.
          </p>
        </div>

        <section className="login-card">
          {error && (
            <div className="alert-banner" role="alert">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertCircle size={16} className="text-failure" aria-hidden="true" />
                <span className="text-failure" style={{ fontSize: 13, fontWeight: 500 }}>
                  {error}
                </span>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="section-stack" style={{ gap: 16 }}>
            <div className="field-group">
              <label htmlFor="email" className="field-label">
                Work email
              </label>
              <input
                id="email"
                type="email"
                className="control-input"
                placeholder="admin@pipewatch.local"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label htmlFor="password" className="field-label">
                Password
              </label>
              <div className="password-wrap">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className="control-input"
                  style={{ paddingRight: 38 }}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <p className="muted text-sm" style={{ margin: 0, textAlign: 'center' }}>
            Use the seeded admin account from <span className="mono">server/.env</span>.
          </p>
        </section>
      </div>
    </main>
  );
}
