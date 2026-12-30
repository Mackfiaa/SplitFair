import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Copy,
  Hash,
  Plus,
  UserPlus,
  Users,
} from 'lucide-react';
import { groupsApi } from '../api';
import { formatRupiah, GROUP_CATEGORIES } from '../utils/format';
import CreateGroupModal from '../components/CreateGroupModal';
import JoinGroupModal from '../components/JoinGroupModal';

export default function GroupsPage() {
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);

  const loadGroups = useCallback(async (category) => {
    setLoading(true);
    setError('');
    try {
      const data = await groupsApi.list(category);
      setGroups(data.groups || []);
    } catch (err) {
      setError(err.message || 'Gagal memuat grup');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGroups(selectedCategory);
  }, [loadGroups, selectedCategory]);

  const handleCopyLink = async (group) => {
    const inviteUrl = `${window.location.origin}/join/${group.invite_code}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedId(group.id);
      setTimeout(() => {
        setCopiedId((current) => (current === group.id ? null : current));
      }, 2000);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div>
      <header className="page-header">
        <div className="page-header-left">
          <div className="page-breadcrumb">
            <span>SplitFair</span>
            <span>/</span>
            <span className="page-breadcrumb-current">Grup Saya</span>
          </div>
          <div className="page-title-row">
            <h1 className="page-title">Grup Saya</h1>
            <span className="badge badge-header">{groups.length} Grup</span>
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

      <div className="filter-bar">
        {GROUP_CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            className={`filter-pill${selectedCategory === category ? ' active' : ''}`}
            onClick={() => setSelectedCategory(category)}
          >
            {category}
          </button>
        ))}
      </div>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: 18 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="card loading-box">Memuat grup...</div>
      ) : groups.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-state-icon">
            <Users size={22} />
          </div>
          <h3 className="empty-state-title">Belum ada grup</h3>
          <div className="page-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowCreateModal(true)}
            >
              <Plus size={14} />
              <span>Buat Grup</span>
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setShowJoinModal(true)}
            >
              <UserPlus size={14} />
              <span>Gabung Grup</span>
            </button>
          </div>
        </div>
      ) : (
        <section className="groups-grid">
          {groups.map((group) => (
            <article key={group.id} className="card group-card">
              <div className="group-card-head">
                <div>
                  <h2 className="group-card-title">{group.name}</h2>
                  <div className="group-card-code">
                    <Hash size={13} />
                    <span>{group.invite_code}</span>
                  </div>
                </div>
                <span className="badge badge-neutral">{group.category}</span>
              </div>

              <div className="group-card-stats">
                <div className="group-stat-item">
                  <span className="group-stat-label">Anggota</span>
                  <span className="group-stat-value tabular-nums">
                    {group.member_count} orang
                  </span>
                </div>
                <div className="group-stat-item">
                  <span className="group-stat-label">Total Biaya</span>
                  <span className="group-stat-value tabular-nums">
                    {formatRupiah(group.total_expenses)}
                  </span>
                </div>
              </div>

              <div className="group-card-actions">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => handleCopyLink(group)}
                >
                  {copiedId === group.id ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedId === group.id ? 'Tersalin' : 'Salin Link'}</span>
                </button>
                <Link to={`/groups/${group.id}`} className="btn btn-primary btn-sm">
                  <span>Detail</span>
                  <ArrowRight size={14} />
                </Link>
              </div>
            </article>
          ))}
        </section>
      )}

      {showCreateModal && (
        <CreateGroupModal
          onClose={() => setShowCreateModal(false)}
          onCreated={() => loadGroups(selectedCategory)}
        />
      )}

      {showJoinModal && (
        <JoinGroupModal
          onClose={() => setShowJoinModal(false)}
          onJoined={() => loadGroups(selectedCategory)}
        />
      )}
    </div>
  );
}
