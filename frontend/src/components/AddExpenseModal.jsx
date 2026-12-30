import { useMemo, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { expensesApi } from '../api';
import { EXPENSE_CATEGORIES, formatRupiah, getTodayIso } from '../utils/format';

const MAX_FILE_SIZE = 2 * 1024 * 1024;

export default function AddExpenseModal({ groupId, members = [], onClose, onCreated }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [totalAmount, setTotalAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(getTodayIso());
  const [splitType, setSplitType] = useState('EQUAL');
  const [selectedIds, setSelectedIds] = useState(() => members.map((m) => Number(m.id)));
  const [customAmounts, setCustomAmounts] = useState(() => {
    const initial = {};
    for (const member of members) {
      initial[Number(member.id)] = '';
    }
    return initial;
  });
  const [receiptFile, setReceiptFile] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const numericTotal = Number(totalAmount || 0);

  const customSummary = useMemo(() => {
    let allocated = 0;
    for (const id of selectedIds) {
      const val = Number(customAmounts[id] || 0);
      if (Number.isFinite(val) && val > 0) {
        allocated += val;
      }
    }
    const diff = Math.round((numericTotal - allocated) * 100) / 100;
    return { allocated, diff };
  }, [selectedIds, customAmounts, numericTotal]);

  const equalPreview = useMemo(() => {
    if (!numericTotal || selectedIds.length === 0) {
      return 0;
    }
    return Math.floor(numericTotal / selectedIds.length);
  }, [numericTotal, selectedIds.length]);

  const toggleMember = (memberId) => {
    setSelectedIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  };

  const handleFileChange = (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) {
      setReceiptFile(null);
      return;
    }
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setError('File harus JPG atau PNG');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError('Ukuran file maksimal 2 MB');
      event.target.value = '';
      return;
    }
    setError('');
    setReceiptFile(file);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('Judul wajib diisi');
      return;
    }

    if (!Number.isFinite(numericTotal) || numericTotal <= 0) {
      setError('Nominal harus lebih dari 0');
      return;
    }

    if (selectedIds.length === 0) {
      setError('Pilih minimal 1 anggota');
      return;
    }

    if (splitType === 'CUSTOM' && Math.abs(customSummary.diff) > 0.001) {
      setError('Total custom harus sesuai nominal');
      return;
    }

    const formData = new FormData();
    formData.append('title', title.trim());
    formData.append('category', category);
    formData.append('total_amount', String(numericTotal));
    formData.append('expense_date', expenseDate);
    formData.append('split_type', splitType);

    if (splitType === 'EQUAL') {
      formData.append('participant_ids', JSON.stringify(selectedIds));
    } else {
      const splits = selectedIds.map((userId) => ({
        user_id: userId,
        amount_owed: Number(customAmounts[userId] || 0),
      }));
      formData.append('splits', JSON.stringify(splits));
    }

    if (receiptFile) {
      formData.append('receipt', receiptFile);
    }

    setSubmitting(true);
    try {
      const data = await expensesApi.create(groupId, formData);
      onCreated(data.expense);
      onClose();
    } catch (err) {
      setError(err.message || 'Gagal mencatat pengeluaran');
    } finally {
      setSubmitting(false);
    }
  };

  const customMismatch = splitType === 'CUSTOM' && (numericTotal <= 0 || Math.abs(customSummary.diff) > 0.001);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-dialog modal-wide"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <h2 className="modal-title">Catat Pengeluaran</h2>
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
          <div className="modal-body modal-scroll">
            {error && <div className="alert alert-error">{error}</div>}

            <div className="form-group">
              <label className="form-label" htmlFor="exp-title">
                Keperluan
              </label>
              <input
                id="exp-title"
                type="text"
                className="form-input"
                placeholder="Sewa Villa 3 Hari"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                autoFocus
                required
              />
            </div>

            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label" htmlFor="exp-category">
                  Kategori
                </label>
                <select
                  id="exp-category"
                  className="form-select"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  {EXPENSE_CATEGORIES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="exp-date">
                  Tanggal
                </label>
                <input
                  id="exp-date"
                  type="date"
                  className="form-input"
                  value={expenseDate}
                  onChange={(event) => setExpenseDate(event.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="exp-amount">
                Nominal (Rp)
              </label>
              <input
                id="exp-amount"
                type="number"
                min="1"
                step="any"
                className="form-input tabular-nums"
                placeholder="150000"
                value={totalAmount}
                onChange={(event) => setTotalAmount(event.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <span className="form-label">Metode Pembagian</span>
              <div className="segmented-control">
                <button
                  type="button"
                  className={`segmented-btn${splitType === 'EQUAL' ? ' active' : ''}`}
                  onClick={() => setSplitType('EQUAL')}
                >
                  Bagi Rata
                </button>
                <button
                  type="button"
                  className={`segmented-btn${splitType === 'CUSTOM' ? ' active' : ''}`}
                  onClick={() => setSplitType('CUSTOM')}
                >
                  Custom
                </button>
              </div>
            </div>

            <div className="form-group">
              <span className="form-label">
                Anggota ({selectedIds.length} dipilih)
              </span>
              <div className="participant-list">
                {members.map((member) => {
                  const memberId = Number(member.id);
                  const checked = selectedIds.includes(memberId);
                  return (
                    <div key={memberId} className="participant-row">
                      <label className="participant-check">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMember(memberId)}
                        />
                        <span>{member.name}</span>
                      </label>

                      {splitType === 'EQUAL' ? (
                        <span className="tabular-nums" style={{ fontSize: 12.5, color: 'var(--color-text-secondary)' }}>
                          {checked ? formatRupiah(equalPreview) : 'Rp0'}
                        </span>
                      ) : (
                        <input
                          type="number"
                          min="0"
                          step="any"
                          className="custom-amount-input tabular-nums"
                          placeholder="0"
                          disabled={!checked}
                          value={checked ? customAmounts[memberId] : ''}
                          onChange={(event) =>
                            setCustomAmounts((prev) => ({
                              ...prev,
                              [memberId]: event.target.value,
                            }))
                          }
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {splitType === 'CUSTOM' && (
                <div
                  className={`split-diff-bar tabular-nums ${
                    Math.abs(customSummary.diff) <= 0.001 && numericTotal > 0
                      ? 'split-diff-ok'
                      : 'split-diff-bad'
                  }`}
                >
                  <span>
                    {Math.abs(customSummary.diff) <= 0.001 && numericTotal > 0
                      ? 'Total Sesuai'
                      : 'Sisa Selisih'}
                  </span>
                  <span>{formatRupiah(customSummary.diff)}</span>
                </div>
              )}
            </div>

            <div className="form-group">
              <span className="form-label">
                Bukti Nota
                <span className="form-label-optional">(Opsional, maks 2 MB)</span>
              </span>
              <label className="file-drop">
                <span className="file-drop-label">
                  <Upload size={15} />
                  <span>{receiptFile ? receiptFile.name : 'Pilih JPG / PNG'}</span>
                </span>
                <span className="btn btn-outline btn-sm">Pilih</span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                  onChange={handleFileChange}
                />
              </label>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Batal
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting || customMismatch}
            >
              {submitting ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
