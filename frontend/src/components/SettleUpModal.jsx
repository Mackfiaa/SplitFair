import { useMemo, useState } from 'react';
import { Check, Copy, Upload, X } from 'lucide-react';
import { settlementsApi } from '../api';

const MAX_FILE_SIZE = 2 * 1024 * 1024;

export default function SettleUpModal({
  groupId,
  currentUserId,
  members = [],
  simplifiedDebts = [],
  initialReceiverId = '',
  initialAmount = '',
  onClose,
  onSubmitted,
}) {
  const otherMembers = useMemo(
    () => members.filter((member) => Number(member.id) !== Number(currentUserId)),
    [members, currentUserId]
  );

  const defaultDebt = useMemo(() => {
    return simplifiedDebts.find(
      (debt) => Number(debt.fromUser.id) === Number(currentUserId)
    );
  }, [simplifiedDebts, currentUserId]);

  const [receiverId, setReceiverId] = useState(() => {
    if (initialReceiverId) {
      return String(initialReceiverId);
    }
    if (defaultDebt) {
      return String(defaultDebt.toUser.id);
    }
    return otherMembers[0] ? String(otherMembers[0].id) : '';
  });

  const [amount, setAmount] = useState(() => {
    if (initialAmount) {
      return String(initialAmount);
    }
    if (defaultDebt) {
      return String(defaultDebt.amount);
    }
    return '';
  });

  const [proofFile, setProofFile] = useState(null);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedReceiver = useMemo(
    () => otherMembers.find((member) => String(member.id) === String(receiverId)) || null,
    [otherMembers, receiverId]
  );

  const handleReceiverChange = (nextId) => {
    setReceiverId(nextId);
    setCopiedAccount(false);
    const matchingDebt = simplifiedDebts.find(
      (debt) =>
        Number(debt.fromUser.id) === Number(currentUserId) &&
        String(debt.toUser.id) === String(nextId)
    );
    if (matchingDebt && !initialAmount) {
      setAmount(String(matchingDebt.amount));
    }
  };

  const handleCopyAccount = async () => {
    if (!selectedReceiver || !selectedReceiver.account_number) {
      return;
    }
    try {
      await navigator.clipboard.writeText(selectedReceiver.account_number);
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 1800);
    } catch {
      setCopiedAccount(false);
    }
  };

  const handleFileChange = (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) {
      setProofFile(null);
      return;
    }
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setError('Bukti harus JPG atau PNG');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError('Ukuran file maksimal 2 MB');
      event.target.value = '';
      return;
    }
    setError('');
    setProofFile(file);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    const numericAmount = Number(amount);
    if (!receiverId) {
      setError('Pilih penerima dana');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Nominal harus lebih dari 0');
      return;
    }
    if (!proofFile) {
      setError('Bukti transfer wajib diunggah');
      return;
    }

    const formData = new FormData();
    formData.append('receiver_id', receiverId);
    formData.append('amount', String(numericAmount));
    formData.append('proof', proofFile);

    setSubmitting(true);
    try {
      const data = await settlementsApi.create(groupId, formData);
      onSubmitted(data.settlement);
      onClose();
    } catch (err) {
      setError(err.message || 'Gagal mengirim bukti bayar');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-dialog" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Settle Up / Bayar</h2>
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

            {otherMembers.length === 0 ? (
              <div className="alert alert-error">Belum ada anggota lain</div>
            ) : (
              <>
                <div className="form-group">
                  <label className="form-label" htmlFor="settle-receiver">
                    Penerima Dana
                  </label>
                  <select
                    id="settle-receiver"
                    className="form-select"
                    value={receiverId}
                    onChange={(event) => handleReceiverChange(event.target.value)}
                    required
                  >
                    {otherMembers.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.name}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedReceiver && (
                  <div className="bank-info-box">
                    <div className="bank-info-text">
                      <span className="bank-info-label">Rekening Penerima</span>
                      {selectedReceiver.account_number ? (
                        <>
                          <span className="bank-info-value tabular-nums">
                            {selectedReceiver.bank_name || 'Bank'} - {selectedReceiver.account_number}
                          </span>
                          <span className="bank-info-label">
                            a.n. {selectedReceiver.account_holder || selectedReceiver.name}
                          </span>
                        </>
                      ) : (
                        <span className="bank-info-value">Rekening belum diisi</span>
                      )}
                    </div>

                    {selectedReceiver.account_number && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={handleCopyAccount}
                      >
                        {copiedAccount ? <Check size={14} /> : <Copy size={14} />}
                        <span>{copiedAccount ? 'Tersalin' : 'Salin'}</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label" htmlFor="settle-amount">
                    Nominal (Rp)
                  </label>
                  <input
                    id="settle-amount"
                    type="number"
                    min="1"
                    step="any"
                    className="form-input tabular-nums"
                    placeholder="250000"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <span className="form-label">Bukti Transfer (Wajib)</span>
                  <label className="file-drop">
                    <span className="file-drop-label">
                      <Upload size={15} />
                      <span>{proofFile ? proofFile.name : 'Pilih JPG / PNG (maks 2 MB)'}</span>
                    </span>
                    <span className="btn btn-outline btn-sm">Pilih</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                      onChange={handleFileChange}
                    />
                  </label>
                </div>
              </>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Batal
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting || otherMembers.length === 0}
            >
              {submitting ? 'Mengirim...' : 'Kirim Bukti'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
