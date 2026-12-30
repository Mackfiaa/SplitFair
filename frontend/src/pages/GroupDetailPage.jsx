import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  FileText,
  Hourglass,
  Info,
  Plus,
  QrCode,
  RotateCcw,
} from 'lucide-react';
import { expensesApi, groupsApi, settlementsApi } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  EXPENSE_CATEGORY_COLORS,
  formatCompactRupiah,
  formatRupiah,
  getInitials,
  getSettlementStatusLabel,
  getStatusBadgeClass,
} from '../utils/format';
import AddExpenseModal from '../components/AddExpenseModal';
import SettleUpModal from '../components/SettleUpModal';
import ImagePreviewModal from '../components/ImagePreviewModal';
import RejectSettlementModal from '../components/RejectSettlementModal';
import ExpenseDetailModal from '../components/ExpenseDetailModal';

function buildDonutGradient(breakdown, totalExpenses) {
  if (!totalExpenses || totalExpenses <= 0) {
    return '#E5ECEA';
  }

  let currentPercent = 0;
  const segments = [];

  for (const item of breakdown) {
    const share = (Number(item.total || 0) / totalExpenses) * 100;
    if (share <= 0) {
      continue;
    }
    const nextPercent = Math.min(100, currentPercent + share);
    const color = EXPENSE_CATEGORY_COLORS[item.category] || '#64748B';
    segments.push(`${color} ${currentPercent.toFixed(2)}% ${nextPercent.toFixed(2)}%`);
    currentPercent = nextPercent;
  }

  if (segments.length === 0) {
    return '#E5ECEA';
  }

  return `conic-gradient(${segments.join(', ')})`;
}

