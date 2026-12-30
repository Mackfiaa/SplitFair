import { FileText, Trash2, X } from 'lucide-react';
import { formatRupiah, formatShortDate } from '../utils/format';

export default function ExpenseDetailModal({
  expense,
  canDelete,
  deleting,
  onClose,
  onDelete,
  onPreviewReceipt,
}) {
  if (!expense) {
    return null;
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-dialog" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{expense.title}</h2>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Tutup"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body modal-scroll">
          <div className="detail-meta-grid">
            <div className="group-stat-item">
              <span className="group-stat-label">Total Biaya</span>
              <span className="group-stat-value tabular-nums">
                {formatRupiah(expense.total_amount)}
              </span>
            </div>
            <div className="group-stat-item">
              <span className="group-stat-label">Kategori</span>
              <span className="group-stat-value">{expense.category || 'Lainnya'}</span>
            </div>
            <div className="group-stat-item">
              <span className="group-stat-label">Dibayar Oleh</span>
              <span className="group-stat-value">{expense.paid_by_name}</span>
            </div>
            <div className="group-stat-item">
              <span className="group-stat-label">Tanggal</span>
              <span className="group-stat-value">{formatShortDate(expense.expense_date)}</span>
            </div>
          </div>

          <div className="form-group">
            <span className="form-label">
              Rincian Pembagian ({expense.split_type === 'CUSTOM' ? 'Custom' : 'Bagi Rata'})
            </span>
            <div className="detail-split-list">
              {(expense.splits || []).map((split) => (
                <div key={split.id || split.user_id} className="detail-split-row">
                  <span>{split.user_name}</span>
                  <strong className="tabular-nums">{formatRupiah(split.amount_owed)}</strong>
                </div>
              ))}
            </div>
          </div>

          {expense.receipt_url && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => onPreviewReceipt(expense.receipt_url, expense.title)}
            >
              <FileText size={14} />
              <span>Lihat Nota</span>
            </button>
          )}
        </div>

        <div className="modal-footer">
          {canDelete && (
            <button
              type="button"
              className="btn btn-danger-outline btn-sm"
              disabled={deleting}
              onClick={() => onDelete(expense.id)}
            >
              <Trash2 size={14} />
              <span>{deleting ? 'Menghapus...' : 'Hapus'}</span>
            </button>
          )}
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
