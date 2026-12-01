export type OrderStatus =
  | 'MENUNGGU_KONFIRMASI'
  | 'DIKONFIRMASI'
  | 'SEDANG_DISEWA'
  | 'SELESAI'
  | 'DITOLAK'
  | 'DIBATALKAN'
  | 'TERLAMBAT';

export type DeliveryMethod = 'AMBIL_DI_TOKO' | 'ANTAR_KE_LOKASI';

export type PaymentStatus = 'BELUM_DIBAYAR' | 'DIBAYAR_SEBAGIAN' | 'LUNAS';

export type DepositStatus = 'DITAHAN' | 'DIKEMBALIKAN_PENUH' | 'DIPOTONG';

export type InvoiceType = 'UTAMA' | 'TAMBAHAN';

export type ItemCategory =
  | 'Tenda'
  | 'Tas'
  | 'Tidur'
  | 'Masak'
  | 'Cahaya'
  | 'Aksesori';

export type UserRole = 'admin' | 'petugas';

export interface CatalogItemDTO {
  id: number;
  nama: string;
  kategori: string;
  harga_per_hari: number;
  harga_hari_2?: number | null;
  harga_hari_3_dst?: number | null;
  stok_total: number;
  stok_tersedia: number;
  kondisi: string;
  deskripsi: string;
  foto_url: string;
  aktif: boolean;
}

export interface CartItem {
  item_id: number;
  nama: string;
  kategori: string;
  harga_per_hari: number;
  harga_hari_2?: number | null;
  harga_hari_3_dst?: number | null;
  qty: number;
  stok_tersedia: number;
}
