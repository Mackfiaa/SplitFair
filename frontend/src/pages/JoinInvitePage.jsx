import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { groupsApi } from '../api';
import { useAuth } from '../context/AuthContext';
import BrandLogo from '../components/BrandLogo';

export default function JoinInvitePage() {
  const { inviteCode } = useParams();
  const { isAuthenticated, loading } = useAuth();
  const navigate = useNavigate();

  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('Memproses undangan...');
  const [joinedGroup, setJoinedGroup] = useState(null);
  const attemptedRef = useRef(false);

  const normalizedCode = (inviteCode || '').trim().toUpperCase();

  useEffect(() => {
    if (loading || !isAuthenticated || !normalizedCode || attemptedRef.current) {
      return;
    }

    attemptedRef.current = true;
    let active = true;

    async function processJoin() {
      try {
        const data = await groupsApi.join(normalizedCode);
        if (!active) {
          return;
        }
        setJoinedGroup(data.group || null);
        setStatus('success');
        setMessage('Berhasil bergabung');
        setTimeout(() => {
          navigate(data.group ? `/groups/${data.group.id}` : '/groups', { replace: true });
        }, 1200);
      } catch (err) {
        if (!active) {
          return;
        }
        if (err.status === 409) {
          setStatus('already');
          setMessage('Sudah menjadi anggota');
          return;
        }
        setStatus('error');
        setMessage(err.message || 'Kode undangan tidak valid');
      }
    }

    processJoin();
    return () => {
      active = false;
    };
  }, [isAuthenticated, loading, navigate, normalizedCode]);

  if (loading) {
    return <div className="screen-loader">Memuat...</div>;
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(`/join/${normalizedCode}`)}`}
        replace
      />
    );
  }

  return (
    <div className="join-page">
      <div className="card join-card">
        <BrandLogo dark showSub={false} />
        <span className="join-code-pill">{normalizedCode}</span>
        <h1 className="join-title">{message}</h1>

        {status === 'success' && joinedGroup && (
          <span className="badge badge-lunas">{joinedGroup.name}</span>
        )}

        {status === 'already' && (
          <span className="badge badge-pending">Sudah terdaftar</span>
        )}

        {status === 'error' && (
          <span className="badge badge-unpaid">Gagal bergabung</span>
        )}

        {status !== 'loading' && (
          <div className="join-actions">
            <Link to="/groups" className="btn btn-primary">
              Buka Grup Saya
            </Link>
            <Link to="/dashboard" className="btn btn-outline">
              Dashboard
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
