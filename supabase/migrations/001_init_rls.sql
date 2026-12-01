-- =============================================================================
-- ERP-CAMP-2026: Adventure Time Camp - PostgreSQL Schema & Row Level Security
-- =============================================================================

CREATE TABLE IF NOT EXISTS items (
  id SERIAL PRIMARY KEY,
  nama TEXT NOT NULL,
  kategori TEXT NOT NULL,
  harga_per_hari INTEGER NOT NULL CHECK (harga_per_hari >= 0),
  stok_total INTEGER NOT NULL CHECK (stok_total >= 0),
  kondisi TEXT NOT NULL DEFAULT 'Baik',
  deskripsi TEXT NOT NULL,
  foto_url TEXT NOT NULL DEFAULT '',
  aktif BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS customers (
  id SERIAL PRIMARY KEY,
  nama TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  catatan_internal TEXT NOT NULL DEFAULT '',
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  nama TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'petugas')),
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  kode TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  tanggal_ambil TEXT NOT NULL,
  tanggal_kembali TEXT NOT NULL,
  durasi_hari INTEGER NOT NULL CHECK (durasi_hari >= 1),
  subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
  deposit INTEGER NOT NULL CHECK (deposit >= 0),
  status TEXT NOT NULL DEFAULT 'MENUNGGU_KONFIRMASI',
  alasan_penolakan TEXT,
  metode_penerimaan TEXT NOT NULL DEFAULT 'AMBIL_DI_TOKO',
  catatan TEXT,
  direspons_oleh INTEGER REFERENCES users(id),
  direspons_pada TIMESTAMPTZ,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES items(id),
  qty INTEGER NOT NULL CHECK (qty >= 1),
  harga_satuan INTEGER NOT NULL CHECK (harga_satuan >= 0)
);

CREATE TABLE IF NOT EXISTS order_logs (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id),
  aksi TEXT NOT NULL,
  dari_status TEXT,
  ke_status TEXT,
  catatan TEXT,
  waktu TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  nomor TEXT NOT NULL UNIQUE,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  token_publik TEXT NOT NULL UNIQUE,
  tanggal_terbit TEXT NOT NULL,
  jatuh_tempo TEXT NOT NULL,
  subtotal INTEGER NOT NULL DEFAULT 0,
  biaya_antar INTEGER NOT NULL DEFAULT 0,
  diskon INTEGER NOT NULL DEFAULT 0,
  deposit INTEGER NOT NULL DEFAULT 0,
  denda INTEGER NOT NULL DEFAULT 0,
  biaya_kerusakan INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  status_pembayaran TEXT NOT NULL DEFAULT 'BELUM_DIBAYAR',
  status_deposit TEXT NOT NULL DEFAULT 'DITAHAN',
  potongan_deposit INTEGER NOT NULL DEFAULT 0,
  alasan_potongan_deposit TEXT,
  jenis TEXT NOT NULL DEFAULT 'UTAMA',
  revisi_ke INTEGER NOT NULL DEFAULT 0,
  catatan_revisi TEXT,
  dibuat_oleh INTEGER REFERENCES users(id),
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id SERIAL PRIMARY KEY,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  deskripsi TEXT NOT NULL,
  qty INTEGER NOT NULL,
  harga_satuan INTEGER NOT NULL,
  jumlah_hari INTEGER NOT NULL,
  jumlah INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  tanggal TEXT NOT NULL,
  nominal INTEGER NOT NULL CHECK (nominal > 0),
  metode TEXT NOT NULL,
  catatan TEXT,
  dicatat_oleh INTEGER REFERENCES users(id),
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS returns (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES items(id),
  qty INTEGER NOT NULL CHECK (qty >= 1),
  tanggal_kembali_aktual TEXT NOT NULL,
  kondisi TEXT NOT NULL,
  catatan TEXT,
  denda INTEGER NOT NULL DEFAULT 0,
  biaya_kerusakan INTEGER NOT NULL DEFAULT 0,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS settings (
  kunci TEXT PRIMARY KEY,
  nilai TEXT NOT NULL
);

-- Indexes untuk performa query ketersediaan per tanggal & pencarian
CREATE INDEX IF NOT EXISTS idx_orders_dates_status ON orders(tanggal_ambil, tanggal_kembali, status);
CREATE INDEX IF NOT EXISTS idx_orders_kode ON orders(kode);
CREATE INDEX IF NOT EXISTS idx_invoices_nomor ON invoices(nomor);
CREATE INDEX IF NOT EXISTS idx_invoices_token ON invoices(token_publik);
