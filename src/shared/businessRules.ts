import { OrderStatus, PaymentStatus, DepositStatus } from './types';

/**
 * Menghitung durasi sewa dalam hari dari tanggal_ambil dan tanggal_kembali (format YYYY-MM-DD).
 * Durasi minimal 1 hari. Jika tanggal_kembali <= tanggal_ambil, lempar error.
 */
export function calculateDurationDays(tanggalAmbil: string, tanggalKembali: string): number {
  const start = new Date(`${tanggalAmbil}T00:00:00Z`);
  const end = new Date(`${tanggalKembali}T00:00:00Z`);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    throw new Error('Format tanggal tidak valid. Gunakan YYYY-MM-DD.');
  }
  const diffMs = end.getTime() - start.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays < 1) {
    throw new Error('Tanggal kembali harus minimal 1 hari setelah tanggal ambil.');
  }
  return diffDays;
}

export interface TieredPriceInput {
  harga_per_hari: number;
  harga_hari_2?: number | null;
  harga_hari_3_dst?: number | null;
}

/**
 * Menghitung biaya sewa 1 unit alat berdasarkan skema harga berjenjang (tiered pricing):
 * - Sewa 1 hari: tarif normal Hari ke-1 (harga_per_hari).
 * - Sewa 2 hari: tarif paket 2 hari = harga_per_hari + harga_hari_2.
 * - Sewa >= 3 hari: tarif paket 2 hari + ((durasi - 2) * harga_hari_3_dst).
 * Jika harga_hari_2 / harga_hari_3_dst tidak disetel (null/undefined), fallback ke tarif flat.
 */
export function calculateTieredItemRentalCost(
  item: TieredPriceInput,
  durasiHari: number
): number {
  const days = Math.round(durasiHari);
  if (days < 1) {
    throw new Error('Durasi minimal 1 hari.');
  }
  const h1 = Math.round(item.harga_per_hari);
  if (h1 < 0) {
    throw new Error('Harga alat harus bernilai positif.');
  }
  const h2 =
    item.harga_hari_2 !== undefined && item.harga_hari_2 !== null
      ? Math.max(0, Math.round(item.harga_hari_2))
      : h1;
  const h3 =
    item.harga_hari_3_dst !== undefined && item.harga_hari_3_dst !== null
      ? Math.max(0, Math.round(item.harga_hari_3_dst))
      : h2;

  if (days === 1) return h1;
  if (days === 2) return h1 + h2;
  return h1 + h2 + (days - 2) * h3;
}

/**
 * Menghitung selisih penghematan diskon berjenjang dibanding tarif normal flat (harga_per_hari x durasi x qty).
 */
export function calculateTieredItemSavings(
  item: TieredPriceInput,
  durasiHari: number,
  qty = 1
): number {
  const days = Math.max(1, Math.round(durasiHari));
  const units = Math.max(1, Math.round(qty));
  const normal = Math.round(item.harga_per_hari) * days * units;
  const tiered = calculateTieredItemRentalCost(item, days) * units;
  return Math.max(0, normal - tiered);
}

/**
 * Menghitung subtotal sewa menggunakan skema harga berjenjang (tiered pricing) per item x qty.
 * Jika harga_hari_2 dan harga_hari_3_dst tidak diberikan, otomatis menjadi harga_per_hari x qty x durasi_hari.
 */
export function calculateOrderSubtotal(
  items: Array<TieredPriceInput & { qty: number }>,
  durasiHari: number
): number {
  if (durasiHari < 1) {
    throw new Error('Durasi minimal 1 hari.');
  }
  return items.reduce((acc, item) => {
    if (item.qty < 1 || item.harga_per_hari < 0) {
      throw new Error('Jumlah item dan harga harus bernilai positif.');
    }
    return acc + calculateTieredItemRentalCost(item, durasiHari) * Math.round(item.qty);
  }, 0);
}

/**
 * Menghitung deposit (default 20% dari subtotal), dibulatkan ke ribuan terdekat.
 * Contoh: subtotal 122.000 * 20% = 24.400 -> 24.000; 123.000 * 20% = 24.600 -> 25.000.
 */
export function calculateDeposit(subtotal: number, persentaseDeposit = 20): number {
  if (subtotal <= 0 || persentaseDeposit <= 0) return 0;
  const raw = (subtotal * persentaseDeposit) / 100;
  return Math.round(raw / 1000) * 1000;
}

/**
 * Menghitung hari keterlambatan dari tanggal_kembali_jadwal dan tanggal_kembali_aktual.
 */
