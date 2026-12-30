import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bell,
  History,
  Home,
  LogOut,
  Menu,
  Receipt,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { notificationsApi } from '../api';
import { getInitials } from '../utils/format';
import BrandLogo from './BrandLogo';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: Home },
  { to: '/groups', label: 'Grup Saya', icon: Users },
  { to: '/expenses', label: 'Pengeluaran', icon: Receipt },
  { to: '/debts', label: 'Penyederhanaan Utang', icon: ArrowLeftRight },
  { to: '/history', label: 'Riwayat Transaksi', icon: History },
  { to: '/notifications', label: 'Notifikasi', icon: Bell, hasBadge: true },
  { to: '/settings', label: 'Pengaturan', icon: Settings },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshNotifications = useCallback(async () => {
    try {
      const data = await notificationsApi.list();
      setUnreadCount(Number(data.unread_count || 0));
    } catch {
      setUnreadCount(0);
    }
  }, []);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications, location.pathname]);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      <header className="mobile-topbar">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={() => setMenuOpen(true)}
          aria-label="Buka menu"
        >
          <Menu size={20} />
        </button>
        <BrandLogo showSub={false} />
        <span style={{ width: 36 }} />
      </header>

      <div
        className={`sidebar-backdrop${menuOpen ? ' open' : ''}`}
        onClick={() => setMenuOpen(false)}
      />

      <aside className={`sidebar${menuOpen ? ' open' : ''}`}>
        <div className="sidebar-top">
          <BrandLogo />
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={() => setMenuOpen(false)}
            aria-label="Tutup menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `sidebar-link${isActive ? ' active' : ''}`
                }
              >
                <Icon size={17} strokeWidth={1.9} />
                <span className="sidebar-link-label">{item.label}</span>
                {item.hasBadge && unreadCount > 0 && (
                  <span className="sidebar-badge">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-avatar">{getInitials(user && user.name)}</div>
          <div className="sidebar-user-meta">
            <span className="sidebar-user-name">{(user && user.name) || 'Pengguna'}</span>
            <span className="sidebar-user-email">{(user && user.email) || ''}</span>
          </div>
          <button
            type="button"
            className="sidebar-logout-btn"
            onClick={handleLogout}
            title="Keluar"
            aria-label="Keluar"
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>

      <div className="main-area">
        <div className="main-hero-bg" />
        <main className="main-content">
          <Outlet context={{ refreshNotifications }} />
        </main>
      </div>
    </div>
  );
}
