import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { notificationsApi } from '../api';
import { formatShortDate } from '../utils/format';

export default function NotificationsPage() {
  const outletContext = useOutletContext() || {};
  const refreshNotifications = outletContext.refreshNotifications;

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await notificationsApi.list();
      setNotifications(data.notifications || []);
      setUnreadCount(Number(data.unread_count || 0));
      if (refreshNotifications) {
        refreshNotifications();
      }
    } catch (err) {
      setError(err.message || 'Gagal memuat notifikasi');
    } finally {
      setLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await notificationsApi.markRead(id);
      await loadNotifications();
    } catch (err) {
      setError(err.message || 'Gagal memperbarui notifikasi');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    setError('');
    try {
      await notificationsApi.markAllRead();
      await loadNotifications();
    } catch (err) {
      setError(err.message || 'Gagal memperbarui notifikasi');
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div>
      <header className="page-header">
        <div className="page-header-left">
          <div className="page-breadcrumb">
            <span>SplitFair</span>
            <span>/</span>
            <span className="page-breadcrumb-current">Notifikasi</span>
          </div>
          <div className="page-title-row">
            <h1 className="page-title">Notifikasi</h1>
            {unreadCount > 0 && (
              <span className="badge badge-header">{unreadCount} Belum Dibaca</span>
            )}
          </div>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="btn btn-glass"
            disabled={markingAll || unreadCount === 0}
            onClick={handleMarkAllRead}
          >
            <CheckCheck size={16} />
            <span>{markingAll ? 'Memproses...' : 'Tandai Semua Dibaca'}</span>
          </button>
        </div>
      </header>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <section className="card section-card">
        {loading ? (
          <div className="loading-box">Memuat notifikasi...</div>
        ) : notifications.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <Bell size={22} />
            </div>
            <h3 className="empty-state-title">Belum ada notifikasi</h3>
          </div>
        ) : (
          <div className="notif-list">
            {notifications.map((item) => (
              <div
                key={item.id}
                className={`notif-row${item.is_read ? '' : ' unread'}`}
              >
                <div className="notif-left">
                  <span
                    className={`notif-dot${item.is_read ? ' notif-dot-read' : ''}`}
                  />
                  <div className="notif-content">
                    <span className="notif-message">{item.message}</span>
                    <div className="notif-meta">
                      {item.group_id && item.group_name && (
                        <Link to={`/groups/${item.group_id}`} className="link-btn">
                          {item.group_name}
                        </Link>
                      )}
                      <span>{formatShortDate(item.created_at)}</span>
                    </div>
                  </div>
                </div>

                <div className="action-group">
                  {!item.is_read && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busyId === item.id}
                      onClick={() => handleMarkRead(item.id)}
                    >
                      <Check size={13} />
                      <span>{busyId === item.id ? 'Proses...' : 'Tandai Dibaca'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
