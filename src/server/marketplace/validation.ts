import { z } from 'zod';
import { COURIER_OPTIONS } from './rules';

const validCourierCodes = COURIER_OPTIONS.map((c) => c.kode) as [string, ...string[]];

export const mpRegisterSchema = z.object({
  nama: z.string().trim().min(2, 'Nama minimal 2 karakter.').max(100, 'Nama maksimal 100 karakter.'),
  email: z.string().trim().email('Format email tidak valid.').toLowerCase(),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter.').max(100),
  no_hp: z
    .string()
    .trim()
    .min(8, 'Nomor HP minimal 8 digit.')
    .max(20, 'Nomor HP maksimal 20 karakter.')
    .regex(/^[0-9+\-\s]+$/, 'Nomor HP hanya boleh berisi angka.'),
  role: z.enum(['buyer', 'seller']).optional().default('seller'),
});

export const mpLoginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid.').toLowerCase(),
  password: z.string().min(1, 'Kata sandi wajib diisi.'),
});

export const mpProductCreateSchema = z.object({
  nama: z.string().trim().min(3, 'Nama produk minimal 3 karakter.').max(140),
  deskripsi: z.string().trim().min(10, 'Deskripsi minimal 10 karakter.').max(3000),
  category_id: z.coerce.number().int().positive('Kategori wajib dipilih.'),
  harga: z.coerce
    .number()
    .int('Harga harus berupa bilangan bulat (Rupiah).')
    .min(1000, 'Harga minimal Rp 1.000.')
    .max(500000000, 'Harga terlalu besar.'),
  stok: z.coerce.number().int('Stok harus berupa bilangan bulat.').min(0, 'Stok tidak boleh negatif.').max(100000),
  kondisi: z.enum(['BARU', 'BEKAS'], { errorMap: () => ({ message: 'Kondisi harus BARU atau BEKAS.' }) }),
  lokasi: z.string().trim().max(100).optional().default('Forest Adventure'),
  status: z.enum(['AKTIF', 'NONAKTIF', 'HABIS']).optional().default('AKTIF'),
});

export const mpProductUpdateSchema = mpProductCreateSchema.partial();

export const mpProductQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  condition: z.enum(['BARU', 'BEKAS']).optional(),
  location: z.string().trim().max(100).optional(),
  sort: z.enum(['terbaru', 'harga_terendah', 'harga_tertinggi', 'terpopuler']).optional().default('terbaru'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(48).optional().default(12),
  sellerId: z.coerce.number().int().positive().optional(),
  includeInactive: z.enum(['true', 'false']).optional(),
});

export const mpCartAddSchema = z.object({
  product_id: z.coerce.number().int().positive('Produk tidak valid.'),
  qty: z.coerce.number().int().min(1, 'Jumlah minimal 1.').max(999).default(1),
});

export const mpCartPatchSchema = z.object({
  qty: z.coerce.number().int().min(1, 'Jumlah minimal 1.').max(999),
});

export const mpAddressSchema = z.object({
  penerima: z.string().trim().min(2, 'Nama penerima minimal 2 karakter.').max(100),
  no_hp: z.string().trim().min(8, 'Nomor HP minimal 8 digit.').max(20),
  alamat: z.string().trim().min(8, 'Alamat lengkap minimal 8 karakter.').max(400),
  kota: z.string().trim().min(2, 'Kota wajib diisi.').max(80),
  provinsi: z.string().trim().min(2, 'Provinsi wajib diisi.').max(80),
  kode_pos: z.string().trim().min(4, 'Kode pos minimal 4 karakter.').max(10),
  is_default: z.boolean().optional().default(false),
});

export const mpCheckoutSchema = z.object({
  alamat_id: z.coerce.number().int().positive().optional(),
  alamat: mpAddressSchema.optional(),
  kurir: z.enum(validCourierCodes, { errorMap: () => ({ message: 'Pilihan kurir tidak valid.' }) }),
  metode_pembayaran: z
    .enum(['VIRTUAL_ACCOUNT', 'QRIS', 'EWALLET', 'TRANSFER_BANK'])
    .optional()
    .default('VIRTUAL_ACCOUNT'),
  // Opsional untuk alur "Beli Sekarang" langsung 1 produk tanpa menyentuh isi keranjang lain
  direct_item: z
    .object({
      product_id: z.coerce.number().int().positive(),
      qty: z.coerce.number().int().min(1).max(999),
    })
    .optional(),
});

export const mpOrderStatusSchema = z.object({
  status: z.enum(['MENUNGGU_PEMBAYARAN', 'DIBAYAR', 'DIPROSES', 'DIKIRIM', 'SELESAI', 'DIBATALKAN']),
  no_resi: z.string().trim().min(4, 'Nomor resi minimal 4 karakter.').max(80).optional(),
});

export const mpPaymentCreateSchema = z.object({
  order_id: z.coerce.number().int().positive('Order ID tidak valid.'),
  metode_pembayaran: z
    .enum(['VIRTUAL_ACCOUNT', 'QRIS', 'EWALLET', 'TRANSFER_BANK'])
    .optional()
    .default('VIRTUAL_ACCOUNT'),
});

export const mpPaymentWebhookSchema = z.object({
  order_id: z.string().min(1),
  provider_ref: z.string().min(1).optional(),
  transaction_status: z.enum(['settlement', 'capture', 'pending', 'expire', 'cancel', 'deny']),
  gross_amount: z.union([z.string(), z.number()]),
  status_code: z.string().optional().default('200'),
  signature_key: z.string().min(1),
});

export const mpReviewCreateSchema = z.object({
  order_id: z.coerce.number().int().positive('Order ID wajib diisi.'),
  rating: z.coerce.number().int().min(1, 'Rating minimal 1.').max(5, 'Rating maksimal 5.'),
  komentar: z.string().trim().min(3, 'Komentar minimal 3 karakter.').max(1000),
});
