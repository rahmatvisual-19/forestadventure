export type AdminPageKey =
  | 'dashboard'
  | 'pesanan'
  | 'invoice'
  | 'alat'
  | 'jual_beli'
  | 'pelanggan'
  | 'laporan'
  | 'pengguna'
  | 'pengaturan';

export interface AdminPageDefinition {
  key: AdminPageKey;
  label: string;
  path: string;
  description: string;
}

export const ADMIN_PAGES: AdminPageDefinition[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    path: '/admin',
    description: 'Ringkasan statistik & jadwal harian',
  },
  {
    key: 'pesanan',
    label: 'Pesanan',
    path: '/admin/pesanan',
    description: 'Konfirmasi, pengambilan & pengembalian sewa',
  },
  {
    key: 'invoice',
    label: 'Invoice',
    path: '/admin/invoice',
    description: 'Tagihan, pembayaran & cetak invoice',
  },
  {
    key: 'alat',
    label: 'Alat & Stok',
    path: '/admin/alat',
    description: 'Inventaris alat sewa, harga & kategori',
  },
  {
    key: 'jual_beli',
    label: 'Barang Dijual',
    path: '/admin/jual-beli',
    description: 'Kelola produk jual beli (marketplace)',
  },
  {
    key: 'pelanggan',
    label: 'Pelanggan',
    path: '/admin/pelanggan',
    description: 'Database pelanggan & catatan internal',
  },
  {
    key: 'laporan',
    label: 'Laporan',
    path: '/admin/laporan',
    description: 'Laporan transaksi, pendapatan & ekspor CSV',
  },
  {
    key: 'pengguna',
    label: 'Pengguna',
    path: '/admin/pengguna',
    description: 'Kelola akun staf & hak akses halaman',
  },
  {
    key: 'pengaturan',
    label: 'Pengaturan',
    path: '/admin/pengaturan',
    description: 'Identitas toko, WhatsApp, QRIS & template',
  },
];

export const ALL_ADMIN_PAGE_KEYS: AdminPageKey[] = ADMIN_PAGES.map((p) => p.key);

export const DEFAULT_PETUGAS_PAGES: AdminPageKey[] = ['dashboard', 'pesanan'];

const VALID_KEY_SET = new Set<string>(ALL_ADMIN_PAGE_KEYS);

export function sanitizePagePermissions(input: unknown): AdminPageKey[] {
  if (!Array.isArray(input)) return [];
  const unique = new Set<AdminPageKey>();
  for (const item of input) {
    const key = String(item || '').trim();
    if (VALID_KEY_SET.has(key)) {
      unique.add(key as AdminPageKey);
    }
  }
  return Array.from(unique);
}

export function parseStoredPagePermissions(
  raw: string | null | undefined,
  role: string
): AdminPageKey[] {
  const trimmed = (raw || '').trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const clean = sanitizePagePermissions(parsed);
      return clean;
    } catch {
      // fallback ke default role
    }
  }
  if (role === 'admin' || role === 'owner') {
    return [...ALL_ADMIN_PAGE_KEYS];
  }
  return [...DEFAULT_PETUGAS_PAGES];
}

export function serializePagePermissions(pages: AdminPageKey[]): string {
  const clean = sanitizePagePermissions(pages);
  return JSON.stringify(clean);
}

export function getPageKeyFromAdminPath(pathname: string): AdminPageKey | null {
  if (pathname === '/admin' || pathname === '/admin/') return 'dashboard';
  if (pathname.startsWith('/admin/pesanan')) return 'pesanan';
  if (pathname.startsWith('/admin/invoice')) return 'invoice';
  if (pathname.startsWith('/admin/alat')) return 'alat';
  if (pathname.startsWith('/admin/jual-beli')) return 'jual_beli';
  if (pathname.startsWith('/admin/pelanggan')) return 'pelanggan';
  if (pathname.startsWith('/admin/laporan')) return 'laporan';
  if (pathname.startsWith('/admin/pengguna')) return 'pengguna';
  if (pathname.startsWith('/admin/pengaturan')) return 'pengaturan';
  return null;
}

