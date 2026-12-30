export function formatRupiah(amount) {
  const numeric = Number(amount || 0);
  const rounded = Math.round(Math.abs(numeric));
  const formatted = rounded.toLocaleString('id-ID');
  if (numeric < 0 && rounded > 0) {
    return `-Rp${formatted}`;
  }
  return `Rp${formatted}`;
}

export function formatCompactRupiah(amount) {
  const numeric = Math.abs(Number(amount || 0));
  if (numeric >= 1000000) {
    const val = (numeric / 1000000).toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
    return `Rp${val}jt`;
  }
  if (numeric >= 1000) {
    const val = Math.round(numeric / 1000).toLocaleString('id-ID');
    return `Rp${val}k`;
  }
  return `Rp${Math.round(numeric).toLocaleString('id-ID')}`;
}

export function formatShortDate(dateValue) {
  if (!dateValue) {
    return '-';
  }
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return String(dateValue);
  }
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getTodayIso() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getInitials(name) {
  if (!name) {
    return 'U';
  }
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function getStatusBadgeClass(status) {
  if (status === 'Lunas' || status === 'CONFIRMED') {
    return 'badge badge-lunas';
  }
  if (status === 'Menunggu Verifikasi' || status === 'PENDING') {
    return 'badge badge-pending';
  }
  return 'badge badge-unpaid';
}

export function getSettlementStatusLabel(status) {
  if (status === 'CONFIRMED') {
    return 'Dikonfirmasi';
  }
  if (status === 'PENDING') {
    return 'Menunggu Verifikasi';
  }
  if (status === 'REJECTED') {
    return 'Ditolak';
  }
  return status || '-';
}

export const GROUP_CATEGORIES = [
  'Semua',
  'Kerja Kelompok',
  'Trip',
  'Nongkrong',
  'Patungan Belanja',
  'Lainnya',
];

export const CREATE_GROUP_CATEGORIES = GROUP_CATEGORIES.filter((item) => item !== 'Semua');

export const EXPENSE_CATEGORIES = [
  'Penginapan',
  'Konsumsi',
  'Transportasi',
  'Lainnya',
];

export const EXPENSE_CATEGORY_COLORS = {
  Penginapan: '#115E59',
  Konsumsi: '#14B8A6',
  Transportasi: '#D99B4E',
  Lainnya: '#64748B',
};
