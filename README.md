# SplitFair

Aplikasi web manajemen patungan dan pelunasan transparan untuk grup menggunakan PostgreSQL, Express.js, dan React.js (Vite).

## Prasyarat

- Node.js 18+
- PostgreSQL 14+

## 1. Setup Database (`schema.sql`)

Buat database PostgreSQL lalu jalankan skema tabel:

```bash
createdb splitfair
psql -U postgres -d splitfair -f backend/schema.sql
```

## 2. Jalankan Backend (`/backend`)

Masuk ke folder `backend`, salin konfigurasi environment, lalu pasang dependensi dan jalankan server:

```bash
cd backend
cp .env.example .env
```

Sesuaikan isi `backend/.env`:

```env
PORT=5000
DATABASE_URL=postgresql://postgres:password@localhost:5432/splitfair
JWT_SECRET=ganti_dengan_secret_yang_aman
```

Install dependensi dan jalankan backend:

```bash
npm install
npm run dev
```

Backend berjalan di `http://localhost:5000` (file upload disajikan pada `/uploads`).

## 3. Jalankan Frontend (`/frontend`)

Buka terminal baru, masuk ke folder `frontend`, lalu salin konfigurasi environment jika perlu:

```bash
cd frontend
cp .env.example .env
```

Pastikan `frontend/.env` mengarah ke URL backend:

```env
VITE_API_URL=http://localhost:5000
```

Install dependensi dan jalankan aplikasi:

```bash
npm install
npm run dev
```

Frontend berjalan di `http://localhost:5173`.

## Build Produksi Frontend

```bash
cd frontend
npm run build
```
