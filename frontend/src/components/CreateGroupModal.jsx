import { useState } from 'react';
import { X } from 'lucide-react';
import { groupsApi } from '../api';
import { CREATE_GROUP_CATEGORIES } from '../utils/format';

export default function CreateGroupModal({ onClose, onCreated }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState(CREATE_GROUP_CATEGORIES[0]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Nama grup wajib diisi');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const data = await groupsApi.create({
        name: name.trim(),
        category,
      });
      onCreated(data.group);
      onClose();
    } catch (err) {
      setError(err.message || 'Gagal membuat grup');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-dialog" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Buat Grup Baru</h2>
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
              <label className="form-label" htmlFor="group-name">
                Nama Grup
              </label>
              <input
                id="group-name"
                type="text"
                className="form-input"
                placeholder="Trip Bandung"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoFocus
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="group-category">
                Kategori
              </label>
              <select
                id="group-category"
                className="form-select"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                {CREATE_GROUP_CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