export default function GroupDetailPage() {
  const { groupId } = useParams();
  const { user } = useAuth();
  const outletContext = useOutletContext() || {};
  const refreshNotifications = outletContext.refreshNotifications;

  const [summary, setSummary] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  const [activeTab, setActiveTab] = useState('expenses');
  const [copiedLink, setCopiedLink] = useState(false);

  const [showAddExpense, setShowAddExpense] = useState(false);
  const [settleModalConfig, setSettleModalConfig] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [selectedExpense, setSelectedExpense] = useState(null);
  const [deletingExpense, setDeletingExpense] = useState(false);
  const [rejectTargetId, setRejectTargetId] = useState(null);
  const [verifyingId, setVerifyingId] = useState(null);

  const loadGroupData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [summaryRes, expensesRes, settlementsRes] = await Promise.all([
        groupsApi.summary(groupId),
        expensesApi.list(groupId),
        settlementsApi.list(groupId),
      ]);
      setSummary(summaryRes);
      setExpenses(expensesRes.expenses || []);
      setSettlements(settlementsRes.settlements || []);
      if (refreshNotifications) {
        refreshNotifications();
      }
    } catch (err) {
      setError(err.message || 'Gagal memuat detail grup');
    } finally {
      setLoading(false);
    }
  }, [groupId, refreshNotifications]);

  useEffect(() => {
    loadGroupData();
  }, [loadGroupData]);

  const members = useMemo(() => (summary && summary.members) || [], [summary]);
  const simplifiedDebts = useMemo(
    () => (summary && summary.simplified_debts) || [],
    [summary]
  );
  const categoryBreakdown = useMemo(
    () => (summary && summary.category_breakdown) || [],
    [summary]
  );

  const memberToneMap = useMemo(() => {
    const map = new Map();
    members.forEach((member, idx) => {
      map.set(Number(member.id), `avatar-tone-${idx % 6}`);
    });
    return map;
  }, [members]);

  const statusCounts = useMemo(() => {
    let lunas = 0;
    let menunggu = 0;
    let belumBayar = 0;
    for (const member of members) {
      if (member.status === 'Lunas') {
        lunas += 1;
      } else if (member.status === 'Menunggu Verifikasi') {
        menunggu += 1;
      } else {
        belumBayar += 1;
      }
    }
    return { lunas, menunggu, belumBayar };
  }, [members]);

  const donutBackground = useMemo(
    () => buildDonutGradient(categoryBreakdown, summary ? summary.total_expenses : 0),
    [categoryBreakdown, summary]
  );

  const getMemberSubtext = (member) => {
    if (member.status === 'Lunas') {
      if (member.netBalance > 0) {
        return `Piutang +${formatRupiah(member.netBalance)}`;
      }
      return 'Rp0';
    }

    if (member.status === 'Menunggu Verifikasi') {
      const pending = settlements.find(
        (item) =>
          item.status === 'PENDING' && Number(item.payer_id) === Number(member.id)
      );
      if (pending) {
        return `Bukti transfer diunggah -> ke ${pending.receiver_name}`;
      }
      return 'Bukti transfer diunggah';
    }

    const debt = simplifiedDebts.find(
      (item) => Number(item.fromUser.id) === Number(member.id)
    );
    if (debt) {
      return `Harus transfer ke ${debt.toUser.name}`;
    }
    return 'Menunggu pelunasan';
  };

  const handleCopyInviteLink = async () => {
    if (!summary || !summary.group) {
      return;
    }
    const url = `${window.location.origin}/join/${summary.group.invite_code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    setDeletingExpense(true);
    setActionError('');
    try {
      await expensesApi.remove(groupId, expenseId);
      setSelectedExpense(null);
      await loadGroupData();
    } catch (err) {
      setActionError(err.message || 'Gagal menghapus pengeluaran');
    } finally {
      setDeletingExpense(false);
    }
  };

  const handleApproveSettlement = async (settlementId) => {
    setVerifyingId(settlementId);
    setActionError('');
    try {
      await settlementsApi.verify(groupId, settlementId, { action: 'APPROVE' });
      await loadGroupData();
    } catch (err) {
      setActionError(err.message || 'Gagal menyetujui pembayaran');
    } finally {
      setVerifyingId(null);
    }
  };

  const handleRejectConfirm = async (reason) => {
    if (!rejectTargetId) {
      return;
    }
    setVerifyingId(rejectTargetId);
    setActionError('');
    try {
      await settlementsApi.verify(groupId, rejectTargetId, {
        action: 'REJECT',
        rejection_reason: reason,
      });
      setRejectTargetId(null);
      await loadGroupData();
    } catch (err) {
      setActionError(err.message || 'Gagal menolak pembayaran');
    } finally {
      setVerifyingId(null);
    }
  };

  if (loading) {
    return (
      <div>
        <header className="page-header">
          <div className="page-header-left">
            <div className="page-breadcrumb">
              <Link to="/groups">Grup Saya</Link>
              <span>/</span>
              <span className="page-breadcrumb-current">Memuat</span>
            </div>
            <h1 className="page-title">Memuat Grup...</h1>
          </div>
        </header>
        <div className="card loading-box">Memuat data grup...</div>
      </div>
    );
  }

  if (error || !summary || !summary.group) {
    return (
      <div>
        <header className="page-header">
          <div className="page-header-left">
            <div className="page-breadcrumb">
              <Link to="/groups">Grup Saya</Link>
              <span>/</span>
              <span className="page-breadcrumb-current">Gagal Memuat</span>
            </div>
            <h1 className="page-title">Grup Tidak Tersedia</h1>
          </div>
        </header>
        <div className="card empty-state">
          <div className="alert alert-error">{error || 'Grup tidak ditemukan'}</div>
          <div className="page-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={loadGroupData}>
              Coba Lagi
            </button>
            <Link to="/groups" className="btn btn-outline btn-sm">
              <ArrowLeft size={14} />
              <span>Kembali</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const group = summary.group;
  const totalMembers = members.length;
  const settledPercent = totalMembers > 0
    ? Math.round((statusCounts.lunas / totalMembers) * 100)
    : 100;

  return (
    <div>
      <header className="page-header">
        <div className="page-header-left">
          <div className="page-breadcrumb">
            <Link to="/groups">Grup Saya</Link>
            <span>/</span>
            <span className="page-breadcrumb-current">{group.name}</span>
          </div>

          <div className="page-title-row">
            <h1 className="page-title">{group.name}</h1>
            <span className="badge badge-header">{group.category}</span>
          </div>

          <div className="group-header-meta">
            <QrCode size={14} />
            <span>Kode: {group.invite_code}</span>
            <button
              type="button"
              className="copy-inline-btn"
              onClick={handleCopyInviteLink}
            >
              ({copiedLink ? 'Tersalin' : 'Salin Link'})
            </button>
          </div>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowAddExpense(true)}
          >
            <Plus size={16} />
            <span>Catat Pengeluaran</span>
          </button>
          <button
            type="button"
            className="btn btn-glass"
            onClick={() => setSettleModalConfig({ receiverId: '', amount: '' })}
          >
            <ArrowLeftRight size={15} />
            <span>Settle Up / Bayar</span>
          </button>
        </div>
      </header>

      {actionError && (
        <div className="alert alert-error" style={{ marginBottom: 16 }}>
          {actionError}
        </div>
      )}

      <section className="kpi-grid">
        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total Pengeluaran Grup</span>
            <span className="badge badge-lunas">100% transparan</span>
          </div>
          <div className="kpi-value tabular-nums">
            {formatRupiah(summary.total_expenses)}
          </div>
          <div className="kpi-sub">{expenses.length} transaksi tercatat</div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total Sisa Utang</span>
            {summary.unsettled_count > 0 ? (
              <span className="badge badge-pending">
                <AlertTriangle size={12} />
                <span>{summary.unsettled_count} anggota belum lunas</span>
              </span>
            ) : (
              <span className="badge badge-lunas">Semua lunas</span>
            )}
          </div>
          <div className="kpi-value tabular-nums">
            {formatRupiah(summary.remaining_debt)}
          </div>
          <div className="kpi-sub">
            {summary.unsettled_count > 0
              ? 'Menunggu pelunasan anggota'
              : 'Tidak ada sisa utang'}
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Status Anggota</span>
          </div>
          <div className="kpi-status-title tabular-nums">
            {summary.unsettled_count > 0
              ? `${summary.unsettled_count} dari ${totalMembers} Belum Lunas`
              : `Semua ${totalMembers} Anggota Lunas`}
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${settledPercent}%` }} />
          </div>
          <div className="kpi-sub">
            {statusCounts.lunas} Lunas - {statusCounts.menunggu} Menunggu - {statusCounts.belumBayar} Belum Bayar
          </div>
        </div>
      </section>

      <section className="detail-grid">
        <div className="card detail-card">
          <h2 className="detail-card-title">Status Pembayaran Anggota</h2>

          <div className="member-status-list">
            {members.map((member, index) => (
              <div key={member.id} className="member-status-row">
                <div className="member-status-left">
                  <div className={`member-avatar avatar-tone-${index % 6}`}>
                    {getInitials(member.name)}
                  </div>
                  <div className="member-status-text">
                    <div className="member-name-line">
                      <span className="member-name">{member.name}</span>
                      {member.netBalance < 0 && (
                        <span className="member-debt-inline tabular-nums">
                          {formatRupiah(member.netBalance)}
                        </span>
                      )}
                    </div>
                    <span className="member-subtext">{getMemberSubtext(member)}</span>
                  </div>
                </div>

                <span className={getStatusBadgeClass(member.status)}>
                  {member.status === 'Lunas' && <Check size={12} />}
                  {member.status === 'Menunggu Verifikasi' && <Hourglass size={12} />}
                  {member.status === 'Belum Bayar' && <span className="status-dot" />}
                  <span>{member.status}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="card detail-card">
          <h2 className="detail-card-title">Pengeluaran &amp; Penyederhanaan Utang</h2>

          <div className="chart-section">
            <div
              className="donut-chart"
              style={{ background: donutBackground }}
              aria-label="Diagram kategori pengeluaran"
            >
              <div className="donut-hole tabular-nums">
                {formatCompactRupiah(summary.total_expenses)}
              </div>
            </div>

            <div className="chart-legend">
              <div className="chart-legend-title">Kategori Pengeluaran</div>
              {categoryBreakdown.map((item) => (
                <div key={item.category} className="chart-legend-item tabular-nums">
                  <span
                    className="legend-dot"
                    style={{
                      backgroundColor:
                        EXPENSE_CATEGORY_COLORS[item.category] || '#64748B',
                    }}
                  />
                  <span>
                    {item.category} {Math.round(item.percentage)}% (
                    {formatCompactRupiah(item.total)})
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="simplified-box">
            <div className="simplified-box-head">
              <Info size={14} />
              <span>Penyederhanaan Utang (Sistem)</span>
            </div>

            {simplifiedDebts.length === 0 ? (
              <div className="simplified-empty">Semua utang sudah lunas</div>
            ) : (
              <div className="simplified-list">
                {simplifiedDebts.map((debt) => (
                  <div
                    key={`${debt.fromUser.id}-${debt.toUser.id}`}
                    className="simplified-row"
                  >
                    <div className="simplified-transfer">
                      <span className="simplified-bullet">-</span>
                      <span>
                        {debt.fromUser.name} -&gt; {debt.toUser.name}
                      </span>
                    </div>
                    <span className="simplified-amount tabular-nums">
                      {formatRupiah(debt.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="card tabs-card">
        <div className="tabs-header">
          <button
            type="button"
            className={`tab-btn${activeTab === 'expenses' ? ' active' : ''}`}
            onClick={() => setActiveTab('expenses')}
          >
            Daftar Pengeluaran ({expenses.length})
          </button>
          <button
            type="button"
            className={`tab-btn${activeTab === 'settlements' ? ' active' : ''}`}
            onClick={() => setActiveTab('settlements')}
          >
            Pelunasan &amp; Verifikasi ({settlements.length})
          </button>
        </div>

        {activeTab === 'expenses' ? (
          expenses.length === 0 ? (
            <div className="empty-state">
              <h3 className="empty-state-title">Belum ada pengeluaran</h3>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowAddExpense(true)}
              >
                <Plus size={14} />
                <span>Catat Pengeluaran</span>
              </button>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Keperluan</th>
                    <th>Kategori</th>
                    <th>Dibayar Oleh</th>
                    <th>Total Biaya</th>
                    <th>Pembagian</th>
                    <th>Bukti Nota</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((expense) => (
                    <tr key={expense.id}>
                      <td>
                        <strong>{expense.title}</strong>
                      </td>
                      <td>{expense.category || 'Lainnya'}</td>
                      <td>
                        <span className="table-payer">
                          <span
                            className={`table-avatar-sm ${
                              memberToneMap.get(Number(expense.paid_by)) || 'avatar-tone-0'
                            }`}
                          >
                            {getInitials(expense.paid_by_name)}
                          </span>
                          <span>{expense.paid_by_name}</span>
                        </span>
                      </td>
                      <td className="tabular-nums">
                        <strong>{formatRupiah(expense.total_amount)}</strong>
                      </td>
                      <td>
                        {expense.split_type === 'CUSTOM' ? 'Custom' : 'Bagi Rata'} (
                        {(expense.splits || []).length} org)
                      </td>
                      <td>
                        {expense.receipt_url ? (
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() =>
                              setPreviewData({
                                title: `Nota - ${expense.title}`,
                                url: expense.receipt_url,
                              })
                            }
                          >
                            <FileText size={14} />
                            <span>Lihat Nota</span>
                          </button>
                        ) : (
                          <span style={{ color: 'var(--color-text-muted)' }}>-</span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => setSelectedExpense(expense)}
                        >
                          Detail
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : settlements.length === 0 ? (
          <div className="empty-state">
            <h3 className="empty-state-title">Belum ada pelunasan</h3>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setSettleModalConfig({ receiverId: '', amount: '' })}
            >
              <ArrowLeftRight size={14} />
              <span>Settle Up / Bayar</span>
            </button>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Pembayar</th>
                  <th>Penerima</th>
                  <th>Nominal</th>
                  <th>Status</th>
                  <th>Bukti</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {settlements.map((item) => {
                  const isReceiver = user && Number(item.receiver_id) === Number(user.id);
                  const isPayer = user && Number(item.payer_id) === Number(user.id);
                  const isBusy = verifyingId === item.id;

                  return (
                    <tr key={item.id}>
                      <td>
                        <span className="table-payer">
                          <span
                            className={`table-avatar-sm ${
                              memberToneMap.get(Number(item.payer_id)) || 'avatar-tone-0'
                            }`}
                          >
                            {getInitials(item.payer_name)}
                          </span>
                          <span>{item.payer_name}</span>
                        </span>
                      </td>
                      <td>{item.receiver_name}</td>
                      <td className="tabular-nums">
                        <strong>{formatRupiah(item.amount)}</strong>
                      </td>
                      <td>
                        <span className={getStatusBadgeClass(item.status)}>
                          {getSettlementStatusLabel(item.status)}
                        </span>
                        {item.status === 'REJECTED' && item.rejection_reason && (
                          <div className="rejection-note">
                            Alasan: {item.rejection_reason}
                          </div>
                        )}
                      </td>
                      <td>
                        {item.proof_url ? (
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() =>
                              setPreviewData({
                                title: `Bukti Transfer - ${item.payer_name}`,
                                url: item.proof_url,
                              })
                            }
                          >
                            <FileText size={14} />
                            <span>Lihat Bukti</span>
                          </button>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td>
                        <div className="action-group">
                          {item.status === 'PENDING' && isReceiver && (
                            <>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                disabled={isBusy}
                                onClick={() => handleApproveSettlement(item.id)}
                              >
                                {isBusy ? 'Proses...' : 'Approve'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger-outline btn-sm"
                                disabled={isBusy}
                                onClick={() => setRejectTargetId(item.id)}
                              >
                                Reject
                              </button>
                            </>
                          )}

                          {item.status === 'REJECTED' && isPayer && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() =>
                                setSettleModalConfig({
                                  receiverId: item.receiver_id,
                                  amount: item.amount,
                                })
                              }
                            >
                              <RotateCcw size={13} />
                              <span>Upload Ulang</span>
                            </button>
                          )}

                          {!(item.status === 'PENDING' && isReceiver) &&
                            !(item.status === 'REJECTED' && isPayer) && (
                              <span style={{ color: 'var(--color-text-muted)' }}>-</span>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showAddExpense && (
        <AddExpenseModal
          groupId={groupId}
          members={members}
          onClose={() => setShowAddExpense(false)}
          onCreated={loadGroupData}
        />
      )}

      {settleModalConfig && (
        <SettleUpModal
          groupId={groupId}
          currentUserId={user && user.id}
          members={members}
          simplifiedDebts={simplifiedDebts}
          initialReceiverId={settleModalConfig.receiverId}
          initialAmount={settleModalConfig.amount}
          onClose={() => setSettleModalConfig(null)}
          onSubmitted={loadGroupData}
        />
      )}

      {previewData && (
        <ImagePreviewModal
          title={previewData.title}
          imageUrl={previewData.url}
          onClose={() => setPreviewData(null)}
        />
      )}

      {selectedExpense && (
        <ExpenseDetailModal
          expense={selectedExpense}
          canDelete={Boolean(user && Number(selectedExpense.paid_by) === Number(user.id))}
          deleting={deletingExpense}
          onClose={() => setSelectedExpense(null)}
          onDelete={handleDeleteExpense}
          onPreviewReceipt={(url, title) =>
            setPreviewData({ title: `Nota - ${title}`, url })
          }
        />
      )}

      {rejectTargetId && (
        <RejectSettlementModal
          onClose={() => setRejectTargetId(null)}
          onConfirm={handleRejectConfirm}
          submitting={verifyingId === rejectTargetId}
        />
      )}
    </div>
  );
}
