import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, History } from 'lucide-react';
import { historyApi } from '../api';
import {
  formatRupiah,
  formatShortDate,
  getSettlementStatusLabel,
  getStatusBadgeClass,
} from '../utils/format';
import ImagePreviewModal from '../components/ImagePreviewModal';

const STATUS_FILTERS = [
  { value: '', label: 'Semua Status' },
  { value: 'PENDING', label: 'Menunggu Verifikasi' },
  { value: 'CONFIRMED', label: 'Dikonfirmasi' },
  { value: 'REJECTED', label: 'Ditolak' },
];

export default function HistoryPage() {
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [previewData, setPreviewData] = useState(null);

  const loadHistory = useCallback(async (type, status) => {
    setLoading(true);
    setError('');
    try {
      const effectiveType = status ? 'settlement' : type;
      const data = await historyApi.list({
        type: effectiveType || undefined,
        status: status || undefined,
      });
      setItems(data.history || []);
    } catch (err) {
      setError(err.message || 'Gagal memuat riwayat');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory(typeFilter, statusFilter);
  }, [loadHistory, typeFilter, statusFilter]);

  const handleTypeSelect = (nextType) => {
    setTypeFilter(nextType);
    if (nextType === 'expense') {
      setStatusFilter('');
    }
  };

  return (
    <div>
      <header className="page-header">
        <div className="page-header-left">
          <div className="page-breadcrumb">
            <span>SplitFair</span>
            <span>/</span>
            <span className="page-breadcrumb-current">Riwayat Transaksi</span>
          </div>
          <div className="page-title-row">
            <h1 className="page-title">Riwayat Transaksi</h1>
            <span className="badge badge-header">{items.length} Aktivitas</span>
          </div>
        </div>
      </header>

      <div className="filter-bar">
        <button
          type="button"
          className={`filter-pill${typeFilter === '' && statusFilter === '' ? ' active' : ''}`}
          onClick={() => {
            setTypeFilter('');
            setStatusFilter('');
          }}
        >
          Semua
        </button>
        <button
          type="button"
          className={`filter-pill${typeFilter === 'expense' ? ' active' : ''}`}
          onClick={() => handleTypeSelect('expense')}
        >
          Pengeluaran
        </button>
        <button
          type="button"
          className={`filter-pill${typeFilter === 'settlement' && statusFilter === '' ? ' active' : ''}`}
          onClick={() => {
            setTypeFilter('settlement');
            setStatusFilter('');
          }}
        >
          Pelunasan
        </button>

        {STATUS_FILTERS.slice(1).map((opt) => (
          <button
            key={opt.value}
            type="button"
            className={`filter-pill${statusFilter === opt.value ? ' active' : ''}`}
            onClick={() => {
              setTypeFilter('settlement');
              setStatusFilter(opt.value);
            }}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <section className="card section-card">
        {loading ? (
          <div className="loading-box">Memuat riwayat...</div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <History size={22} />
            </div>
            <h3 className="empty-state-title">Belum ada riwayat</h3>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Aktivitas</th>
                  <th>Grup</th>
                  <th>Nominal</th>
                  <th>Status</th>
                  <th>Tanggal</th>
                  <th>Bukti</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const isExpense = item.activity_type === 'EXPENSE';
                  const fileUrl = isExpense ? item.receipt_url : item.proof_url;
                  return (
                    <tr key={`${item.activity_type}-${item.id}`}>
                      <td>
                        <strong>
                          {isExpense
                            ? item.title
                            : `${item.payer_name} -> ${item.receiver_name}`}
                        </strong>
                        <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                          {isExpense ? `Pengeluaran (${item.category})` : 'Pelunasan'}
                        </div>
                      </td>
                      <td>
                        <Link to={`/groups/${item.group_id}`} className="link-btn">
                          {item.group_name}
                        </Link>
                      </td>
                      <td className="tabular-nums">
                        <strong>
                          {formatRupiah(isExpense ? item.total_amount : item.amount)}
                        </strong>
                      </td>
                      <td>
                        {isExpense ? (
                          <span className="badge badge-neutral">Tercatat</span>
                        ) : (
                          <div>
                            <span className={getStatusBadgeClass(item.status)}>
                              {getSettlementStatusLabel(item.status)}
                            </span>
                            {item.status === 'REJECTED' && item.rejection_reason && (
                              <div className="rejection-note">{item.rejection_reason}</div>
                            )}
                          </div>
                        )}
                      </td>
                      <td>
                        {formatShortDate(isExpense ? item.expense_date : item.created_at)}
                      </td>
                      <td>
                        {fileUrl ? (
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() =>
                              setPreviewData({
                                title: isExpense ? `Nota - ${item.title}` : 'Bukti Transfer',
                                url: fileUrl,
                              })
                            }
                          >
                            <FileText size={14} />
                            <span>{isExpense ? 'Nota' : 'Bukti'}</span>
                          </button>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {previewData && (
        <ImagePreviewModal
          title={previewData.title}
          imageUrl={previewData.url}
          onClose={() => setPreviewData(null)}
        />
      )}
    </div>
  );
}
