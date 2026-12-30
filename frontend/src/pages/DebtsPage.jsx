import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, ArrowRight, Check, Copy } from 'lucide-react';
import { groupsApi } from '../api';
import { useAuth } from '../context/AuthContext';
import { formatRupiah } from '../utils/format';

export default function DebtsPage() {
  const { user } = useAuth();
  const [groupDebts, setGroupDebts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  const loadDebts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const groupsRes = await groupsApi.list();
      const groups = groupsRes.groups || [];
      if (groups.length === 0) {
        setGroupDebts([]);
        return;
      }

      const summaries = await Promise.all(
        groups.map((group) => groupsApi.summary(group.id))
      );

      setGroupDebts(
        summaries.map((summary) => ({
          group: summary.group,
          remaining_debt: summary.remaining_debt,
          simplified_debts: summary.simplified_debts || [],
        }))
      );
    } catch (err) {
      setError(err.message || 'Gagal memuat penyederhanaan utang');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDebts();
  }, [loadDebts]);

  const handleCopyAccount = async (key, accountNumber) => {
    if (!accountNumber) {
      return;
    }
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((current) => (current === key ? '' : current));
      }, 1800);
    } catch {
      setCopiedKey('');
    }
  };

  let myTotalOwe = 0;
  let myTotalReceive = 0;
  let totalTransfers = 0;

  for (const entry of groupDebts) {
    for (const debt of entry.simplified_debts) {
      totalTransfers += 1;
      if (user && Number(debt.fromUser.id) === Number(user.id)) {
        myTotalOwe += Number(debt.amount || 0);
      }
      if (user && Number(debt.toUser.id) === Number(user.id)) {
        myTotalReceive += Number(debt.amount || 0);
      }
    }
  }

  return (
    <div>
      <header className="page-header">
        <div className="page-header-left">
          <div className="page-breadcrumb">
            <span>SplitFair</span>
            <span>/</span>
            <span className="page-breadcrumb-current">Penyederhanaan Utang</span>
          </div>
          <div className="page-title-row">
            <h1 className="page-title">Penyederhanaan Utang</h1>
          </div>
        </div>
      </header>

      <section className="kpi-grid">
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total Transfer Aktif</span>
            <span className="badge badge-neutral">Otomatis</span>
          </div>
          <div className="kpi-value tabular-nums">{totalTransfers}</div>
          <div className="kpi-sub">Instruksi transfer</div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Harus Saya Bayar</span>
            <span className={myTotalOwe > 0 ? 'badge badge-unpaid' : 'badge badge-lunas'}>
              {myTotalOwe > 0 ? 'Belum Bayar' : 'Lunas'}
            </span>
          </div>
          <div className={`kpi-value tabular-nums${myTotalOwe > 0 ? ' kpi-value-debt' : ''}`}>
            {formatRupiah(myTotalOwe)}
          </div>
          <div className="kpi-sub">Total kewajiban</div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Harus Saya Terima</span>
            <span className="badge badge-lunas">Piutang</span>
          </div>
          <div className={`kpi-value tabular-nums${myTotalReceive > 0 ? ' kpi-value-credit' : ''}`}>
            {formatRupiah(myTotalReceive)}
          </div>
          <div className="kpi-sub">Menunggu transfer</div>
        </div>
      </section>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="card loading-box">Memuat penyederhanaan utang...</div>
      ) : groupDebts.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-state-icon">
            <ArrowLeftRight size={22} />
          </div>
          <h3 className="empty-state-title">Belum ada grup</h3>
          <Link to="/groups" className="btn btn-primary btn-sm">
            Ke Grup Saya
          </Link>
        </div>
      ) : (
        <div className="debt-group-list">
          {groupDebts.map((entry) => (
            <section key={entry.group.id} className="card section-card">
              <div className="section-header">
                <div className="action-group">
                  <h2 className="section-title">{entry.group.name}</h2>
                  <span className="badge badge-neutral">{entry.group.category}</span>
                </div>
                <Link to={`/groups/${entry.group.id}`} className="section-link">
                  <span>Buka Grup</span>
                  <ArrowRight size={14} />
                </Link>
              </div>

              {entry.simplified_debts.length === 0 ? (
                <span className="badge badge-lunas">Semua anggota sudah lunas</span>
              ) : (
                <div className="debt-group-list">
                  {entry.simplified_debts.map((debt) => {
                    const key = `${entry.group.id}-${debt.fromUser.id}-${debt.toUser.id}`;
                    const payment = debt.receiverPaymentInfo || {};
                    const hasAccount = Boolean(payment.account_number);
                    const isMine = user && Number(debt.fromUser.id) === Number(user.id);

                    return (
                      <div key={key} className="debt-item-row">
                        <div className="debt-item-left">
                          <span className="debt-item-title">
                            {debt.fromUser.name} -&gt; {debt.toUser.name}
                          </span>
                          <span className="debt-item-sub">
                            {hasAccount
                              ? `${payment.bank_name || 'Bank'} ${payment.account_number} (${payment.account_holder || debt.toUser.name})`
                              : 'Rekening penerima belum diisi'}
                          </span>
                        </div>

                        <div className="debt-item-right">
                          <strong className="simplified-amount tabular-nums">
                            {formatRupiah(debt.amount)}
                          </strong>

                          {hasAccount && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleCopyAccount(key, payment.account_number)}
                            >
                              {copiedKey === key ? <Check size={13} /> : <Copy size={13} />}
                              <span>{copiedKey === key ? 'Tersalin' : 'Salin'}</span>
                            </button>
                          )}

                          {isMine && (
                            <Link
                              to={`/groups/${entry.group.id}`}
                              className="btn btn-primary btn-sm"
                            >
                              Bayar
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
