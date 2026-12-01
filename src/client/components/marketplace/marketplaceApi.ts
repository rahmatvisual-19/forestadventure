export interface MpUser {
  id: number;
  nama: string;
  email: string;
  no_hp: string;
  role: string;
}

export interface MpSession {
  token: string;
  user: MpUser;
}

export interface MpCategory {
  id: number;
  nama: string;
  slug: string;
  _count?: { products: number };
}

export interface MpProductImage {
  id: number;
  product_id: number;
  url: string;
  urutan: number;
}

export interface MpProduct {
  id: number;
  seller_id: number;
  category_id: number;
  nama: string;
  slug: string;
  deskripsi: string;
  harga: number;
  stok: number;
  kondisi: 'BARU' | 'BEKAS';
  lokasi: string;
  status: 'AKTIF' | 'NONAKTIF' | 'HABIS';
  terjual: number;
  created_at: string;
  category: MpCategory;
  seller: { id: number; nama: string; no_hp?: string; dibuat_pada?: string };
  images: MpProductImage[];
  rating_avg: number;
  review_count: number;
  is_favorite?: boolean;
  reviews?: Array<{
    id: number;
    rating: number;
    komentar: string;
    created_at: string;
    reviewer: { id: number; nama: string };
  }>;
}

export interface MpCourier {
  kode: string;
  nama: string;
  estimasi: string;
  ongkir: number;
}

export interface MpCartGroup {
  seller: { id: number; nama: string };
  subtotal: number;
  items: Array<{
    id: number;
    product_id: number;
    qty: number;
    subtotal: number;
    product: {
      id: number;
      nama: string;
      harga: number;
      stok: number;
      kondisi: string;
      lokasi: string;
      status: string;
      image_url: string | null;
    };
  }>;
}

export interface MpCartData {
  groups: MpCartGroup[];
  total_items: number;
  subtotal_all: number;
  couriers: MpCourier[];
}

export interface MpAddress {
  id: number;
  penerima: string;
  no_hp: string;
  alamat: string;
  kota: string;
  provinsi: string;
  kode_pos: string;
  is_default: boolean;
}

export interface MpOrder {
  id: number;
  kode_order: string;
  buyer_id: number;
  seller_id: number;
  alamat: {
    penerima: string;
    no_hp: string;
    alamat: string;
    kota: string;
    provinsi: string;
    kode_pos: string;
  };
  kurir: string;
  ongkir: number;
  subtotal: number;
  total: number;
  status:
    | 'MENUNGGU_PEMBAYARAN'
    | 'DIBAYAR'
    | 'DIPROSES'
    | 'DIKIRIM'
    | 'SELESAI'
    | 'DIBATALKAN';
  no_resi: string | null;
  payment_status: 'PENDING' | 'PAID' | 'EXPIRED' | 'FAILED';
  expires_at: string;
  created_at: string;
  buyer: { id: number; nama: string; no_hp?: string };
  seller: { id: number; nama: string; no_hp?: string };
  items: Array<{
    id: number;
    product_id: number;
    nama_snapshot: string;
    harga_snapshot: number;
    qty: number;
    product?: { id: number; images: MpProductImage[] };
  }>;
  payment?: {
    id: number;
    provider: string;
    provider_ref: string;
    status: string;
    paid_at: string | null;
  } | null;
  reviews?: Array<{ id: number; product_id: number; rating: number; komentar: string }>;
}

const MP_SESSION_KEY = 'atc_mp_session_v1';

export function getMpSession(): MpSession | null {
  try {
    const raw = localStorage.getItem(MP_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.token && parsed?.user?.id) return parsed as MpSession;
    return null;
  } catch {
    return null;
  }
}

export function setMpSession(session: MpSession | null): void {
  if (!session) {
    localStorage.removeItem(MP_SESSION_KEY);
    return;
  }
  localStorage.setItem(MP_SESSION_KEY, JSON.stringify(session));
}

export async function mpFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const session = getMpSession();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (session?.token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${session.token}`);
  }

  const res = await fetch(path, { ...options, headers });
  const json = await res.json().catch(() => ({
    success: false,
    message: 'Respons server tidak valid.',
  }));

  if (!res.ok || json.success === false) {
    const errMsg = json.message || json.error || `Gagal memproses permintaan (${res.status}).`;
    throw new Error(errMsg);
  }

  return json.data as T;
}

export function getOrderStatusLabel(status: MpOrder['status']): string {
  switch (status) {
    case 'MENUNGGU_PEMBAYARAN':
      return 'Menunggu Pembayaran';
    case 'DIBAYAR':
      return 'Dibayar';
    case 'DIPROSES':
      return 'Diproses';
    case 'DIKIRIM':
      return 'Dikirim';
    case 'SELESAI':
      return 'Selesai';
    case 'DIBATALKAN':
      return 'Dibatalkan';
    default:
      return status;
  }
}

export function getOrderStatusBadgeClass(status: MpOrder['status']): string {
  switch (status) {
    case 'MENUNGGU_PEMBAYARAN':
      return 'bg-amber/20 text-pine dark:text-amber border border-amber/50';
    case 'DIBAYAR':
      return 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30';
    case 'DIPROSES':
      return 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30';
    case 'DIKIRIM':
      return 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30';
    case 'SELESAI':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30';
    case 'DIBATALKAN':
      return 'bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30';
    default:
      return 'bg-pine/10 text-pine dark:text-offwhite';
  }
}
