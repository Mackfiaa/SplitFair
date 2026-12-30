import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Clock,
  Plus,
  UserPlus,
  Users,
} from 'lucide-react';
import { dashboardApi } from '../api';
import { formatRupiah, getStatusBadgeClass } from '../utils/format';
import CreateGroupModal from '../components/CreateGroupModal';
import JoinGroupModal from '../components/JoinGroupModal';

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await dashboardApi.get();
      setData(response);
    } catch (err) {
      setError(err.message || 'Gagal memuat dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const summary = (data && data.summary) || {
    total_groups: 0,
    total_you_owe: 0,
    total_owed_to_you: 0,
    pending_verifications_count: 0,
  };
  const recentGroups = (data && data.groups ? data.groups : []).slice(0, 6);

  return (
    <div>
      <header className="page-header">
        <div className="page-header-left">
          <div className="page-breadcrumb">
            <span>SplitFair</span>
            <span>/</span>
            <span className="page-breadcrumb-current">Dashboard</span>
          </div>
          <div className="page-title-row">
            <h1 className="page-title">Dashboard</h1>
          </div>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowCreateModal(true)}
          >
            <Plus size={16} />
            <span>Buat Grup</span>
          </button>
          <button
            type="button"
            className="btn btn-glass"
            onClick={() => setShowJoinModal(true)}
          >
            <UserPlus size={16} />
            <span>Gabung Grup</span>
          </button>
        </div>
      </header>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: 18 }}>
          {error}
        </div>
      )}

      <section className="kpi-grid">
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total Grup</span>
            <span className="badge badge-lunas">Aktif</span>
          </div>
          <div className="kpi-value tabular-nums">{summary.total_groups}</div>
          <div className="kpi-sub">Grup diikuti</div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total Utang Saya</span>
            {summary.total_you_owe > 0 ? (
              <span className="badge badge-unpaid">Belum Bayar</span>
            ) : (
              <span className="badge badge-lunas">Lunas</span>
            )}
          </div>
          <div
            className={`kpi-value tabular-nums${
              summary.total_you_owe > 0 ? ' kpi-value-debt' : ''
            }`}
          >
            {formatRupiah(summary.total_you_owe)}
          </div>
          <div className="kpi-sub">
            {summary.total_you_owe > 0 ? 'Perlu dilunasi' : 'Tidak ada utang'}
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total Piutang Saya</span>
            {summary.pending_verifications_count > 0 ? (
              <span className="badge badge-pending">
                {summary.pending_verifications_count} Menunggu
              </span>
            ) : (
              <span className="badge badge-neutral">Transparan</span>
            )}
          </div>
          <div
            className={`kpi-value tabular-nums${
              summary.total_owed_to_you > 0 ? ' kpi-value-credit' : ''
            }`}
          >
            {formatRupiah(summary.total_owed_to_you)}
          </div>
          <div className="kpi-sub">
            {summary.total_owed_to_you > 0 ? 'Harus diterima' : 'Semua terbayar'}
          </div>
        </div>
      </section>

      <section className="card section-card">
        <div className="section-header">
          <h2 className="section-title">Grup Terbaru</h2>
          <Link to="/groups" className="section-link">
            <span>Lihat Semua</span>
            <ArrowRight size={15} />
          </Link>
        </div>

        {loading ? (
          <div className="loading-box">Memuat data...</div>
        ) : recentGroups.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <Users size={22} />
            </div>
            <h3 className="empty-state-title">Belum ada grup</h3>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowCreateModal(true)}
            >
              <Plus size={14} />
              <span>Buat Grup</span>
            </button>
          </div>
        ) : (
          <div className="recent-group-list">
            {recentGroups.map((group) => (
              <Link
                key={group.id}
                to={`/groups/${group.id}`}
                className="recent-group-row"
              >
                <div className="recent-group-info">
                  <div className="group-icon-box">
                    <Users size={18} />
                  </div>
                  <div className="recent-group-text">
                    <span className="recent-group-name">{group.name}</span>
                    <div className="recent-group-meta">
                      <span className="badge badge-neutral">{group.category}</span>
                      <span>{group.member_count} anggota</span>
                    </div>
                  </div>
                </div>

                <div className="recent-group-right">
                  <div className="recent-group-amount">
                    <span className="recent-group-total tabular-nums">
                      {formatRupiah(group.total_expenses)}
                    </span>
                    <span
                      className={`recent-group-balance tabular-nums${
                        group.my_balance < 0
                          ? ' balance-negative'
                          : group.my_balance > 0
                            ? ' balance-positive'
                            : ''
                      }`}
                    >
                      Saldo {formatRupiah(group.my_balance)}
                    </span>
                  </div>

                  <span className={getStatusBadgeClass(group.my_status)}>
                    {group.my_status === 'Lunas' && <Check size={12} />}
                    {group.my_status === 'Menunggu Verifikasi' && <Clock size={12} />}
                    <span>{group.my_status}</span>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {showCreateModal && (
        <CreateGroupModal
          onClose={() => setShowCreateModal(false)}
          onCreated={loadDashboard}
        />
      )}

      {showJoinModal && (
        <JoinGroupModal
          onClose={() => setShowJoinModal(false)}
          onJoined={loadDashboard}
        />
      )}
    </div>
  );
}
