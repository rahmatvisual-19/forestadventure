import crypto from 'crypto';

export type MpOrderStatus =
  | 'MENUNGGU_PEMBAYARAN'
  | 'DIBAYAR'
  | 'DIPROSES'
  | 'DIKIRIM'
  | 'SELESAI'
  | 'DIBATALKAN';

export type MpActorRole = 'buyer' | 'seller' | 'system';

export interface CourierOption {
  kode: string;
  nama: string;
  estimasi: string;
  ongkir: number;
}

export const COURIER_OPTIONS: CourierOption[] = [
  { kode: 'JNE_REG', nama: 'JNE Reguler', estimasi: '2-3 hari', ongkir: 18000 },
  { kode: 'JNT_EXP', nama: 'J&T Express', estimasi: '2-3 hari', ongkir: 16000 },
  { kode: 'SICEPAT', nama: 'SiCepat Reguler', estimasi: '1-3 hari', ongkir: 15000 },
  { kode: 'INSTAN_LOKAL', nama: 'Kurir Instan Lokal', estimasi: 'Hari yang sama', ongkir: 25000 },
];

export const PAYMENT_EXPIRY_HOURS = 24;

export function getCourierByCode(kode: string): CourierOption | null {
  const clean = (kode || '').trim().toUpperCase();
  return COURIER_OPTIONS.find((c) => c.kode === clean) || null;
}

/**
 * Hitung subtotal, ongkir, dan total untuk satu pesanan penjual (semua integer rupiah).
 */
export function calculateSellerOrderTotals(
  items: Array<{ harga: number; qty: number }>,
  kurirKode: string
): { subtotal: number; ongkir: number; total: number; kurir: CourierOption } {
  const kurir = getCourierByCode(kurirKode);
  if (!kurir) {
    throw new Error('Metode pengiriman (kurir) tidak valid.');
  }
  const subtotal = items.reduce((sum, item) => {
    const harga = Math.max(0, Math.round(item.harga));
    const qty = Math.max(0, Math.round(item.qty));
    return sum + harga * qty;
  }, 0);
  const ongkir = kurir.ongkir;
  return {
    subtotal,
    ongkir,
    total: subtotal + ongkir,
    kurir,
  };
}

/**
 * State machine transisi status pesanan marketplace sesuai peran.
 */
export function canTransitionMpOrderStatus(
  current: string,
  next: string,
  actor: MpActorRole
): boolean {
  if (current === next) return false;

  switch (current) {
    case 'MENUNGGU_PEMBAYARAN':
      if (next === 'DIBAYAR') return actor === 'system';
      if (next === 'DIBATALKAN') return actor === 'buyer' || actor === 'seller' || actor === 'system';
      return false;

    case 'DIBAYAR':
      if (next === 'DIPROSES') return actor === 'seller';
      if (next === 'DIBATALKAN') return actor === 'seller';
      return false;

    case 'DIPROSES':
      if (next === 'DIKIRIM') return actor === 'seller';
      if (next === 'DIBATALKAN') return actor === 'seller';
      return false;

    case 'DIKIRIM':
      if (next === 'SELESAI') return actor === 'buyer';
      return false;

    case 'SELESAI':
    case 'DIBATALKAN':
    default:
      return false;
  }
}

export function isOrderPaymentExpired(expiresAt: Date | string, now: Date = new Date()): boolean {
  return new Date(expiresAt).getTime() <= now.getTime();
}

export function calculatePaymentExpiresAt(from: Date = new Date()): Date {
  return new Date(from.getTime() + PAYMENT_EXPIRY_HOURS * 60 * 60 * 1000);
}

/**
 * Sanitasi teks polos untuk mencegah XSS tersimpan (menghapus tag HTML berbahaya).
 */
export function sanitizeText(value: string): string {
  return String(value || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\u0000/g, '')
    .trim();
}

export function slugify(text: string): string {
  const base = sanitizeText(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || 'produk';
}

export function createUniqueSlug(text: string): string {
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${slugify(text)}-${suffix}`;
}

export function generateMpOrderCode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `MP-${y}${m}${d}-${rand}`;
}
