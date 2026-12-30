import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, CheckCircle2, Eye, EyeOff, Receipt } from 'lucide-react';
import { authApi } from '../api';
import { useAuth } from '../context/AuthContext';
import BrandLogo from '../components/BrandLogo';

const HIGHLIGHTS = [
  { icon: Receipt, label: 'Catat pengeluaran transparan' },
  { icon: ArrowLeftRight, label: 'Sederhanakan utang otomatis' },
  { icon: CheckCircle2, label: 'Verifikasi bukti pembayaran' },
];

export default function LoginPage() {
  const { isAuthenticated, saveSession } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={redirect} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const data = await authApi.login({
        email: email.trim(),
        password,
      });
      saveSession(data.token, data.user);
      navigate(redirect, { replace: true });
    } catch (err) {
      setError(err.message || 'Gagal masuk');
    } finally {
      setSubmitting(false);
    }
  };

  const registerLink = searchParams.get('redirect')
    ? `/register?redirect=${encodeURIComponent(redirect)}`
    : '/register';

  return (
    <div className="auth-shell">
      <section className="auth-brand-panel">
        <BrandLogo />
        <div className="auth-brand-content">
          <h1 className="auth-headline">Patungan Lebih Jelas</h1>
          <ul className="auth-points">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.label} className="auth-point">
                  <span className="auth-point-icon">
                    <Icon size={16} />
                  </span>
                  <span>{item.label}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="auth-brand-footer">SplitFair</div>
      </section>

      <section className="auth-form-panel">
        <div className="auth-form-container">
          <div className="auth-mobile-logo">
            <BrandLogo dark />
          </div>

          <div className="auth-header">
            <h2 className="auth-title">Masuk</h2>
            <p className="auth-subtitle">Akses akun SplitFair</p>
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="login-email">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                className="form-input"
                placeholder="nama@email.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="login-password">
                Kata Sandi
              </label>
              <div className="password-field">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-input"
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Lihat kata sandi"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={submitting}
            >
              {submitting ? 'Memproses...' : 'Masuk'}
            </button>
          </form>

          <div className="auth-switch">
            Belum punya akun?
            <Link to={registerLink} className="auth-switch-link">
              Daftar
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
