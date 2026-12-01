# Adventure Time Camp (ERP-CAMP-2026)

Sistem Pemesanan Online, Manajemen Inventaris Tanggal-Spesifik, dan Panel ERP/CRM untuk usaha penyewaan perlengkapan kemah **Adventure Time Camp**.

---

## 1. Alasan Pemilihan Tech Stack

- **Frontend**: **React 18 + TypeScript + Vite + React Router + Tailwind CSS + TanStack Query + React Hook Form + Zod**. Memberikan pengalaman katalog cepat bergaya ritel outdoor modern (inspirasi *nike.com*), validasi form ketat di sisi klien dan server, serta sinkronisasi state server yang responsif.
- **Backend & Database**: **Node.js (Express) + Prisma ORM** (disertai skema PostgreSQL produksi di `prisma/schema.postgresql.prisma` dan migrasi DDL + RLS di `supabase/migrations/001_init_rls.sql`, serta mode SQLite lokal `prisma/schema.prisma` agar langsung dapat dijalankan dan diuji tanpa ketergantungan layanan cloud eksternal).
  - **Mengapa memilih Express + Prisma dibandingkan langsung memanggil Supabase dari browser?**
    1. **Pencegahan Double Booking Konkuren di Server**: Saat dua admin menekan tombol **Konfirmasi pesanan** secara bersamaan untuk tanggal yang beririsan, server Express mengeksekusi pemeriksaan stok dan penguncian status di dalam *serialized mutex queue* + transaksi database (`prisma.$transaction`), sehingga mustahil terjadi *race condition*.
    2. **Konsistensi Perhitungan Uang & Penomoran Unik**: Seluruh perhitungan durasi, subtotal, pembulatan deposit ke ribuan terdekat, denda keterlambatan 50%, pemotongan deposit, dan penomoran `INV-YYYYMM-0001` dilakukan satu pintu di server menggunakan modul teruji (`src/shared/businessRules.ts`).
    3. **Otorisasi Role Ketat (`admin` vs `petugas`)**: Middleware JWT di server memblokir akses `petugas` ke endpoint keuangan, pengaturan, pengguna, laporan, dan master data dengan HTTP `403 Forbidden`.
- **Cetak & PDF Invoice**: Menggunakan halaman invoice publik (`/invoice/:kode?token=...`) dengan stylesheet cetak `@media print` ukuran **A4 portrait** dan pemicu `window.print()`, sehingga hasil cetak kertas maupun simpan PDF 100% identik dengan tampilan layar tanpa distorsi font.

---

## 2. Daftar Variabel Environment (`.env`)

Salin `.env.example` menjadi `.env`:

| Variabel | Contoh Nilai | Keterangan |
|---|---|---|
| `DATABASE_URL` | `"file:./dev.db"` | URL database Prisma (SQLite lokal atau `postgresql://...` untuk PostgreSQL/Supabase) |
| `JWT_SECRET` | `"erp-camp-2026-secret-key-adventure-time-camp"` | Kunci rahasia penandatanganan token autentikasi JWT |
| `PORT` | `3001` | Port HTTP untuk backend server Express |
| `VITE_API_URL` | `"/api"` | Base path API yang di-proxy oleh Vite ke backend |

---

## 3. Cara Menjalankan Aplikasi

```bash
# 1. Instal seluruh dependensi
npm install

# 2. Sinkronisasi skema database Prisma
npm run db:push

# 3. Isi data awal (12 alat, 2 akun, 6 pesanan, 4 invoice, dan pengaturan usaha)
npm run seed

# 4. Jalankan server backend (port 3001) + frontend Vite (port 5173) secara bersamaan
npm run dev
```

Buka aplikasi di browser: **`http://localhost:5173`**

Untuk menjalankan tes otomatis (Vitest + Supertest) dan build produksi:

```bash
# Jalankan tes otomatis (perhitungan biaya/deposit/denda, deteksi bentrok & konkurensi, transisi status, nomor invoice, RBAC)
npm test

# Build frontend untuk produksi
npm run build
```

---

## 4. Akun Seed Awal (Wajib Diganti di Produksi)

| Role | Email | Kata Sandi Awal | Hak Akses |
|---|---|---|---|
| **Admin** | `admin@adventuretimecamp.id` | `AdminCamp2026!` | Akses penuh: Dashboard, Pesanan, Konfirmasi/Tolak, Invoice & Pembayaran, Pengembalian, Alat, Pelanggan, Laporan, Pengguna, Pengaturan |
| **Petugas** | `petugas@adventuretimecamp.id` | `PetugasCamp2026!` | Operasional lapangan: Dashboard, Pesanan hari ini, Tandai Diambil, dan Pemeriksaan Pengembalian Alat |

### Data Pesanan Contoh Siap Uji (di halaman `/cek-pesanan` & `/admin/pesanan`)
1. `ATC-10001` (WA: `081234560001`): Status **Menunggu konfirmasi** (masuk > 3 jam lalu, memicu indikator `> 2 jam belum direspons` di Dashboard).
2. `ATC-10002` (WA: `081234560002`): Status **Dikonfirmasi** (pengambilan hari ini, memiliki Invoice `INV-YYYYMM-0001` berstatus **Dibayar sebagian**).
3. `ATC-10003` (WA: `081234560003`): Status **Sedang disewa** (pengembalian hari ini, memiliki Invoice `INV-YYYYMM-0002` berstatus **Lunas**).
4. `ATC-10004` (WA: `081234560004`): Status **Terlambat** (otomatis terdeteksi karena status `SEDANG_DISEWA` dan tanggal kembali sudah lewat 2 hari, memiliki Invoice `INV-YYYYMM-0003` berstatus **Belum dibayar**).
5. `ATC-10005` (WA: `081234560005`): Status **Selesai** (alat sudah kembali dalam kondisi baik, deposit dikembalikan penuh, Invoice `INV-YYYYMM-0004` **Lunas**).
6. `ATC-10006` (WA: `081234560006`): Status **Ditolak** (beserta alasan penolakan yang tampil di halaman Cek Pesanan).

---

## 5. Asumsi Bisnis yang Digunakan

1. **Deteksi Irisan Tanggal Sewa Inklusif (`ambilA <= kembaliB && kembaliA >= ambilB`)**: Jika Pesanan A kembali pada tanggal 15 dan Pesanan B diambil pada tanggal 15, unit yang sama dianggap beririsan agar petugas memiliki waktu memeriksa/membersihkan alat dan mencegah bentrok jam pengambilan vs pengembalian di hari yang sama.
2. **Pembulatan Deposit ke Ribuan Terdekat**: Deposit dihitung 20% dari subtotal sewa lalu dibulatkan ke ribuan Rupiah terdekat (`Math.round(raw / 1000) * 1000`) untuk memudahkan pengembalian uang tunai di toko.
3. **Kompensasi Otomatis Deposit terhadap Denda/Kerusakan**: Saat pengembalian alat mencatat keterlambatan atau kerusakan, uang deposit pelanggan yang ditahan otomatis dipotong terlebih dahulu untuk menutupi denda/biaya kerusakan. Jika total denda/kerusakan melebihi deposit, selisih kekurangannya menjadi sisa tagihan pada Invoice Tambahan yang dibuat otomatis.
4. **Pencocokan Nomor WhatsApp Fleksibel**: Saat pelanggan mengecek pesanan di `/cek-pesanan`, sistem mencocokkan 8 digit terakhir nomor WhatsApp sehingga pelanggan tetap dapat masuk baik menulis awalan `0812...`, `62812...`, maupun `+62812...`.
