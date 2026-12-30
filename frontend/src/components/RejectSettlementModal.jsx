import { useState } from 'react';
import { X } from 'lucide-react';

export default function RejectSettlementModal({ onClose, onConfirm, submitting }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!reason.trim()) {
      setError('Alasan wajib diisi');
      return;
    }
    setError('');
    onConfirm(reason.trim());
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-dialog" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Tolak Pembayaran</h2>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Tutup"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && <div className="alert alert-error">{error}</div>}
            <div className="form-group">
              <label className="form-label" htmlFor="reject-reason">
                Alasan Penolakan
              </label>
              <input
                id="reject-reason"
                type="text"
                className="form-input"
                placeholder="Nominal tidak sesuai"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                autoFocus
                required
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Batal
            </button>
            <button
              type="submit"
              className="btn btn-danger-outline"
              disabled={submitting}
            >
              {submitting ? 'Memproses...' : 'Tolak'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