export function calculateLateDays(tanggalKembaliJadwal: string, tanggalKembaliAktual: string): number {
  const scheduled = new Date(`${tanggalKembaliJadwal}T00:00:00Z`);
  const actual = new Date(`${tanggalKembaliAktual}T00:00:00Z`);
  if (isNaN(scheduled.getTime()) || isNaN(actual.getTime())) {
    return 0;
  }
  const diffDays = Math.round((actual.getTime() - scheduled.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

/**
 * Menghitung denda keterlambatan: persentaseDenda% (default 50%) x harga_sewa_harian x qty x hari_terlambat.
 */
export function calculateLateFee(
  items: Array<{ harga_per_hari: number; qty: number }>,
  lateDays: number,
  persentaseDenda = 50
): number {
  if (lateDays <= 0 || persentaseDenda <= 0) return 0;
  const dailyRateTotal = items.reduce((acc, item) => acc + item.harga_per_hari * item.qty, 0);
  return Math.round((dailyRateTotal * persentaseDenda * lateDays) / 100);
}

/**
 * Mengecek apakah dua rentang tanggal [ambilA, kembaliA] dan [ambilB, kembaliB] beririsan.
 * Menggunakan irisan tanggal sewa: dua jadwal beririsan jika ambilA <= kembaliB dan kembaliA >= ambilB.
 * Catatan: jika ambilB tepat di hari kembaliA, alat masih dalam proses pengembalian/pengecekan hari itu sehingga dianggap beririsan untuk mencegah bentrok jam pengambilan.
 */
export function isDateRangeOverlapping(
  ambilA: string,
  kembaliA: string,
  ambilB: string,
  kembaliB: string
): boolean {
  return ambilA <= kembaliB && kembaliA >= ambilB;
}

/**
 * Mengecek apakah status pesanan mengunci stok.
 * Pesanan yang sudah dibayar (MENUNGGU_KONFIRMASI), DIKONFIRMASI, SEDANG_DISEWA, dan TERLAMBAT langsung mengunci stok agar tidak bentrok.
 * Stok otomatis kembali tersedia saat pesanan DIBATALKAN atau SELESAI dikembalikan.
 */
export function isStockLockingStatus(status: string): boolean {
  return (
    status === 'MENUNGGU_KONFIRMASI' ||
    status === 'DIKONFIRMASI' ||
    status === 'SEDANG_DISEWA' ||
    status === 'TERLAMBAT'
  );
}

/**
 * Menghitung stok tersedia suatu alat pada rentang tanggal tertentu.
 */
export function calculateAvailableStockForDates(
  stokTotal: number,
  kondisi: string,
  aktif: boolean,
  targetAmbil: string,
  targetKembali: string,
  reservations: Array<{
    order_id?: number;
    status: string;
    tanggal_ambil: string;
    tanggal_kembali: string;
    qty: number;
  }>,
  excludeOrderId?: number
): number {
  if (!aktif || kondisi === 'Rusak') return 0;
  const lockedQty = reservations.reduce((sum, res) => {
    if (excludeOrderId !== undefined && res.order_id === excludeOrderId) {
      return sum;
    }
    if (!isStockLockingStatus(res.status)) {
      return sum;
    }
    if (isDateRangeOverlapping(targetAmbil, targetKembali, res.tanggal_ambil, res.tanggal_kembali)) {
      return sum + res.qty;
    }
    return sum;
  }, 0);

  return Math.max(0, stokTotal - lockedQty);
}

/**
 * Validasi transisi status pesanan.
 * Transisi valid:
 * - MENUNGGU_KONFIRMASI -> DIKONFIRMASI atau DITOLAK
 * - DIKONFIRMASI -> SEDANG_DISEWA atau DIBATALKAN
 * - SEDANG_DISEWA (atau TERLAMBAT) -> SELESAI
 */
export function canTransitionOrderStatus(fromStatus: string, toStatus: string): boolean {
  const normalizedFrom = fromStatus === 'TERLAMBAT' ? 'SEDANG_DISEWA' : fromStatus;
  const allowedMap: Record<string, string[]> = {
    MENUNGGU_KONFIRMASI: ['DIKONFIRMASI', 'DITOLAK'],
    DIKONFIRMASI: ['SEDANG_DISEWA', 'DIBATALKAN'],
    SEDANG_DISEWA: ['SELESAI'],
  };
  const allowed = allowedMap[normalizedFrom] || [];
  return allowed.includes(toStatus);
}

/**
 * Menentukan status tampilan efektif pesanan (menghitung status TERLAMBAT secara otomatis
 * jika status di database SEDANG_DISEWA dan tanggal_kembali < today).
 */
export function getEffectiveOrderStatus(
  dbStatus: string,
  tanggalKembali: string,
  todayStr: string = getTodayDateString()
): OrderStatus {
  if (dbStatus === 'SEDANG_DISEWA' && tanggalKembali < todayStr) {
    return 'TERLAMBAT';
  }
  return dbStatus as OrderStatus;
}

/**
 * Menghitung total tagihan invoice, status pembayaran, dan sisa tagihan.
 * Semua perhitungan dalam integer Rupiah.
 */
export function calculateInvoiceSummary(params: {
  subtotal: number;
  biaya_antar?: number;
  diskon?: number;
  deposit?: number;
  denda?: number;
  biaya_kerusakan?: number;
  total_dibayar?: number;
}): {
  total: number;
  total_dibayar: number;
  sisa_tagihan: number;
  status_pembayaran: PaymentStatus;
} {
  const subtotal = Math.round(params.subtotal || 0);
  const biayaAntar = Math.round(params.biaya_antar || 0);
  const diskon = Math.round(params.diskon || 0);
  const deposit = Math.round(params.deposit || 0);
  const denda = Math.round(params.denda || 0);
  const biayaKerusakan = Math.round(params.biaya_kerusakan || 0);
  const totalDibayar = Math.round(params.total_dibayar || 0);

  const total = Math.max(0, subtotal + biayaAntar - diskon + deposit + denda + biayaKerusakan);
  const sisaTagihan = Math.max(0, total - totalDibayar);

  let statusPembayaran: PaymentStatus = 'BELUM_DIBAYAR';
  if (total > 0 && totalDibayar >= total) {
    statusPembayaran = 'LUNAS';
  } else if (total === 0) {
    statusPembayaran = 'LUNAS';
  } else if (totalDibayar > 0 && totalDibayar < total) {
    statusPembayaran = 'DIBAYAR_SEBAGIAN';
  }

  return {
    total,
    total_dibayar: totalDibayar,
    sisa_tagihan: sisaTagihan,
    status_pembayaran: statusPembayaran,
  };
}

/**
 * Menghitung pengembalian/pemotongan deposit saat alat dikembalikan.
 */
export function calculateDepositResolution(
  depositHeld: number,
  totalDendaDanKerusakan: number
): {
  status_deposit: DepositStatus;
  potongan_deposit: number;
  deposit_dikembalikan: number;
  tagihan_tambahan_bersih: number;
} {
  if (depositHeld <= 0) {
    return {
      status_deposit: 'DIKEMBALIKAN_PENUH',
      potongan_deposit: 0,
      deposit_dikembalikan: 0,
      tagihan_tambahan_bersih: totalDendaDanKerusakan,
    };
  }
  if (totalDendaDanKerusakan <= 0) {
    return {
      status_deposit: 'DIKEMBALIKAN_PENUH',
      potongan_deposit: 0,
      deposit_dikembalikan: depositHeld,
      tagihan_tambahan_bersih: 0,
    };
  }
  const potongan = Math.min(depositHeld, totalDendaDanKerusakan);
  const kembali = Math.max(0, depositHeld - potongan);
  const tambahan = Math.max(0, totalDendaDanKerusakan - potongan);
  return {
    status_deposit: 'DIPOTONG',
    potongan_deposit: potongan,
    deposit_dikembalikan: kembali,
    tagihan_tambahan_bersih: tambahan,
  };
}

/**
 * Membuat nomor invoice berurutan per bulan: INV-YYYYMM-0001 (reset urutan tiap bulan baru).
 */
export function formatInvoiceNumber(
  dateStr: string,
  existingNumbersInPeriod: string[],
  prefix = 'INV'
): string {
  const cleanPrefix = (prefix || 'INV').replace(/-+$/, '');
  const yearMonth = dateStr.slice(0, 7).replace('-', ''); // YYYYMM
  const pattern = new RegExp(`^${cleanPrefix}-${yearMonth}-(\\d{4,})$`);

  let maxSeq = 0;
  for (const num of existingNumbersInPeriod) {
    const match = num.match(pattern);
    if (match) {
      const seq = parseInt(match[1], 10);
      if (!isNaN(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  const nextSeq = String(maxSeq + 1).padStart(4, '0');
  return `${cleanPrefix}-${yearMonth}-${nextSeq}`;
}

/**
 * Membuat kode pesanan unik format ATC-XXXXX (5 karakter alfanumerik huruf besar/angka jelas).
 */
export function generateOrderCode(existingCodes: Set<string>, prefix = 'ATC'): string {
  const cleanPrefix = (prefix || 'ATC').replace(/-+$/, '');
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 1000; attempt++) {
    let suffix = '';
    for (let i = 0; i < 5; i++) {
      suffix += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const candidate = `${cleanPrefix}-${suffix}`;
    if (!existingCodes.has(candidate)) {
      return candidate;
    }
  }
  throw new Error('Gagal membuat kode pesanan unik.');
}

/**
 * Mendapatkan tanggal hari ini dalam format YYYY-MM-DD (zona waktu WIB / UTC+7).
 */
export function getTodayDateString(now: Date = new Date()): string {
  const wibMs = now.getTime() + 7 * 60 * 60 * 1000;
  const wibDate = new Date(wibMs);
  return wibDate.toISOString().slice(0, 10);
}

/**
 * Menambah hari ke tanggal YYYY-MM-DD dan mengembalikan YYYY-MM-DD.
 */
export function addDaysToDateString(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
