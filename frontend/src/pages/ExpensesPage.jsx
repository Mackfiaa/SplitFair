import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FileText, Receipt } from 'lucide-react';
import { groupsApi, historyApi } from '../api';
import { formatRupiah, formatShortDate } from '../utils/format';
import ImagePreviewModal from '../components/ImagePreviewModal';

export default function ExpensesPage() {
  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [previewData, setPreviewData] = useState(null);

  const loadData = useCallback(async (groupId) => {
    setLoading(true);
    setError('');
    try {
      const [groupsRes, historyRes] = await Promise.all([
        groupsApi.list(),
        historyApi.list({ type: 'expense', group_id: groupId || undefined }),
      ]);
      setGroups(groupsRes.groups || []);
      setExpenses(historyRes.expenses || []);
    } catch (err) {
      setError(err.message || 'Gagal memuat pengeluaran');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(selectedGroupId);
  }, [loadData, selectedGroupId]);

  const totalNominal = expenses.reduce((sum, item) => sum + Number(item.total_amount || 0), 0);

  return (
    <div>
      <header className="page-header">
        <div className="page-header-left">
          <div className="page-breadcrumb">
            <span>SplitFair</span>
            <span>/</span>
            <span className="page-breadcrumb-current">Pengeluaran</span>
          </div>
          <div className="page-title-row">
            <h1 className="page-title">Pengeluaran</h1>
            <span className="badge badge-header">{expenses.length} Transaksi</span>
          </div>
        </div>

        <div className="page-actions">
          <Link to="/groups" className="btn btn-primary">
            <span>Pilih Grup</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </header>

      <div className="filter-bar">
        <button
          type="button"
          className={`filter-pill${selectedGroupId === '' ? ' active' : ''}`}
          onClick={() => setSelectedGroupId('')}
        >
          Semua Grup
        </button>
        {groups.map((group) => (
          <button
            key={group.id}
            type="button"
            className={`filter-pill${String(selectedGroupId) === String(group.id) ? ' active' : ''}`}
            onClick={() => setSelectedGroupId(String(group.id))}
          >
            {group.name}
          </button>
        ))}
      </div>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <section className="card section-card">
        <div className="section-header">
          <h2 className="section-title">Daftar Pengeluaran</h2>
          <span className="badge badge-lunas tabular-nums">
            Total {formatRupiah(totalNominal)}
          </span>
        </div>

        {loading ? (
          <div className="loading-box">Memuat pengeluaran...</div>
        ) : expenses.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <Receipt size={22} />
            </div>
            <h3 className="empty-state-title">Belum ada pengeluaran</h3>
            <Link to="/groups" className="btn btn-primary btn-sm">
              Ke Grup Saya
            </Link>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Keperluan</th>
                  <th>Grup</th>
                  <th>Kategori</th>
                  <th>Dibayar Oleh</th>
                  <th>Total Biaya</th>
                  <th>Bagian Saya</th>
                  <th>Tanggal</th>
                  <th>Nota</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.title}</strong>
                    </td>
                    <td>
                      <Link to={`/groups/${item.group_id}`} className="link-btn">
                        {item.group_name}
                      </Link>
                    </td>
                    <td>{item.category || 'Lainnya'}</td>
                    <td>{item.paid_by_name}</td>
                    <td className="tabular-nums">
                      <strong>{formatRupiah(item.total_amount)}</strong>
                    </td>
                    <td className="tabular-nums">{formatRupiah(item.my_share)}</td>
                    <td>{formatShortDate(item.expense_date)}</td>
                    <td>
                      {item.receipt_url ? (
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() =>
                            setPreviewData({
                              title: `Nota - ${item.title}`,
                              url: item.receipt_url,
                            })
                          }
                        >
                          <FileText size={14} />
                          <span>Lihat</span>
                        </button>
                      ) : (
                        '-'
                      )}
                    </td>
                  </tr>
                ))}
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
