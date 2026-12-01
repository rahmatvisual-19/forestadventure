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

export type CrudAction = 'read' | 'create' | 'update' | 'delete';

export type PagePermissionsMap = Partial<Record<AdminPageKey, CrudAction[]>>;

export interface AdminPageDefinition {
  key: AdminPageKey;
  label: string;
  path: string;
  description: string;
  availableActions: CrudAction[];
  actionLabels?: Partial<Record<CrudAction, string>>;
}

export const CRUD_ACTION_LABELS: Record<CrudAction, string> = {
  read: 'Lihat',
  create: 'Tambah',
  update: 'Ubah',
  delete: 'Hapus',
};

export const CRUD_SHORT_LABELS: Record<CrudAction, string> = {
  read: 'R',
  create: 'C',
  update: 'U',
  delete: 'D',
};

export const ADMIN_PAGES: AdminPageDefinition[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    path: '/admin',
    description: 'Ringkasan statistik & jadwal harian',
    availableActions: ['read'],
  },
  {
    key: 'pesanan',
    label: 'Pesanan',
    path: '/admin/pesanan',
    description: 'Konfirmasi, ubah, pengambilan, pengembalian & tolak sewa',
    availableActions: ['read', 'update', 'delete'],
    actionLabels: {
      read: 'Lihat',
      update: 'Proses/Ubah',
      delete: 'Tolak/Batal',
    },
  },
  {
    key: 'invoice',
    label: 'Invoice',
    path: '/admin/invoice',
    description: 'Tagihan, buat invoice, revisi & catat pembayaran',
    availableActions: ['read', 'create', 'update'],
    actionLabels: {
      read: 'Lihat',
      create: 'Buat',
      update: 'Revisi/Bayar',
    },
  },
  {
    key: 'alat',
    label: 'Alat & Stok',
    path: '/admin/alat',
    description: 'Inventaris alat sewa, harga, stok & kategori',
    availableActions: ['read', 'create', 'update', 'delete'],
  },
  {
    key: 'jual_beli',
    label: 'Barang Dijual',
    path: '/admin/jual-beli',
    description: 'Kelola produk jual beli (marketplace)',
    availableActions: ['read', 'create', 'update', 'delete'],
  },
  {
    key: 'pelanggan',
    label: 'Pelanggan',
    path: '/admin/pelanggan',
    description: 'Database pelanggan & catatan internal',
    availableActions: ['read', 'update'],
    actionLabels: {
      read: 'Lihat',
      update: 'Ubah Catatan',
    },
  },
  {
    key: 'laporan',
    label: 'Laporan',
    path: '/admin/laporan',
    description: 'Laporan transaksi, pendapatan & ekspor CSV',
    availableActions: ['read'],
  },
  {
    key: 'pengguna',
    label: 'Pengguna',
    path: '/admin/pengguna',
    description: 'Kelola akun staf & hak akses halaman',
    availableActions: ['read', 'create', 'update', 'delete'],
  },
  {
    key: 'pengaturan',
    label: 'Pengaturan',
    path: '/admin/pengaturan',
    description: 'Identitas toko, WhatsApp, QRIS & template',
    availableActions: ['read', 'update'],
  },
];

export const ALL_ADMIN_PAGE_KEYS: AdminPageKey[] = ADMIN_PAGES.map((p) => p.key);
export const DEFAULT_PETUGAS_PAGES: AdminPageKey[] = ['dashboard', 'pesanan'];

const PAGE_DEF_MAP = new Map<AdminPageKey, AdminPageDefinition>(
  ADMIN_PAGES.map((p) => [p.key, p])
);
const VALID_ACTIONS = new Set<CrudAction>(['read', 'create', 'update', 'delete']);

export function buildFullPermissionsMap(): PagePermissionsMap {
  const map: PagePermissionsMap = {};
  for (const p of ADMIN_PAGES) {
    map[p.key] = [...p.availableActions];
  }
  return map;
}

export function buildReadOnlyPermissionsMap(
  keys: AdminPageKey[] = ALL_ADMIN_PAGE_KEYS
): PagePermissionsMap {
  const map: PagePermissionsMap = {};
  for (const key of keys) {
    if (PAGE_DEF_MAP.has(key)) {
      map[key] = ['read'];
    }
  }
  return map;
}

export function buildDefaultPetugasPermissionsMap(): PagePermissionsMap {
  return {
    dashboard: ['read'],
    pesanan: ['read', 'update'],
  };
}

/**
 * Membersihkan input izin (baik format array lama ["alat"] maupun objek CRUD baru {"alat":["read","update"]}).
 * Aturan: jika create/update/delete dipilih, 'read' otomatis disertakan.
 */
export function sanitizePagePermissionsMap(input: unknown): PagePermissionsMap {
  const result: PagePermissionsMap = {};

  if (Array.isArray(input)) {
    for (const rawKey of input) {
      const key = String(rawKey || '').trim() as AdminPageKey;
      const def = PAGE_DEF_MAP.get(key);
      if (def) {
        result[key] = [...def.availableActions];
      }
    }
    return result;
  }

  if (input && typeof input === 'object') {
    for (const [rawKey, rawActions] of Object.entries(input as Record<string, unknown>)) {
      const key = rawKey.trim() as AdminPageKey;
      const def = PAGE_DEF_MAP.get(key);
      if (!def || !Array.isArray(rawActions)) continue;

      const allowedSet = new Set<CrudAction>();
      for (const act of rawActions) {
        const a = String(act || '').trim().toLowerCase() as CrudAction;
        if (VALID_ACTIONS.has(a) && def.availableActions.includes(a)) {
          allowedSet.add(a);
        }
      }
      if (allowedSet.size > 0) {
        allowedSet.add('read');
        result[key] = def.availableActions.filter((a) => allowedSet.has(a));
      }
    }
  }

  return result;
}

export function parseStoredPagePermissionsMap(
  raw: string | null | undefined,
  role: string
): PagePermissionsMap {
  const trimmed = (raw || '').trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      return sanitizePagePermissionsMap(parsed);
    } catch {
      // fallback ke default role
    }
  }
  if (role === 'admin' || role === 'owner') {
    return buildFullPermissionsMap();
  }
  return buildDefaultPetugasPermissionsMap();
}

export function getAllowedPagesFromMap(map: PagePermissionsMap): AdminPageKey[] {
  return ALL_ADMIN_PAGE_KEYS.filter((k) => Array.isArray(map[k]) && map[k]!.length > 0);
}

export function parseStoredPagePermissions(
  raw: string | null | undefined,
  role: string
): AdminPageKey[] {
  return getAllowedPagesFromMap(parseStoredPagePermissionsMap(raw, role));
}

export function serializePagePermissionsMap(map: PagePermissionsMap): string {
  const clean = sanitizePagePermissionsMap(map);
  return JSON.stringify(clean);
}

export function hasPagePermission(
  map: PagePermissionsMap | undefined,
  role: string | undefined,
  pageKey: AdminPageKey,
  action: CrudAction = 'read'
): boolean {
  if (!map || Object.keys(map).length === 0) {
    const fallback =
      role === 'admin' || role === 'owner'
        ? buildFullPermissionsMap()
        : buildDefaultPetugasPermissionsMap();
    return Boolean(fallback[pageKey]?.includes(action));
  }
  return Boolean(map[pageKey]?.includes(action));
}

export function isFullAdminPermissions(map: PagePermissionsMap): boolean {
  return ADMIN_PAGES.every((p) => {
    const granted = map[p.key] || [];
    return p.availableActions.every((act) => granted.includes(act));
  });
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
