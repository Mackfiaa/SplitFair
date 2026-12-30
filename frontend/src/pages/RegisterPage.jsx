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

export default function RegisterPage() {
  const { isAuthenticated, saveSession } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/dashboard';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={redirect} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (password.length < 6) {
      setError('Kata sandi minimal 6 karakter');
      return;
    }

    if (password !== confirmPassword) {
      setError('Konfirmasi kata sandi berbeda');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        password,
        bank_name: bankName.trim() || undefined,
        account_number: accountNumber.trim() || undefined,
        account_holder: accountNumber.trim() ? name.trim() : undefined,
      };
      const data = await authApi.register(payload);
      saveSession(data.token, data.user);
      navigate(redirect, { replace: true });
    } catch (err) {
      setError(err.message || 'Gagal mendaftar');
    } finally {
      setSubmitting(false);
    }
  };

  const loginLink = searchParams.get('redirect')
    ? `/login?redirect=${encodeURIComponent(redirect)}`
    : '/login';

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
            <h2 className="auth-title">Daftar Akun</h2>
            <p className="auth-subtitle">Buat akun baru</p>
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="reg-name">
                Nama Lengkap
              </label>
              <input
                id="reg-name"
                type="text"
                className="form-input"
                placeholder="Fian Mackfia"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-email">
                Email
              </label>
              <input
                id="reg-email"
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
              <label className="form-label" htmlFor="reg-password">
                Kata Sandi
              </label>
              <div className="password-field">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-input"
                  placeholder="Minimal 6 karakter"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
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

            <div className="form-group">
              <label className="form-label" htmlFor="reg-confirm">
                Konfirmasi Kata Sandi
              </label>
              <div className="password-field">
                <input
                  id="reg-confirm"
                  type={showConfirm ? 'text' : 'password'}
                  className="form-input"
                  placeholder="Ulangi kata sandi"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  aria-label="Lihat konfirmasi kata sandi"
                >
                  {showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <div className="auth-optional-grid">
              <div className="form-group">
                <label className="form-label" htmlFor="reg-bank">
                  Bank / E-Wallet
                  <span className="form-label-optional">(Opsional)</span>
                </label>
                <input
                  id="reg-bank"
                  type="text"
                  className="form-input"
                  placeholder="BCA / GoPay"
                  value={bankName}
                  onChange={(event) => setBankName(event.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-account">
                  No. Rekening
                  <span className="form-label-optional">(Opsional)</span>
                </label>
                <input
                  id="reg-account"
                  type="text"
                  className="form-input"
                  placeholder="1234567890"
                  value={accountNumber}
                  onChange={(event) => setAccountNumber(event.target.value)}
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={submitting}
            >
              {submitting ? 'Mendaftar...' : 'Daftar'}
            </button>
          </form>

          <div className="auth-switch">
            Sudah punya akun?
            <Link to={loginLink} className="auth-switch-link">
              Masuk
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
