import { useState } from 'react';
import { X } from 'lucide-react';
import { groupsApi } from '../api';

export default function JoinGroupModal({ onClose, onJoined }) {
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const cleaned = inviteCode.trim().toUpperCase();
    if (!cleaned) {
      setError('Kode undangan wajib diisi');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const data = await groupsApi.join(cleaned);
      onJoined(data.group);
      onClose();
    } catch (err) {
      setError(err.message || 'Gagal bergabung ke grup');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-dialog" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Gabung Grup</h2>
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
              <label className="form-label" htmlFor="invite-code">
                Kode Undangan
              </label>
              <input
                id="invite-code"
                type="text"
                className="form-input"
                placeholder="ABCDEF"
                value={inviteCode}
                onChange={(event) => setInviteCode(event.target.value.toUpperCase())}
                maxLength={10}
                autoFocus
                required
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Memproses...' : 'Gabung'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
