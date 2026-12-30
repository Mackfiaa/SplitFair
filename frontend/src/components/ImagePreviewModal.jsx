import { useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { getAssetUrl } from '../api';

export default function ImagePreviewModal({ title = 'Preview Bukti', imageUrl, onClose }) {
  const [failed, setFailed] = useState(false);
  const resolvedUrl = getAssetUrl(imageUrl);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="lightbox-dialog" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{title}</h2>
          <div className="action-group">
            {resolvedUrl && (
              <a
                href={resolvedUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-outline btn-sm"
              >
                <ExternalLink size={14} />
                <span>Buka Asli</span>
              </a>
            )}
            <button
              type="button"
              className="modal-close"
              onClick={onClose}
              aria-label="Tutup"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="lightbox-body">
          {failed || !resolvedUrl ? (
            <div className="lightbox-error">Gambar tidak dapat dimuat</div>
          ) : (
            <img
              src={resolvedUrl}
              alt={title}
              className="lightbox-image"
              onError={() => setFailed(true)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
