import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { authApi } from '../api';
import { useAuth } from '../context/AuthContext';

export default function SettingsPage() {
  const { user, syncUser } = useAuth();
  const [name, setName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      setLoading(true);
      setError('');
      try {
        const data = await authApi.me();
        if (!active) {
          return;
        }
        const profile = data.user || {};
        setName(profile.name || '');
        setBankName(profile.bank_name || '');
        setAccountNumber(profile.account_number || '');
        setAccountHolder(profile.account_holder || '');
      } catch (err) {
        if (active) {
          setError(err.message || 'Gagal memuat profil');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadProfile();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!name.trim()) {
      setError('Nama wajib diisi');
      return;
    }

    setSaving(true);
    try {
      await authApi.updateMe({
        name: name.trim(),
        bank_name: bankName.trim() || null,
        account_number: accountNumber.trim() || null,
        account_holder: accountHolder.trim() || null,
      });
      await syncUser();
      setSuccess('Profil berhasil disimpan');
    } catch (err) {
      setError(err.message || 'Gagal menyimpan profil');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <header className="page-header">
        <div className="page-header-left">
          <div className="page-breadcrumb">
            <span>SplitFair</span>
            <span>/</span>
            <span className="page-breadcrumb-current">Pengaturan</span>
          </div>
          <div className="page-title-row">
            <h1 className="page-title">Pengaturan</h1>
          </div>
        </div>
      </header>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {success && (
        <div className="alert alert-success" style={{ marginBottom: 16 }}>
          {success}
        </div>
      )}

      {loading ? (
        <div className="card loading-box">Memuat profil...</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="settings-grid">
            <section className="card detail-card">
              <h2 className="detail-card-title">Profil Akun</h2>
              <div className="settings-form">
                <div className="form-group">
                  <label className="form-label" htmlFor="set-name">
                    Nama Lengkap
                  </label>
                  <input
                    id="set-name"
                    type="text"
                    className="form-input"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="set-email">
                    Email
                  </label>
                  <input
                    id="set-email"
                    type="email"
                    className="form-input"
                    value={(user && user.email) || ''}
                    disabled
                  />
                </div>
              </div>
            </section>

            <section className="card detail-card">
              <h2 className="detail-card-title">Info Rekening</h2>
              <div className="settings-form">
                <div className="form-group">
                  <label className="form-label" htmlFor="set-bank">
                    Bank / E-Wallet
                  </label>
                  <input
                    id="set-bank"
                    type="text"
                    className="form-input"
                    placeholder="BCA / GoPay / OVO"
                    value={bankName}
                    onChange={(event) => setBankName(event.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="set-account">
                    No. Rekening
                  </label>
                  <input
                    id="set-account"
                    type="text"
                    className="form-input tabular-nums"
                    placeholder="1234567890"
                    value={accountNumber}
                    onChange={(event) => setAccountNumber(event.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="set-holder">
                    Atas Nama
                  </label>
                  <input
                    id="set-holder"
                    type="text"
                    className="form-input"
                    placeholder="Nama pemilik rekening"
                    value={accountHolder}
                    onChange={(event) => setAccountHolder(event.target.value)}
                  />
                </div>
              </div>
            </section>
          </div>

          <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={15} />
              <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
