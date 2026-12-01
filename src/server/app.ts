import express from 'express';
import cors from 'cors';
import compression from 'compression';
import crypto from 'crypto';
import path from 'path';
import { z } from 'zod';
import { prisma } from './db';
import { marketplaceRouter } from './marketplace/routes';
import {
  requireAuth,
  requireRole,
  requirePageAccess,
  invalidateUserAccessCache,
  signToken,
  comparePassword,
  hashPassword,
} from './auth';
import {
  getAllowedPagesFromMap,
  parseStoredPagePermissionsMap,
  sanitizePagePermissionsMap,
  serializePagePermissionsMap,
} from '../shared/permissions';
import {
  calculateDurationDays,
  calculateTieredItemRentalCost,
  calculateOrderSubtotal,
  calculateDeposit,
  calculateAvailableStockForDates,
  canTransitionOrderStatus,
  getEffectiveOrderStatus,
  calculateInvoiceSummary,
  calculateLateDays,
  calculateLateFee,
  calculateDepositResolution,
  formatInvoiceNumber,
  generateOrderCode,
  getTodayDateString,
  addDaysToDateString,
  isDateRangeOverlapping,
  isStockLockingStatus,
} from '../shared/businessRules';

export const app = express();
app.use(cors());
app.use(compression({ threshold: 1024 }));
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads'), { maxAge: '7d' }));
app.use('/api', marketplaceRouter);

/**
 * Mutex antrean di memori proses untuk memastikan operasi pemeriksaan + penguncian stok
 * (saat dua admin menekan Konfirmasi secara bersamaan) dieksekusi secara serial tanpa race condition.
 */
let inventoryLockChain: Promise<unknown> = Promise.resolve();
function withInventoryLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = inventoryLockChain.then(() => fn());
  inventoryLockChain = next.catch(() => undefined);
  return next;
}

const READ_CACHE_TTL_MS = 60_000;
const ITEMS_CACHE_TTL_MS = 30_000;
let settingsCache: { data: Record<string, string>; expiresAt: number } | null = null;
let categoriesCache: { data: Array<{ id: number; nama: string; urutan: number; dibuat_pada: Date }>; expiresAt: number } | null = null;
let activeItemsCache: { data: Awaited<ReturnType<typeof prisma.item.findMany>>; expiresAt: number } | null = null;
let defaultCategoriesChecked = false;

function invalidateSettingsCache() {
  settingsCache = null;
}

function invalidateCategoriesCache() {
  categoriesCache = null;
}

function invalidateActiveItemsCache() {
  activeItemsCache = null;
}

async function getActiveItemsCached() {
  const now = Date.now();
  if (activeItemsCache && activeItemsCache.expiresAt > now) {
    return activeItemsCache.data;
  }
  const items = await prisma.item.findMany({
    where: { aktif: true },
    orderBy: { id: 'asc' },
  });
  activeItemsCache = { data: items, expiresAt: now + ITEMS_CACHE_TTL_MS };
  return items;
}

async function getSettingsMap(): Promise<Record<string, string>> {
  const now = Date.now();
  if (settingsCache && settingsCache.expiresAt > now) {
    return settingsCache.data;
  }
  const rows = await prisma.setting.findMany();
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.kunci] = r.nilai;
  }
  settingsCache = { data: map, expiresAt: now + READ_CACHE_TTL_MS };
  return map;
}

const DEFAULT_CATEGORIES = ['Tenda', 'Tas', 'Tidur', 'Masak', 'Cahaya', 'Aksesori'];

async function ensureDefaultCategories() {
  const now = Date.now();
  if (categoriesCache && categoriesCache.expiresAt > now) {
    return categoriesCache.data;
  }

  const existing = await prisma.category.findMany({
    orderBy: [{ urutan: 'asc' }, { id: 'asc' }],
  });

  if (existing.length > 0 && defaultCategoriesChecked) {
    categoriesCache = { data: existing, expiresAt: now + READ_CACHE_TTL_MS };
    return existing;
  }

  const byLower = new Map(existing.map((c) => [c.nama.trim().toLowerCase(), c]));
  let nextOrder = existing.reduce((max, c) => Math.max(max, c.urutan), 0) + 1;
  let mutated = false;

  if (existing.length === 0) {
    for (const defName of DEFAULT_CATEGORIES) {
      const created = await prisma.category.create({
        data: { nama: defName, urutan: nextOrder++ },
      });
      byLower.set(defName.toLowerCase(), created);
      mutated = true;
    }
  }

  const itemCats = await prisma.item.findMany({
    select: { kategori: true },
    distinct: ['kategori'],
  });
  for (const row of itemCats) {
    const clean = (row.kategori || '').trim();
    if (!clean) continue;
    if (!byLower.has(clean.toLowerCase())) {
      const created = await prisma.category.create({
        data: { nama: clean, urutan: nextOrder++ },
      });
      byLower.set(clean.toLowerCase(), created);
      mutated = true;
    }
  }

  defaultCategoriesChecked = true;
  const fresh = mutated
    ? await prisma.category.findMany({ orderBy: [{ urutan: 'asc' }, { id: 'asc' }] })
    : existing;
  categoriesCache = { data: fresh, expiresAt: Date.now() + READ_CACHE_TTL_MS };
  return fresh;
}

async function upsertCategoryByName(nama: string) {
  const clean = nama.trim();
  if (!clean) return;
  const all = await prisma.category.findMany();
  const exists = all.find((c) => c.nama.trim().toLowerCase() === clean.toLowerCase());
  if (!exists) {
    const maxOrder = all.reduce((m, c) => Math.max(m, c.urutan), 0);
    await prisma.category.create({
      data: { nama: clean, urutan: maxOrder + 1 },
    });
    invalidateCategoriesCache();
  }
}

async function getActiveReservations() {
  const activeOrders = await prisma.order.findMany({
    where: {
      status: { in: ['MENUNGGU_KONFIRMASI', 'DIKONFIRMASI', 'SEDANG_DISEWA'] },
    },
    include: {
      order_items: true,
    },
  });

  const reservations: Array<{
    order_id: number;
    kode: string;
    status: string;
    tanggal_ambil: string;
    tanggal_kembali: string;
    item_id: number;
    qty: number;
  }> = [];

  for (const ord of activeOrders) {
    for (const oi of ord.order_items) {
      reservations.push({
        order_id: ord.id,
        kode: ord.kode,
        status: ord.status,
        tanggal_ambil: ord.tanggal_ambil,
        tanggal_kembali: ord.tanggal_kembali,
        item_id: oi.item_id,
        qty: oi.qty,
      });
    }
  }
  return reservations;
}

function enrichOrderWithEffectiveStatus<
  T extends {
    status: string;
    tanggal_kembali: string;
    dibuat_pada: Date;
    invoices?: Array<{
      total: number;
      status_pembayaran: string;
      payments?: Array<{ nominal: number }>;
    }>;
  }
>(order: T, todayStr: string = getTodayDateString()) {
  const effectiveStatus = getEffectiveOrderStatus(order.status, order.tanggal_kembali, todayStr);
  const ageMinutes = Math.floor((Date.now() - new Date(order.dibuat_pada).getTime()) / 60000);
  const isUnrespondedOver2Hours =
    order.status === 'MENUNGGU_KONFIRMASI' && ageMinutes >= 120;
  const isNewOrder = order.status === 'MENUNGGU_KONFIRMASI' && ageMinutes <= 240;

  let paymentStatus = 'BELUM_ADA_INVOICE';
  if (order.invoices && order.invoices.length > 0) {
    const anyUnpaid = order.invoices.some((inv) => inv.status_pembayaran === 'BELUM_DIBAYAR');
    const anyPartial = order.invoices.some((inv) => inv.status_pembayaran === 'DIBAYAR_SEBAGIAN');
    const allPaid = order.invoices.every((inv) => inv.status_pembayaran === 'LUNAS');
    if (allPaid) paymentStatus = 'LUNAS';
    else if (anyPartial) paymentStatus = 'DIBAYAR_SEBAGIAN';
    else if (anyUnpaid) paymentStatus = 'BELUM_DIBAYAR';
  }

  return {
    ...order,
    status_efektif: effectiveStatus,
    belum_direspons_2jam: isUnrespondedOver2Hours,
    pesanan_baru: isNewOrder,
    ringkasan_pembayaran: paymentStatus,
  };
}

// ============================================================================
// PUBLIC ENDPOINTS (Sisi Pelanggan)
// ============================================================================

// 1. Pengaturan publik (Identitas usaha, persentase deposit, syarat sewa)
app.get('/api/public/settings', async (_req, res) => {
  try {
    const map = await getSettingsMap();
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300');
    res.setHeader('Netlify-CDN-Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    res.json({
      nama_usaha: map.nama_usaha || 'Forest Adventure',
      alamat_usaha: map.alamat_usaha || '',
      kontak_wa: map.kontak_wa || '',
      email_usaha: map.email_usaha || '',
      logo_teks: map.logo_teks || 'FOREST ADVENTURE',
      logo_image_url: map.logo_image_url || '',
      tagline_usaha: map.tagline_usaha || '',
      judul_tab_browser: map.judul_tab_browser || '',
      subjudul_footer: map.subjudul_footer || '',
      jam_operasional: map.jam_operasional || '',
      link_google_maps: map.link_google_maps || '',
      instagram_url: map.instagram_url || '',
      kebijakan_privasi: map.kebijakan_privasi || '',
      info_rekening: map.info_rekening || '',
      qris_image_url: map.qris_image_url || '',
      qris_nmid: map.qris_nmid || '',
      syarat_sewa: map.syarat_sewa || '',
      cara_sewa_judul: map.cara_sewa_judul || '',
      cara_sewa_steps: map.cara_sewa_steps || '',
      persentase_deposit: 0,
      persentase_denda: Number(map.persentase_denda || 50),
    });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat pengaturan usaha.' });
  }
});

// 1b. Daftar Kategori Aktif (Publik)
app.get('/api/categories', async (_req, res) => {
  try {
    const rows = await ensureDefaultCategories();
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300');
    res.setHeader('Netlify-CDN-Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    res.json({ categories: rows.map((c) => c.nama) });
  } catch {
    res.status(500).json({ error: 'Gagal memuat daftar kategori.' });
  }
});

// 2. Katalog alat + ketersediaan stok per rentang tanggal
app.get('/api/catalog', async (req, res) => {
  try {
    const today = getTodayDateString();
    const tanggalAmbil = String(req.query.tanggal_ambil || addDaysToDateString(today, 1));
    const tanggalKembali = String(req.query.tanggal_kembali || addDaysToDateString(today, 4));

    let durasiHari = 1;
    try {
      durasiHari = calculateDurationDays(tanggalAmbil, tanggalKembali);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
      return;
    }

    const [items, reservations, categoryRows] = await Promise.all([
      getActiveItemsCached(),
      getActiveReservations(),
      ensureDefaultCategories(),
    ]);

    const result = items.map((item) => {
      const itemRes = reservations.filter((r) => r.item_id === item.id);
      const stokTersedia = calculateAvailableStockForDates(
        item.stok_total,
        item.kondisi,
        item.aktif,
        tanggalAmbil,
        tanggalKembali,
        itemRes
      );
      return {
        id: item.id,
        nama: item.nama,
        kategori: item.kategori,
        harga_per_hari: item.harga_per_hari,
        harga_hari_2: item.harga_hari_2,
        harga_hari_3_dst: item.harga_hari_3_dst,
        stok_total: item.stok_total,
        stok_tersedia: stokTersedia,
        kondisi: item.kondisi,
        deskripsi: item.deskripsi,
        foto_url: item.foto_url,
        aktif: item.aktif,
      };
    });

    res.setHeader('Cache-Control', 'public, max-age=10, s-maxage=15, stale-while-revalidate=60');
    res.setHeader('Netlify-CDN-Cache-Control', 'public, s-maxage=15, stale-while-revalidate=60');
    res.json({
      tanggal_ambil: tanggalAmbil,
      tanggal_kembali: tanggalKembali,
      durasi_hari: durasiHari,
      persentase_deposit: 0,
      categories: categoryRows.map((c) => c.nama),
      items: result,
    });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat katalog alat.' });
  }
});

// 3. Checkout / Buat Pesanan Baru + Otomatis Terbitkan Invoice Utama
const checkoutSchema = z.object({
  nama: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.'),
  whatsapp: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{9,20}$/, 'Nomor WhatsApp harus berisi minimal 9 digit angka.'),
  tanggal_ambil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal ambil tidak valid.'),
  tanggal_kembali: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal kembali tidak valid.'),
  metode_penerimaan: z.enum(['AMBIL_DI_TOKO', 'ANTAR_KE_LOKASI']),
  alamat_pengantaran: z.string().trim().optional().default(''),
  jenis_jaminan: z.string().trim().min(2).optional().default('KTP Asli'),
  opsi_pembayaran: z.enum(['QRIS', 'LUNAS', 'DP']).optional().default('QRIS'),
  bukti_pembayaran: z.string().optional().default(''),
  setuju_sk: z.boolean().optional().default(true),
  catatan: z.string().optional().default(''),
  items: z
    .array(
      z.object({
        item_id: z.number().int().positive(),
        qty: z.number().int().min(1, 'Jumlah minimal 1 unit.'),
        nama: z.string().trim().optional(),
      })
    )
    .min(1, 'Keranjang belanja masih kosong.'),
});

app.post('/api/orders', async (req, res) => {
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    res.status(400).json({ error: firstIssue.message, details: parsed.error.issues });
    return;
  }

  const data = parsed.data;
  if (data.setuju_sk === false) {
    res.status(400).json({ error: 'Anda wajib menyetujui Syarat dan Ketentuan penyewaan.' });
    return;
  }

  const alamatPengantaranTrimmed = (data.alamat_pengantaran || '').trim();
  if (data.metode_penerimaan === 'ANTAR_KE_LOKASI' && alamatPengantaranTrimmed.length < 5) {
    res.status(400).json({
      error:
        'Alamat tujuan pengantaran wajib diisi minimal 5 karakter untuk metode Antar ke Lokasi.',
    });
    return;
  }

  const digitsOnlyWa = data.whatsapp.replace(/\D/g, '');
  if (digitsOnlyWa.length < 9) {
    res.status(400).json({ error: 'Nomor WhatsApp harus terdiri dari minimal 9 digit angka.' });
    return;
  }

  let durasiHari = 1;
  try {
    durasiHari = calculateDurationDays(data.tanggal_ambil, data.tanggal_kembali);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
    return;
  }

  try {
    const createdOrder = await withInventoryLock(async () => {
      const [settings, allReservations, dbItems, existingOrders, allInvoices] = await Promise.all([
        getSettingsMap(),
        getActiveReservations(),
        prisma.item.findMany({
          where: { aktif: true },
        }),
        prisma.order.findMany({ select: { kode: true } }),
        prisma.invoice.findMany({ select: { nomor: true } }),
      ]);

      const itemMap = new Map(dbItems.map((it) => [it.id, it]));
      const itemByNameMap = new Map(
        dbItems.map((it) => [it.nama.trim().toLowerCase(), it])
      );

      // Resolusi item_id dengan fallback berdasarkan nama jika ID lokal keranjang kedaluwarsa
      const mergedItemsMap = new Map<number, number>();
      for (const reqItem of data.items) {
        let dbItem = itemMap.get(reqItem.item_id);
        if (!dbItem && reqItem.nama) {
          dbItem = itemByNameMap.get(reqItem.nama.trim().toLowerCase());
        }
        if (!dbItem || !dbItem.aktif) {
          throw new Error(`Alat dengan ID ${reqItem.item_id} tidak ditemukan atau sedang nonaktif.`);
        }
        mergedItemsMap.set(dbItem.id, (mergedItemsMap.get(dbItem.id) || 0) + reqItem.qty);
      }

      const resolvedItems = Array.from(mergedItemsMap.entries()).map(([item_id, qty]) => ({
        item_id,
        qty,
      }));

      for (const reqItem of resolvedItems) {
        const dbItem = itemMap.get(reqItem.item_id)!;
        const itemRes = allReservations.filter((r) => r.item_id === dbItem.id);
        const available = calculateAvailableStockForDates(
          dbItem.stok_total,
          dbItem.kondisi,
          dbItem.aktif,
          data.tanggal_ambil,
          data.tanggal_kembali,
          itemRes
        );
        if (reqItem.qty > available) {
          throw new Error(
            `Stok ${dbItem.nama} untuk tanggal ${data.tanggal_ambil} s/d ${data.tanggal_kembali} tersisa ${available} unit (diminta ${reqItem.qty} unit).`
          );
        }
      }

      const subtotal = calculateOrderSubtotal(
        resolvedItems.map((i) => {
          const it = itemMap.get(i.item_id)!;
          return {
            harga_per_hari: it.harga_per_hari,
            harga_hari_2: it.harga_hari_2,
            harga_hari_3_dst: it.harga_hari_3_dst,
            qty: i.qty,
          };
        }),
        durasiHari
      );
      const deposit = 0;
      const prefixPesanan = settings.prefix_pesanan || 'ATC';
      const existingCodeSet = new Set(existingOrders.map((o) => o.kode));
      const kode = generateOrderCode(existingCodeSet, prefixPesanan);

      const today = getTodayDateString();
      const prefixInvoice = settings.prefix_invoice || 'INV';
      const nomorInvoice = formatInvoiceNumber(
        today,
        allInvoices.map((inv) => inv.nomor),
        prefixInvoice
      );
      const tokenPublik = `tok-${kode.toLowerCase().replace(/[^a-z0-9]/g, '')}-${crypto
        .randomBytes(6)
        .toString('hex')}`;

      const totalTagihan = subtotal + deposit;
      const opsiBayar =
        data.opsi_pembayaran === 'LUNAS'
          ? 'LUNAS'
          : data.opsi_pembayaran === 'DP'
            ? 'DP'
            : 'QRIS';
      const nominalRencanaBayar =
        opsiBayar === 'DP'
          ? Math.max(1000, Math.round((totalTagihan * 0.5) / 1000) * 1000)
          : totalTagihan;
      const metodeBayarLabel =
        opsiBayar === 'QRIS'
          ? 'QRIS'
          : opsiBayar === 'LUNAS'
            ? 'Lunas 100%'
            : 'DP 50%';
      const alamatPengantaranNilai =
        data.metode_penerimaan === 'ANTAR_KE_LOKASI' ? alamatPengantaranTrimmed : null;
      const buktiTrimmed = (data.bukti_pembayaran || '').trim();
      const hasBukti = buktiTrimmed.length > 0;
      const totalDibayarAwal = hasBukti ? nominalRencanaBayar : 0;

      const invSummary = calculateInvoiceSummary({
        subtotal,
        biaya_antar: 0,
        diskon: 0,
        deposit,
        denda: 0,
        biaya_kerusakan: 0,
        total_dibayar: totalDibayarAwal,
      });

      return prisma.$transaction(async (tx) => {
        let customer = await tx.customer.findFirst({
          where: { whatsapp: digitsOnlyWa },
        });
        if (!customer) {
          customer = await tx.customer.create({
            data: {
              nama: data.nama,
              whatsapp: digitsOnlyWa,
            },
          });
        } else {
          customer = await tx.customer.update({
            where: { id: customer.id },
            data: { nama: data.nama },
          });
        }

        const logCatatanOrder = [
          `Jaminan: ${data.jenis_jaminan || 'KTP Asli'}.`,
          alamatPengantaranNilai ? `Alamat pengantaran: ${alamatPengantaranNilai}.` : '',
          'S&K disetujui pelanggan.',
          data.catatan ? data.catatan : 'Pesanan baru masuk dari katalog online.',
        ]
          .filter(Boolean)
          .join(' ');

        const logEntries: Array<{
          aksi: string;
          dari_status: string | null;
          ke_status: string | null;
          catatan: string;
        }> = [
            {
              aksi: `Pesanan dibuat oleh pelanggan (Pembayaran: ${metodeBayarLabel})`,
              dari_status: null,
              ke_status: 'MENUNGGU_KONFIRMASI',
              catatan: logCatatanOrder,
            },
            {
              aksi: `Invoice utama otomatis diterbitkan (${nomorInvoice})`,
              dari_status: 'MENUNGGU_KONFIRMASI',
              ke_status: 'MENUNGGU_KONFIRMASI',
              catatan: hasBukti
                ? `Bukti transaksi ${metodeBayarLabel} dilampirkan sebesar Rp ${nominalRencanaBayar.toLocaleString(
                  'id-ID'
                )}.`
                : `Tagihan Rp ${totalTagihan.toLocaleString('id-ID')} (${metodeBayarLabel}).`,
            },
          ];

        const newOrder = await tx.order.create({
          data: {
            kode,
            customer_id: customer.id,
            tanggal_ambil: data.tanggal_ambil,
            tanggal_kembali: data.tanggal_kembali,
            durasi_hari: durasiHari,
            subtotal,
            deposit,
            status: 'MENUNGGU_KONFIRMASI',
            metode_penerimaan: data.metode_penerimaan,
            alamat_pengantaran: alamatPengantaranNilai,
            jenis_jaminan: data.jenis_jaminan || 'KTP Asli',
            opsi_pembayaran: opsiBayar,
            bukti_pembayaran: buktiTrimmed,
            setuju_sk: Boolean(data.setuju_sk),
            setuju_sk_pada: data.setuju_sk ? new Date() : null,
            catatan: data.catatan || null,
            order_items: {
              create: resolvedItems.map((i) => ({
                item_id: i.item_id,
                qty: i.qty,
                harga_satuan: itemMap.get(i.item_id)!.harga_per_hari,
              })),
            },
            order_logs: {
              create: logEntries,
            },
            invoices: {
              create: [
                {
                  nomor: nomorInvoice,
                  token_publik: tokenPublik,
                  tanggal_terbit: today,
                  jatuh_tempo: data.tanggal_ambil,
                  subtotal,
                  biaya_antar: 0,
                  diskon: 0,
                  deposit,
                  denda: 0,
                  biaya_kerusakan: 0,
                  total: invSummary.total,
                  status_pembayaran: invSummary.status_pembayaran,
                  status_deposit: 'DIKEMBALIKAN_PENUH',
                  jenis: 'UTAMA',
                  revisi_ke: 0,
                  invoice_items: {
                    create: resolvedItems.map((i) => {
                      const it = itemMap.get(i.item_id)!;
                      return {
                        deskripsi: it.nama,
                        qty: i.qty,
                        harga_satuan: it.harga_per_hari,
                        jumlah_hari: durasiHari,
                        jumlah: calculateTieredItemRentalCost(it, durasiHari) * i.qty,
                      };
                    }),
                  },
                  ...(hasBukti
                    ? {
                      payments: {
                        create: [
                          {
                            tanggal: today,
                            nominal: nominalRencanaBayar,
                            metode: opsiBayar === 'QRIS' ? 'QRIS' : 'TRANSFER',
                            bukti_bayar: buktiTrimmed,
                            catatan:
                              opsiBayar === 'QRIS'
                                ? 'Pembayaran via QRIS disertai bukti transaksi saat pemesanan'
                                : opsiBayar === 'LUNAS'
                                  ? 'Pembayaran Lunas (100%) disertai bukti transaksi saat pemesanan'
                                  : 'Pembayaran DP (50%) disertai bukti transaksi saat pemesanan',
                          },
                        ],
                      },
                    }
                    : {}),
                },
              ],
            },
          },
          include: {
            customer: true,
            order_items: { include: { item: true } },
            invoices: {
              include: {
                invoice_items: true,
                payments: true,
              },
            },
          },
        });

        return newOrder;
      });
    });

    const enrichedOrder = enrichOrderWithEffectiveStatus(createdOrder);
    res.status(201).json({
      order: {
        ...enrichedOrder,
        invoices: createdOrder.invoices.map((inv) => {
          const totalDibayar = inv.payments.reduce((s, p) => s + p.nominal, 0);
          const summary = calculateInvoiceSummary({
            subtotal: inv.subtotal,
            biaya_antar: inv.biaya_antar,
            diskon: inv.diskon,
            deposit: inv.deposit,
            denda: inv.denda,
            biaya_kerusakan: inv.biaya_kerusakan,
            total_dibayar: totalDibayar,
          });
          return {
            ...inv,
            total: summary.total,
            total_dibayar: summary.total_dibayar,
            sisa_tagihan: summary.sisa_tagihan,
            status_pembayaran: summary.status_pembayaran,
          };
        }),
      },
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Gagal memproses pesanan.' });
  }
});

// 4. Cek Pesanan oleh Pelanggan (Kode Pesanan + Nomor WhatsApp)
app.get('/api/orders/check', async (req, res) => {
  try {
    const kode = String(req.query.kode || '').trim().toUpperCase();
    const whatsappRaw = String(req.query.whatsapp || '').trim();
    const digitsWa = whatsappRaw.replace(/\D/g, '');

    if (!kode || digitsWa.length < 6) {
      res.status(400).json({
        error: 'Masukkan kode pesanan (contoh: ATC-10001) dan nomor WhatsApp yang terdaftar.',
      });
      return;
    }

    const order = await prisma.order.findUnique({
      where: { kode },
      include: {
        customer: true,
        order_items: { include: { item: true } },
        order_logs: { orderBy: { waktu: 'asc' } },
        invoices: {
          include: {
            payments: true,
          },
          orderBy: { id: 'asc' },
        },
      },
    });

    if (!order) {
      res.status(404).json({
        error: `Pesanan dengan kode ${kode} tidak ditemukan. Periksa kembali penulisan kode pesanan Anda.`,
      });
      return;
    }

    const custWaDigits = order.customer.whatsapp.replace(/\D/g, '');
    // Cocokkan 8 digit terakhir agar toleran terhadap awalan 08 vs 628
    const suffixInput = digitsWa.slice(-8);
    const suffixStored = custWaDigits.slice(-8);

    if (suffixInput !== suffixStored) {
      res.status(403).json({
        error: 'Nomor WhatsApp tidak sesuai dengan data pada kode pesanan tersebut.',
      });
      return;
    }

    const enriched = enrichOrderWithEffectiveStatus(order);
    res.json({
      order: {
        ...enriched,
        invoices: order.invoices.map((inv) => {
          const totalDibayar = inv.payments.reduce((s, p) => s + p.nominal, 0);
          const summary = calculateInvoiceSummary({
            subtotal: inv.subtotal,
            biaya_antar: inv.biaya_antar,
            diskon: inv.diskon,
            deposit: inv.deposit,
            denda: inv.denda,
            biaya_kerusakan: inv.biaya_kerusakan,
            total_dibayar: totalDibayar,
          });
          return {
            id: inv.id,
            nomor: inv.nomor,
            jenis: inv.jenis,
            tanggal_terbit: inv.tanggal_terbit,
            jatuh_tempo: inv.jatuh_tempo,
            total: summary.total,
            total_dibayar: summary.total_dibayar,
            sisa_tagihan: summary.sisa_tagihan,
            status_pembayaran: summary.status_pembayaran,
            token_publik: inv.token_publik,
            payments: inv.payments,
          };
        }),
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memeriksa status pesanan.' });
  }
});

// 5. Halaman Publik Invoice (/api/public/invoices/:nomor?token=...)
app.get('/api/public/invoices/:nomor', async (req, res) => {
  try {
    const nomor = String(req.params.nomor || '').trim();
    const token = String(req.query.token || '').trim();

    const invoice = await prisma.invoice.findUnique({
      where: { nomor },
      include: {
        order: {
          include: {
            customer: true,
            order_items: { include: { item: true } },
            returns: { include: { item: true } },
          },
        },
        invoice_items: true,
        payments: { orderBy: { id: 'asc' } },
      },
    });

    if (!invoice) {
      res.status(404).json({ error: 'Invoice tidak ditemukan.' });
      return;
    }

    if (!token || invoice.token_publik !== token) {
      res.status(403).json({
        error: 'Token akses invoice tidak valid atau tidak disertakan pada tautan.',
      });
      return;
    }

    const settings = await getSettingsMap();
    const totalDibayar = invoice.payments.reduce((acc, p) => acc + p.nominal, 0);
    const summary = calculateInvoiceSummary({
      subtotal: invoice.subtotal,
      biaya_antar: invoice.biaya_antar,
      diskon: invoice.diskon,
      deposit: invoice.deposit,
      denda: invoice.denda,
      biaya_kerusakan: invoice.biaya_kerusakan,
      total_dibayar: totalDibayar,
    });

    res.json({
      invoice: {
        ...invoice,
        total: summary.total,
        total_dibayar: summary.total_dibayar,
        sisa_tagihan: summary.sisa_tagihan,
        status_pembayaran: summary.status_pembayaran,
      },
      settings: {
        nama_usaha: settings.nama_usaha || 'Forest Adventure',
        alamat_usaha: settings.alamat_usaha || '',
        kontak_wa: settings.kontak_wa || '',
        email_usaha: settings.email_usaha || '',
        logo_teks: settings.logo_teks || 'FOREST ADVENTURE',
        logo_image_url: settings.logo_image_url || '',
        info_rekening: settings.info_rekening || '',
        syarat_sewa: settings.syarat_sewa || '',
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat dokumen invoice.' });
  }
});

// 5b. Unggah Bukti Transaksi / Pembayaran DP atau Lunas oleh Pelanggan
app.post('/api/public/invoices/:nomor/payment-proof', async (req, res) => {
  try {
    const nomor = String(req.params.nomor || '').trim();
    const token = String(req.body?.token || req.query.token || '').trim();
    const opsiPembayaran =
      req.body?.opsi_pembayaran === 'LUNAS'
        ? 'LUNAS'
        : req.body?.opsi_pembayaran === 'QRIS'
          ? 'QRIS'
          : 'DP';
    const buktiBayar = String(req.body?.bukti_bayar || '').trim();
    const catatanInput = String(req.body?.catatan || '').trim();

    if (!buktiBayar) {
      res.status(400).json({ error: 'Silakan pilih atau unggah foto bukti transaksi terlebih dahulu.' });
      return;
    }

    const invoice = await prisma.invoice.findUnique({
      where: { nomor },
      include: {
        order: true,
        payments: true,
      },
    });

    if (!invoice) {
      res.status(404).json({ error: 'Invoice tidak ditemukan.' });
      return;
    }

    if (!token || invoice.token_publik !== token) {
      res.status(403).json({ error: 'Token keamanan invoice tidak valid.' });
      return;
    }

    const existingPaid = invoice.payments.reduce((s, p) => s + p.nominal, 0);
    const currentSummary = calculateInvoiceSummary({
      subtotal: invoice.subtotal,
      biaya_antar: invoice.biaya_antar,
      diskon: invoice.diskon,
      deposit: invoice.deposit,
      denda: invoice.denda,
      biaya_kerusakan: invoice.biaya_kerusakan,
      total_dibayar: existingPaid,
    });

    const sisaSaatIni = currentSummary.sisa_tagihan;
    if (sisaSaatIni <= 0) {
      res.status(400).json({ error: 'Tagihan pada invoice ini sudah tercatat Lunas.' });
      return;
    }

    const dpNominal = Math.max(1000, Math.round((currentSummary.total * 0.5) / 1000) * 1000);
    const nominalBayar =
      opsiPembayaran === 'LUNAS' || opsiPembayaran === 'QRIS'
        ? sisaSaatIni
        : existingPaid === 0
          ? Math.min(sisaSaatIni, dpNominal)
          : sisaSaatIni;

    const newTotalPaid = existingPaid + nominalBayar;
    const newSummary = calculateInvoiceSummary({
      subtotal: invoice.subtotal,
      biaya_antar: invoice.biaya_antar,
      diskon: invoice.diskon,
      deposit: invoice.deposit,
      denda: invoice.denda,
      biaya_kerusakan: invoice.biaya_kerusakan,
      total_dibayar: newTotalPaid,
    });

    const today = getTodayDateString();
    const labelSkema =
      opsiPembayaran === 'QRIS'
        ? 'Pembayaran via QRIS'
        : opsiPembayaran === 'LUNAS' || nominalBayar >= sisaSaatIni
          ? 'Pelunasan / Bayar Lunas (100%)'
          : 'Pembayaran DP (50%)';

    const updated = await prisma.$transaction(async (tx) => {
      await tx.payment.create({
        data: {
          invoice_id: invoice.id,
          tanggal: today,
          nominal: nominalBayar,
          metode: opsiPembayaran === 'QRIS' ? 'QRIS' : 'TRANSFER',
          bukti_bayar: buktiBayar,
          catatan: catatanInput ? `${labelSkema} - ${catatanInput}` : `${labelSkema} oleh pelanggan`,
        },
      });

      await tx.order.update({
        where: { id: invoice.order_id },
        data: {
          opsi_pembayaran: opsiPembayaran,
          bukti_pembayaran: buktiBayar,
        },
      });

      const inv = await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          total: newSummary.total,
          status_pembayaran: newSummary.status_pembayaran,
        },
        include: {
          invoice_items: true,
          payments: { orderBy: { id: 'asc' } },
        },
      });

      await tx.orderLog.create({
        data: {
          order_id: invoice.order_id,
          aksi: `Pelanggan mengunggah bukti transaksi (${labelSkema})`,
          catatan: `Nominal Rp ${nominalBayar.toLocaleString('id-ID')} pada invoice ${invoice.nomor}.`,
        },
      });

      return inv;
    });

    res.status(201).json({
      invoice: {
        ...updated,
        total: newSummary.total,
        total_dibayar: newSummary.total_dibayar,
        sisa_tagihan: newSummary.sisa_tagihan,
        status_pembayaran: newSummary.status_pembayaran,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Gagal menyimpan bukti transaksi.' });
  }
});

// ============================================================================
// ADMIN AUTHENTICATION & PANEL ENDPOINTS
// ============================================================================

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { email: String(email).trim().toLowerCase() },
    });

    if (!user || !user.aktif) {
      res.status(401).json({ error: 'Email tidak ditemukan atau akun sedang dinonaktifkan.' });
      return;
    }

    const valid = await comparePassword(String(password), user.password_hash);
    if (!valid) {
      res.status(401).json({ error: 'Kata sandi yang Anda masukkan salah.' });
      return;
    }

    const permMap = parseStoredPagePermissionsMap(user.akses_halaman, user.role);
    const effectivePages = getAllowedPagesFromMap(permMap);
    const payload = {
      id: user.id,
      nama: user.nama,
      email: user.email,
      role: user.role as 'admin' | 'petugas',
      akses_halaman: effectivePages,
      akses_crud: permMap,
    };
    const rememberMe = Boolean(req.body?.remember_me);
    const token = signToken(payload, rememberMe ? '30d' : '24h');

    res.json({ token, user: payload });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memproses login.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, nama: true, email: true, role: true, aktif: true, akses_halaman: true },
    });
    if (!dbUser || !dbUser.aktif) {
      res.status(401).json({ error: 'Akun tidak aktif atau tidak ditemukan.' });
      return;
    }
    const permMap = parseStoredPagePermissionsMap(dbUser.akses_halaman, dbUser.role);
    res.json({
      user: {
        id: dbUser.id,
        nama: dbUser.nama,
        email: dbUser.email,
        role: dbUser.role as 'admin' | 'petugas',
        akses_halaman: getAllowedPagesFromMap(permMap),
        akses_crud: permMap,
      },
    });
  } catch {
    res.status(500).json({ error: 'Gagal memuat profil pengguna.' });
  }
});

// E0. Endpoint Badge Ringan untuk Polling Sidebar Admin (hanya 1 COUNT query)
app.get('/api/admin/badge', requireAuth, async (_req, res) => {
  try {
    const menungguKonfirmasi = await prisma.order.count({
      where: { status: 'MENUNGGU_KONFIRMASI' },
    });
    res.json({ menunggu_konfirmasi: menungguKonfirmasi });
  } catch {
    res.status(500).json({ error: 'Gagal memuat jumlah pesanan baru.' });
  }
});

// E1. Dashboard Ringkasan
app.get('/api/admin/dashboard', requireAuth, async (_req, res) => {
  try {
    const today = getTodayDateString();
    const currentYearMonth = today.slice(0, 7);

    const [orders, invoices, orderItems, settings] = await Promise.all([
      prisma.order.findMany({
        include: {
          customer: true,
          order_items: { include: { item: true } },
          invoices: { include: { payments: true } },
        },
        orderBy: { dibuat_pada: 'desc' },
      }),
      prisma.invoice.findMany({
        include: { payments: true, order: { include: { customer: true } } },
      }),
      prisma.orderItem.findMany({
        include: {
          item: true,
          order: true,
        },
      }),
      getSettingsMap(),
    ]);

    const enrichedOrders = orders.map((o) => enrichOrderWithEffectiveStatus(o, today));

    const menungguKonfirmasi = enrichedOrders.filter((o) => o.status === 'MENUNGGU_KONFIRMASI');
    const menungguLebih2Jam = menungguKonfirmasi.filter((o) => o.belum_direspons_2jam);

    const pengambilanHariIni = enrichedOrders.filter(
      (o) => o.tanggal_ambil === today && (o.status === 'DIKONFIRMASI' || o.status === 'SEDANG_DISEWA')
    );

    const pengembalianHariIni = enrichedOrders.filter(
      (o) =>
        (o.tanggal_kembali === today && o.status === 'SEDANG_DISEWA') ||
        o.status_efektif === 'TERLAMBAT'
    );

    const sedangDisewaOrders = enrichedOrders.filter((o) => o.status === 'SEDANG_DISEWA');
    const unitSedangDisewa = sedangDisewaOrders.reduce(
      (sum, o) => sum + o.order_items.reduce((s, i) => s + i.qty, 0),
      0
    );

    // Pendapatan bulan ini dari pembayaran yang tercatat di bulan berjalan
    let pendapatanBulanIni = 0;
    let invoiceBelumLunasCount = 0;
    let totalPiutangBelumLunas = 0;

    for (const inv of invoices) {
      const dibayar = inv.payments.reduce((s, p) => s + p.nominal, 0);
      for (const p of inv.payments) {
        if (p.tanggal.startsWith(currentYearMonth)) {
          pendapatanBulanIni += p.nominal;
        }
      }
      const summary = calculateInvoiceSummary({
        subtotal: inv.subtotal,
        biaya_antar: inv.biaya_antar,
        diskon: inv.diskon,
        deposit: inv.deposit,
        denda: inv.denda,
        biaya_kerusakan: inv.biaya_kerusakan,
        total_dibayar: dibayar,
      });
      if (summary.status_pembayaran !== 'LUNAS') {
        invoiceBelumLunasCount += 1;
        totalPiutangBelumLunas += summary.sisa_tagihan;
      }
    }

    // Daftar "Perlu tindakan"
    const perluTindakan = enrichedOrders
      .filter(
        (o) =>
          o.status === 'MENUNGGU_KONFIRMASI' ||
          o.status_efektif === 'TERLAMBAT' ||
          (o.status === 'DIKONFIRMASI' && o.tanggal_ambil <= today) ||
          (o.status === 'SEDANG_DISEWA' && o.tanggal_kembali === today)
      )
      .slice(0, 8);

    // 5 Alat paling sering disewa (berdasarkan total qty di pesanan valid)
    const freqMap = new Map<
      number,
      { id: number; nama: string; kategori: string; total_qty: number; total_pesanan: number }
    >();
    for (const oi of orderItems) {
      if (oi.order.status === 'DITOLAK' || oi.order.status === 'DIBATALKAN') continue;
      const existing = freqMap.get(oi.item_id) || {
        id: oi.item_id,
        nama: oi.item.nama,
        kategori: oi.item.kategori,
        total_qty: 0,
        total_pesanan: 0,
      };
      existing.total_qty += oi.qty;
      existing.total_pesanan += 1;
      freqMap.set(oi.item_id, existing);
    }
    const alatTerpopuler = Array.from(freqMap.values())
      .sort((a, b) => b.total_qty - a.total_qty)
      .slice(0, 5);

    res.json({
      today,
      stats: {
        menunggu_konfirmasi: menungguKonfirmasi.length,
        menunggu_lebih_2jam: menungguLebih2Jam.length,
        pengambilan_hari_ini: pengambilanHariIni.length,
        pengembalian_hari_ini: pengembalianHariIni.length,
        unit_sedang_disewa: unitSedangDisewa,
        pesanan_sedang_disewa: sedangDisewaOrders.length,
        pendapatan_bulan_ini: pendapatanBulanIni,
        invoice_belum_lunas: invoiceBelumLunasCount,
        total_piutang_belum_lunas: totalPiutangBelumLunas,
      },
      perlu_tindakan: perluTindakan,
      pengambilan_hari_ini_list: pengambilanHariIni,
      pengembalian_hari_ini_list: pengembalianHariIni,
      alat_terpopuler: alatTerpopuler,
      settings,
    });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat ringkasan dashboard.' });
  }
});

// E2. Inbox Pesanan (Daftar Pesanan)
app.get('/api/admin/orders', requireAuth, async (req, res) => {
  try {
    const today = getTodayDateString();
    const orders = await prisma.order.findMany({
      include: {
        customer: true,
        order_items: { include: { item: true } },
        invoices: { include: { payments: true } },
      },
      orderBy: { dibuat_pada: 'desc' },
    });

    const enriched = orders.map((o) => enrichOrderWithEffectiveStatus(o, today));

    // Jika role petugas dan filter khusus hari ini diminta, tetap kirim semua pesanan operasional
    const counts = {
      SEMUA: enriched.length,
      MENUNGGU_KONFIRMASI: enriched.filter((o) => o.status === 'MENUNGGU_KONFIRMASI').length,
      DIKONFIRMASI: enriched.filter((o) => o.status === 'DIKONFIRMASI').length,
      SEDANG_DISEWA: enriched.filter((o) => o.status_efektif === 'SEDANG_DISEWA').length,
      TERLAMBAT: enriched.filter((o) => o.status_efektif === 'TERLAMBAT').length,
      SELESAI: enriched.filter((o) => o.status === 'SELESAI').length,
      DITOLAK_DIBATALKAN: enriched.filter(
        (o) => o.status === 'DITOLAK' || o.status === 'DIBATALKAN'
      ).length,
    };

    res.json({
      today,
      counts,
      orders: enriched,
    });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat daftar pesanan.' });
  }
});

// E3. Detail Pesanan + Cek Ketersediaan per Item + Riwayat Pelanggan
app.get('/api/admin/orders/:id', requireAuth, async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    const today = getTodayDateString();

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        customer: {
          include: {
            orders: {
              where: { id: { not: orderId } },
              orderBy: { dibuat_pada: 'desc' },
              take: 5,
            },
          },
        },
        responder: { select: { id: true, nama: true, role: true } },
        order_items: { include: { item: true } },
        order_logs: {
          include: { user: { select: { id: true, nama: true, role: true } } },
          orderBy: { waktu: 'desc' },
        },
        invoices: {
          include: {
            invoice_items: true,
            payments: {
              include: { recorder: { select: { id: true, nama: true } } },
              orderBy: { id: 'asc' },
            },
          },
          orderBy: { id: 'asc' },
        },
        returns: {
          include: { item: true },
        },
      },
    });

    if (!order) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }

    const [reservations, settings, allActiveItems] = await Promise.all([
      getActiveReservations(),
      getSettingsMap(),
      prisma.item.findMany({
        where: { aktif: true },
        orderBy: { id: 'asc' },
      }),
    ]);

    const catalogItemsForOrderDates = allActiveItems.map((it) => {
      const itemRes = reservations.filter((r) => r.item_id === it.id);
      const stokTersedia = calculateAvailableStockForDates(
        it.stok_total,
        it.kondisi,
        it.aktif,
        order.tanggal_ambil,
        order.tanggal_kembali,
        itemRes,
        order.id
      );
      return {
        id: it.id,
        nama: it.nama,
        kategori: it.kategori,
        harga_per_hari: it.harga_per_hari,
        harga_hari_2: it.harga_hari_2,
        harga_hari_3_dst: it.harga_hari_3_dst,
        stok_total: it.stok_total,
        stok_tersedia: stokTersedia,
      };
    });

    // Panel cek ketersediaan untuk tiap item pada tanggal pesanan
    const availabilityCheck = order.order_items.map((oi) => {
      const itemRes = reservations.filter((r) => r.item_id === oi.item_id);
      const stokTersediaSelainPesananIni = calculateAvailableStockForDates(
        oi.item.stok_total,
        oi.item.kondisi,
        oi.item.aktif,
        order.tanggal_ambil,
        order.tanggal_kembali,
        itemRes,
        order.id
      );
      const bentrok = oi.qty > stokTersediaSelainPesananIni;
      const conflictingOrders = itemRes
        .filter(
          (r) =>
            r.order_id !== order.id &&
            isDateRangeOverlapping(
              order.tanggal_ambil,
              order.tanggal_kembali,
              r.tanggal_ambil,
              r.tanggal_kembali
            )
        )
        .map((r) => ({ kode: r.kode, qty: r.qty, status: r.status }));

      return {
        item_id: oi.item_id,
        nama: oi.item.nama,
        qty_dipesan: oi.qty,
        stok_total: oi.item.stok_total,
        stok_tersedia: stokTersediaSelainPesananIni,
        bentrok,
        pesanan_beririsan: conflictingOrders,
      };
    });

    const enriched = enrichOrderWithEffectiveStatus(order, today);

    res.json({
      order: enriched,
      availability: availabilityCheck,
      has_conflict: availabilityCheck.some((a) => a.bentrok),
      catalog_items: catalogItemsForOrderDates,
      settings,
    });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat detail pesanan.' });
  }
});

// E3.1 Konfirmasi Pesanan (Hanya Admin, dilindungi Mutex + DB Transaction Anti-Double-Booking)
app.post(
  '/api/admin/orders/:id/confirm',
  requireAuth,
  requireRole(['admin']),
  async (req, res) => {
    const orderId = Number(req.params.id);
    const catatanAdmin = String(req.body?.catatan || '').trim();

    try {
      const updatedOrder = await withInventoryLock(async () => {
        const order = await prisma.order.findUnique({
          where: { id: orderId },
          include: { order_items: { include: { item: true } } },
        });

        if (!order) {
          throw { status: 404, message: 'Pesanan tidak ditemukan.' };
        }

        if (!canTransitionOrderStatus(order.status, 'DIKONFIRMASI')) {
          throw {
            status: 400,
            message: `Transisi status tidak valid dari ${order.status} ke DIKONFIRMASI.`,
          };
        }

        const reservations = await getActiveReservations();

        for (const oi of order.order_items) {
          const itemRes = reservations.filter((r) => r.item_id === oi.item_id);
          const available = calculateAvailableStockForDates(
            oi.item.stok_total,
            oi.item.kondisi,
            oi.item.aktif,
            order.tanggal_ambil,
            order.tanggal_kembali,
            itemRes,
            order.id
          );

          if (oi.qty > available) {
            throw {
              status: 409,
              message: `Bentrok stok terdeteksi: ${oi.item.nama} hanya tersisa ${available} unit pada tanggal ${order.tanggal_ambil} s/d ${order.tanggal_kembali} (pesanan membutuhkan ${oi.qty} unit).`,
            };
          }
        }

        return prisma.$transaction(async (tx) => {
          const updated = await tx.order.update({
            where: { id: orderId },
            data: {
              status: 'DIKONFIRMASI',
              catatan: catatanAdmin ? catatanAdmin : order.catatan,
              direspons_oleh: req.user!.id,
              direspons_pada: new Date(),
            },
            include: {
              customer: true,
              order_items: { include: { item: true } },
            },
          });

          await tx.orderLog.create({
            data: {
              order_id: orderId,
              user_id: req.user!.id,
              aksi: 'Pesanan dikonfirmasi dan stok dikunci',
              dari_status: order.status,
              ke_status: 'DIKONFIRMASI',
              catatan: catatanAdmin || 'Stok diverifikasi aman pada tanggal sewa.',
            },
          });

          return updated;
        });
      });

      res.json({ order: enrichOrderWithEffectiveStatus(updatedOrder) });
    } catch (err: any) {
      const code = err?.status || 400;
      res.status(code).json({ error: err?.message || 'Gagal mengonfirmasi pesanan.' });
    }
  }
);

// E3.2 Tolak Pesanan (Hanya Admin, alasan wajib diisi)
app.post(
  '/api/admin/orders/:id/reject',
  requireAuth,
  requireRole(['admin']),
  async (req, res) => {
    try {
      const orderId = Number(req.params.id);
      const alasan = String(req.body?.alasan_penolakan || '').trim();
      if (!alasan) {
        res.status(400).json({ error: 'Alasan penolakan wajib diisi.' });
        return;
      }

      const order = await prisma.order.findUnique({ where: { id: orderId } });
      if (!order) {
        res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        return;
      }

      if (!canTransitionOrderStatus(order.status, 'DITOLAK')) {
        res.status(400).json({
          error: `Transisi status tidak valid dari ${order.status} ke DITOLAK.`,
        });
        return;
      }

      const updated = await prisma.$transaction(async (tx) => {
        const ord = await tx.order.update({
          where: { id: orderId },
          data: {
            status: 'DITOLAK',
            alasan_penolakan: alasan,
            direspons_oleh: req.user!.id,
            direspons_pada: new Date(),
          },
        });

        await tx.orderLog.create({
          data: {
            order_id: orderId,
            user_id: req.user!.id,
            aksi: 'Pesanan ditolak',
            dari_status: order.status,
            ke_status: 'DITOLAK',
            catatan: `Alasan: ${alasan}`,
          },
        });

        return ord;
      });

      res.json({ order: updated });
    } catch (err) {
      res.status(500).json({ error: 'Gagal menolak pesanan.' });
    }
  }
);

// E3.3 Ubah Pesanan sebelum dikonfirmasi (Hanya Admin)
app.put(
  '/api/admin/orders/:id',
  requireAuth,
  requireRole(['admin']),
  async (req, res) => {
    try {
      const orderId = Number(req.params.id);
      const order = await prisma.order.findUnique({
        where: { id: orderId },
        include: {
          order_items: true,
          invoices: { include: { payments: true } },
        },
      });

      if (!order) {
        res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        return;
      }

      if (order.status !== 'MENUNGGU_KONFIRMASI') {
        res.status(400).json({
          error: 'Pesanan hanya dapat diubah rinciannya sebelum dikonfirmasi.',
        });
        return;
      }

      const tanggalAmbil = String(req.body.tanggal_ambil || order.tanggal_ambil);
      const tanggalKembali = String(req.body.tanggal_kembali || order.tanggal_kembali);
      const durasiHari = calculateDurationDays(tanggalAmbil, tanggalKembali);
      const jenisJaminan =
        String(req.body.jenis_jaminan || order.jenis_jaminan || 'KTP Asli').trim() || 'KTP Asli';
      const rawItemsInput: Array<{ item_id: number; qty: number }> = Array.isArray(req.body.items)
        ? req.body.items
        : order.order_items.map((oi) => ({ item_id: oi.item_id, qty: oi.qty }));

      // Gabungkan item_id duplikat jika ada beberapa baris dengan barang yang sama
      const mergedMap = new Map<number, number>();
      for (const row of rawItemsInput) {
        const itemId = Number(row.item_id);
        const qty = Number(row.qty);
        if (!Number.isInteger(itemId) || itemId <= 0 || !Number.isInteger(qty) || qty < 1) {
          res.status(400).json({ error: 'Data item atau jumlah unit tidak valid.' });
          return;
        }
        mergedMap.set(itemId, (mergedMap.get(itemId) || 0) + qty);
      }

      const itemsInput = Array.from(mergedMap.entries()).map(([item_id, qty]) => ({
        item_id,
        qty,
      }));

      if (itemsInput.length === 0) {
        res.status(400).json({ error: 'Pesanan harus memiliki minimal 1 item.' });
        return;
      }

      const [dbItems, settings] = await Promise.all([
        prisma.item.findMany({
          where: { id: { in: itemsInput.map((i) => i.item_id) } },
        }),
        getSettingsMap(),
      ]);

      const itemMap = new Map(dbItems.map((it) => [it.id, it]));
      for (const it of itemsInput) {
        if (!itemMap.has(it.item_id) || it.qty < 1) {
          res.status(400).json({ error: 'Data item atau jumlah tidak valid.' });
          return;
        }
      }

      const subtotal = calculateOrderSubtotal(
        itemsInput.map((i) => {
          const it = itemMap.get(i.item_id)!;
          return {
            harga_per_hari: it.harga_per_hari,
            harga_hari_2: it.harga_hari_2,
            harga_hari_3_dst: it.harga_hari_3_dst,
            qty: i.qty,
          };
        }),
        durasiHari
      );
      const deposit = 0;
      const mainInvoice = order.invoices.find((inv) => inv.jenis === 'UTAMA');

      const updated = await prisma.$transaction(async (tx) => {
        await tx.orderItem.deleteMany({ where: { order_id: orderId } });
        const ord = await tx.order.update({
          where: { id: orderId },
          data: {
            tanggal_ambil: tanggalAmbil,
            tanggal_kembali: tanggalKembali,
            durasi_hari: durasiHari,
            subtotal,
            deposit,
            jenis_jaminan: jenisJaminan,
            catatan: req.body.catatan !== undefined ? String(req.body.catatan) : order.catatan,
            order_items: {
              create: itemsInput.map((i) => ({
                item_id: i.item_id,
                qty: i.qty,
                harga_satuan: itemMap.get(i.item_id)!.harga_per_hari,
              })),
            },
          },
          include: { order_items: { include: { item: true } } },
        });

        if (mainInvoice) {
          const existingPaid = mainInvoice.payments.reduce((s, p) => s + p.nominal, 0);
          const invSummary = calculateInvoiceSummary({
            subtotal,
            biaya_antar: mainInvoice.biaya_antar,
            diskon: mainInvoice.diskon,
            deposit,
            denda: mainInvoice.denda,
            biaya_kerusakan: mainInvoice.biaya_kerusakan,
            total_dibayar: existingPaid,
          });
          await tx.invoiceItem.deleteMany({ where: { invoice_id: mainInvoice.id } });
          await tx.invoice.update({
            where: { id: mainInvoice.id },
            data: {
              jatuh_tempo: tanggalAmbil,
              subtotal,
              deposit,
              total: invSummary.total,
              status_pembayaran: invSummary.status_pembayaran,
              invoice_items: {
                create: itemsInput.map((i) => {
                  const dbIt = itemMap.get(i.item_id)!;
                  return {
                    deskripsi: dbIt.nama,
                    qty: i.qty,
                    harga_satuan: dbIt.harga_per_hari,
                    jumlah_hari: durasiHari,
                    jumlah: calculateTieredItemRentalCost(dbIt, durasiHari) * i.qty,
                  };
                }),
              },
            },
          });
        }

        await tx.orderLog.create({
          data: {
            order_id: orderId,
            user_id: req.user!.id,
            aksi: 'Rincian barang, jumlah, atau jadwal pesanan diperbarui oleh admin',
            dari_status: order.status,
            ke_status: order.status,
            catatan: `Tanggal ${tanggalAmbil} s/d ${tanggalKembali} (${durasiHari} hari), ${itemsInput.length} jenis barang, Jaminan: ${jenisJaminan}, Subtotal Rp ${subtotal.toLocaleString('id-ID')}${
              mainInvoice ? ` (Invoice ${mainInvoice.nomor} disinkronkan)` : ''
            }.`,
          },
        });

        return ord;
      });

      res.json({ order: updated });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Gagal memperbarui pesanan.' });
    }
  }
);

// E3.4 Tandai Diambil -> SEDANG_DISEWA (Admin & Petugas)
app.post(
  '/api/admin/orders/:id/pickup',
  requireAuth,
  requireRole(['admin', 'petugas']),
  async (req, res) => {
    try {
      const orderId = Number(req.params.id);
      const catatan = String(req.body?.catatan || 'Alat telah diambil pelanggan di toko.').trim();

      const order = await prisma.order.findUnique({ where: { id: orderId } });
      if (!order) {
        res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        return;
      }

      if (!canTransitionOrderStatus(order.status, 'SEDANG_DISEWA')) {
        res.status(400).json({
          error: `Transisi status tidak valid dari ${order.status} ke SEDANG_DISEWA.`,
        });
        return;
      }

      const updated = await prisma.$transaction(async (tx) => {
        const ord = await tx.order.update({
          where: { id: orderId },
          data: { status: 'SEDANG_DISEWA' },
        });

        await tx.orderLog.create({
          data: {
            order_id: orderId,
            user_id: req.user!.id,
            aksi: 'Alat diambil pelanggan (Sedang disewa)',
            dari_status: order.status,
            ke_status: 'SEDANG_DISEWA',
            catatan,
          },
        });

        return ord;
      });

      res.json({ order: updated });
    } catch (err) {
      res.status(500).json({ error: 'Gagal mengubah status pengambilan.' });
    }
  }
);

// E3.5 Batalkan Pesanan -> DIBATALKAN (Hanya Admin)
app.post(
  '/api/admin/orders/:id/cancel',
  requireAuth,
  requireRole(['admin']),
  async (req, res) => {
    try {
      const orderId = Number(req.params.id);
      const alasan = String(req.body?.alasan || 'Dibatalkan atas permintaan pelanggan/admin.').trim();

      const order = await prisma.order.findUnique({ where: { id: orderId } });
      if (!order) {
        res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        return;
      }

      if (!canTransitionOrderStatus(order.status, 'DIBATALKAN')) {
        res.status(400).json({
          error: `Transisi status tidak valid dari ${order.status} ke DIBATALKAN.`,
        });
        return;
      }

      const updated = await prisma.$transaction(async (tx) => {
        const ord = await tx.order.update({
          where: { id: orderId },
          data: {
            status: 'DIBATALKAN',
            alasan_penolakan: alasan,
          },
        });

        await tx.orderLog.create({
          data: {
            order_id: orderId,
            user_id: req.user!.id,
            aksi: 'Pesanan dibatalkan dan stok dilepas',
            dari_status: order.status,
            ke_status: 'DIBATALKAN',
            catatan: alasan,
          },
        });

        return ord;
      });

      res.json({ order: updated });
    } catch (err) {
      res.status(500).json({ error: 'Gagal membatalkan pesanan.' });
    }
  }
);

// ============================================================================
// E4. INVOICE & PEMBAYARAN (Hanya Admin)
// ============================================================================

app.get('/api/admin/invoices', requireAuth, requirePageAccess('invoice', 'read'), async (_req, res) => {
  try {
    const invoices = await prisma.invoice.findMany({
      include: {
        order: { include: { customer: true } },
        invoice_items: true,
        payments: {
          include: { recorder: { select: { id: true, nama: true } } },
          orderBy: { id: 'asc' },
        },
      },
      orderBy: { id: 'desc' },
    });

    const enriched = invoices.map((inv) => {
      const totalDibayar = inv.payments.reduce((s, p) => s + p.nominal, 0);
      const summary = calculateInvoiceSummary({
        subtotal: inv.subtotal,
        biaya_antar: inv.biaya_antar,
        diskon: inv.diskon,
        deposit: inv.deposit,
        denda: inv.denda,
        biaya_kerusakan: inv.biaya_kerusakan,
        total_dibayar: totalDibayar,
      });
      return {
        ...inv,
        total: summary.total,
        total_dibayar: summary.total_dibayar,
        sisa_tagihan: summary.sisa_tagihan,
        status_pembayaran: summary.status_pembayaran,
      };
    });

    const totalBelumLunas = enriched.reduce((s, inv) => s + inv.sisa_tagihan, 0);

    res.json({
      invoices: enriched,
      total_belum_lunas: totalBelumLunas,
    });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat daftar invoice.' });
  }
});

// Buat Invoice Baru untuk Pesanan
app.post('/api/admin/orders/:id/invoices', requireAuth, requirePageAccess('invoice', 'create'), async (req, res) => {
  try {
    const orderId = Number(req.params.id);
    const jenis: 'UTAMA' | 'TAMBAHAN' = req.body?.jenis === 'TAMBAHAN' ? 'TAMBAHAN' : 'UTAMA';
    const biayaAntar = Math.max(0, Math.round(Number(req.body?.biaya_antar || 0)));
    const diskon = Math.max(0, Math.round(Number(req.body?.diskon || 0)));
    const denda = Math.max(0, Math.round(Number(req.body?.denda || 0)));
    const biayaKerusakan = Math.max(0, Math.round(Number(req.body?.biaya_kerusakan || 0)));
    const jatuhTempoInput = req.body?.jatuh_tempo;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        order_items: { include: { item: true } },
        invoices: { include: { payments: true, invoice_items: true } },
      },
    });

    if (!order) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }

    if (order.status === 'MENUNGGU_KONFIRMASI' || order.status === 'DITOLAK') {
      res.status(400).json({
        error: 'Invoice hanya dapat dibuat setelah pesanan berstatus Dikonfirmasi.',
      });
      return;
    }

    const existingMainInvoice =
      jenis === 'UTAMA' ? order.invoices.find((i) => i.jenis === 'UTAMA') : undefined;

    if (existingMainInvoice) {
      const existingPaid = existingMainInvoice.payments.reduce((s, p) => s + p.nominal, 0);
      const updatedSummary = calculateInvoiceSummary({
        subtotal: order.subtotal,
        biaya_antar: biayaAntar,
        diskon,
        deposit: order.deposit,
        denda,
        biaya_kerusakan: biayaKerusakan,
        total_dibayar: existingPaid,
      });

      const syncedInvoice = await prisma.$transaction(async (tx) => {
        const inv = await tx.invoice.update({
          where: { id: existingMainInvoice.id },
          data: {
            jatuh_tempo: jatuhTempoInput || order.tanggal_ambil,
            subtotal: order.subtotal,
            biaya_antar: biayaAntar,
            diskon,
            deposit: order.deposit,
            denda,
            biaya_kerusakan: biayaKerusakan,
            total: updatedSummary.total,
            status_pembayaran: updatedSummary.status_pembayaran,
            dibuat_oleh: req.user!.id,
          },
          include: {
            invoice_items: true,
            payments: true,
          },
        });

        await tx.orderLog.create({
          data: {
            order_id: orderId,
            user_id: req.user!.id,
            aksi: `Invoice utama difinalisasi oleh admin (${inv.nomor})`,
            dari_status: order.status,
            ke_status: order.status,
            catatan: `Total tagihan Rp ${updatedSummary.total.toLocaleString('id-ID')}.`,
          },
        });

        return inv;
      });

      res.status(201).json({ invoice: syncedInvoice });
      return;
    }

    const [settings, allInvoices] = await Promise.all([
      getSettingsMap(),
      prisma.invoice.findMany({ select: { nomor: true } }),
    ]);

    const today = getTodayDateString();
    const prefix = settings.prefix_invoice || 'INV';
    const nomor = formatInvoiceNumber(
      today,
      allInvoices.map((i) => i.nomor),
      prefix
    );
    const tokenPublik = `tok-${order.kode.toLowerCase().replace(/[^a-z0-9]/g, '')}-${crypto
      .randomBytes(6)
      .toString('hex')}`;

    const subtotal = jenis === 'UTAMA' ? order.subtotal : 0;
    const deposit = 0;

    const summary = calculateInvoiceSummary({
      subtotal,
      biaya_antar: biayaAntar,
      diskon,
      deposit,
      denda,
      biaya_kerusakan: biayaKerusakan,
      total_dibayar: 0,
    });

    const invoiceItemsData =
      jenis === 'UTAMA'
        ? order.order_items.map((oi) => ({
          deskripsi: oi.item.nama,
          qty: oi.qty,
          harga_satuan: oi.harga_satuan,
          jumlah_hari: order.durasi_hari,
          jumlah:
            calculateTieredItemRentalCost(
              {
                harga_per_hari: oi.harga_satuan,
                harga_hari_2: oi.item.harga_hari_2,
                harga_hari_3_dst: oi.item.harga_hari_3_dst,
              },
              order.durasi_hari
            ) * oi.qty,
        }))
        : [
          ...(denda > 0
            ? [
              {
                deskripsi: 'Denda Keterlambatan Pengembalian Alat',
                qty: 1,
                harga_satuan: denda,
                jumlah_hari: 1,
                jumlah: denda,
              },
            ]
            : []),
          ...(biayaKerusakan > 0
            ? [
              {
                deskripsi: 'Biaya Perbaikan / Penggantian Kerusakan Alat',
                qty: 1,
                harga_satuan: biayaKerusakan,
                jumlah_hari: 1,
                jumlah: biayaKerusakan,
              },
            ]
            : []),
        ];

    const createdInvoice = await prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.create({
        data: {
          nomor,
          order_id: orderId,
          token_publik: tokenPublik,
          tanggal_terbit: today,
          jatuh_tempo: jatuhTempoInput || order.tanggal_ambil,
          subtotal,
          biaya_antar: biayaAntar,
          diskon,
          deposit,
          denda,
          biaya_kerusakan: biayaKerusakan,
          total: summary.total,
          status_pembayaran: summary.status_pembayaran,
          status_deposit: 'DIKEMBALIKAN_PENUH',
          jenis,
          revisi_ke: 0,
          dibuat_oleh: req.user!.id,
          invoice_items: {
            create: invoiceItemsData,
          },
        },
        include: {
          invoice_items: true,
          payments: true,
        },
      });

      await tx.orderLog.create({
        data: {
          order_id: orderId,
          user_id: req.user!.id,
          aksi: `Invoice ${jenis.toLowerCase()} diterbitkan (${nomor})`,
          dari_status: order.status,
          ke_status: order.status,
          catatan: `Total tagihan Rp ${summary.total.toLocaleString('id-ID')}.`,
        },
      });

      return inv;
    });

    res.status(201).json({ invoice: createdInvoice });
  } catch (err) {
    res.status(500).json({ error: 'Gagal membuat invoice.' });
  }
});

// Revisi Invoice (Mencatat revisi_ke + log di order_logs)
app.put('/api/admin/invoices/:id/revise', requireAuth, requirePageAccess('invoice', 'update'), async (req, res) => {
  try {
    const invoiceId = Number(req.params.id);
    const alasanRevisi = String(req.body?.alasan_revisi || '').trim();
    if (!alasanRevisi) {
      res.status(400).json({ error: 'Alasan revisi invoice wajib diisi untuk riwayat audit.' });
      return;
    }

    const invoice = await prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: { payments: true },
    });

    if (!invoice) {
      res.status(404).json({ error: 'Invoice tidak ditemukan.' });
      return;
    }

    const biayaAntar =
      req.body.biaya_antar !== undefined
        ? Math.max(0, Math.round(Number(req.body.biaya_antar)))
        : invoice.biaya_antar;
    const diskon =
      req.body.diskon !== undefined
        ? Math.max(0, Math.round(Number(req.body.diskon)))
        : invoice.diskon;
    const denda =
      req.body.denda !== undefined
        ? Math.max(0, Math.round(Number(req.body.denda)))
        : invoice.denda;
    const biayaKerusakan =
      req.body.biaya_kerusakan !== undefined
        ? Math.max(0, Math.round(Number(req.body.biaya_kerusakan)))
        : invoice.biaya_kerusakan;
    const jatuhTempo = req.body.jatuh_tempo || invoice.jatuh_tempo;

    const totalDibayar = invoice.payments.reduce((s, p) => s + p.nominal, 0);
    const summary = calculateInvoiceSummary({
      subtotal: invoice.subtotal,
      biaya_antar: biayaAntar,
      diskon,
      deposit: invoice.deposit,
      denda,
      biaya_kerusakan: biayaKerusakan,
      total_dibayar: totalDibayar,
    });

    const nextRevisi = invoice.revisi_ke + 1;

    const updated = await prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.update({
        where: { id: invoiceId },
        data: {
          biaya_antar: biayaAntar,
          diskon,
          denda,
          biaya_kerusakan: biayaKerusakan,
          jatuh_tempo: jatuhTempo,
          total: summary.total,
          status_pembayaran: summary.status_pembayaran,
          revisi_ke: nextRevisi,
          catatan_revisi: alasanRevisi,
        },
        include: { invoice_items: true, payments: true },
      });

      await tx.orderLog.create({
        data: {
          order_id: invoice.order_id,
          user_id: req.user!.id,
          aksi: `Revisi ke-${nextRevisi} pada invoice ${invoice.nomor}`,
          catatan: `Alasan revisi: ${alasanRevisi}. Total baru: Rp ${summary.total.toLocaleString('id-ID')}.`,
        },
      });

      return inv;
    });

    res.json({ invoice: updated });
  } catch (err) {
    res.status(500).json({ error: 'Gagal merevisi invoice.' });
  }
});

// Catat Pembayaran pada Invoice (Termasuk fitur Input Sisa DP & Tandai Lunas)
app.post(
  '/api/admin/invoices/:id/payments',
  requireAuth,
  requirePageAccess('invoice', 'update'),
  async (req, res) => {
    try {
      const invoiceId = Number(req.params.id);
      const invoice = await prisma.invoice.findUnique({
        where: { id: invoiceId },
        include: { payments: true },
      });

      if (!invoice) {
        res.status(404).json({ error: 'Invoice tidak ditemukan.' });
        return;
      }

      const nominal = Math.round(Number(req.body?.nominal || 0));
      const rawMetode = String(req.body?.metode || 'TUNAI').toUpperCase();
      const metode =
        rawMetode === 'TRANSFER' ? 'TRANSFER' : rawMetode === 'QRIS' ? 'QRIS' : 'TUNAI';
      const tanggal = String(req.body?.tanggal || getTodayDateString());
      const catatan = String(req.body?.catatan || '').trim();

      if (nominal <= 0) {
        res.status(400).json({ error: 'Nominal pembayaran harus lebih dari Rp 0.' });
        return;
      }

      const existingPaid = invoice.payments.reduce((s, p) => s + p.nominal, 0);
      const newTotalPaid = existingPaid + nominal;

      const summary = calculateInvoiceSummary({
        subtotal: invoice.subtotal,
        biaya_antar: invoice.biaya_antar,
        diskon: invoice.diskon,
        deposit: invoice.deposit,
        denda: invoice.denda,
        biaya_kerusakan: invoice.biaya_kerusakan,
        total_dibayar: newTotalPaid,
      });

      const updated = await prisma.$transaction(async (tx) => {
        await tx.payment.create({
          data: {
            invoice_id: invoiceId,
            tanggal,
            nominal,
            metode,
            catatan: catatan || null,
            dicatat_oleh: req.user!.id,
          },
        });

        const inv = await tx.invoice.update({
          where: { id: invoiceId },
          data: {
            total: summary.total,
            status_pembayaran: summary.status_pembayaran,
          },
          include: {
            invoice_items: true,
            payments: { include: { recorder: { select: { id: true, nama: true } } } },
          },
        });

        await tx.orderLog.create({
          data: {
            order_id: invoice.order_id,
            user_id: req.user!.id,
            aksi: `Pembayaran Rp ${nominal.toLocaleString('id-ID')} (${metode}) dicatat pada ${invoice.nomor}`,
            catatan: `Status pembayaran invoice menjadi ${summary.status_pembayaran}.`,
          },
        });

        return inv;
      });

      res.status(201).json({ invoice: updated });
    } catch (err) {
      res.status(500).json({ error: 'Gagal mencatat pembayaran.' });
    }
  }
);

// ============================================================================
// E5. PENGEMBALIAN ALAT & DENDA (Admin & Petugas)
// ============================================================================

app.post(
  '/api/admin/orders/:id/return',
  requireAuth,
  requireRole(['admin', 'petugas']),
  async (req, res) => {
    try {
      const orderId = Number(req.params.id);
      const order = await prisma.order.findUnique({
        where: { id: orderId },
        include: {
          order_items: { include: { item: true } },
          invoices: { include: { payments: true } },
        },
      });

      if (!order) {
        res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        return;
      }

      if (!canTransitionOrderStatus(order.status, 'SELESAI')) {
        res.status(400).json({
          error: `Pengembalian hanya dapat diproses untuk pesanan berstatus Sedang disewa (status saat ini: ${order.status}).`,
        });
        return;
      }

      const tanggalKembaliAktual = String(
        req.body?.tanggal_kembali_aktual || getTodayDateString()
      );
      const itemsReturnInput: Array<{
        item_id: number;
        qty: number;
        kondisi: 'BAIK' | 'RUSAK' | 'HILANG';
        catatan?: string;
        biaya_kerusakan?: number;
      }> = Array.isArray(req.body?.items) ? req.body.items : [];

      if (itemsReturnInput.length === 0) {
        res.status(400).json({ error: 'Data pemeriksaan kondisi item wajib diisi.' });
        return;
      }

      const [settings, allInvoices] = await Promise.all([
        getSettingsMap(),
        prisma.invoice.findMany({ select: { nomor: true } }),
      ]);

      const persentaseDenda = Number(settings.persentase_denda || 50);
      const lateDays = calculateLateDays(order.tanggal_kembali, tanggalKembaliAktual);

      const dendaKeterlambatan = calculateLateFee(
        order.order_items.map((oi) => ({
          harga_per_hari: oi.harga_satuan,
          qty: oi.qty,
        })),
        lateDays,
        persentaseDenda
      );

      const totalBiayaKerusakan = itemsReturnInput.reduce(
        (sum, it) => sum + Math.max(0, Math.round(Number(it.biaya_kerusakan || 0))),
        0
      );

      const totalDendaDanKerusakan = dendaKeterlambatan + totalBiayaKerusakan;
      const depositResolution = calculateDepositResolution(
        order.deposit,
        totalDendaDanKerusakan
      );

      const result = await prisma.$transaction(async (tx) => {
        await tx.return.deleteMany({ where: { order_id: orderId } });

        for (const retItem of itemsReturnInput) {
          const oi = order.order_items.find((o) => o.item_id === Number(retItem.item_id));
          if (!oi) continue;

          const itemLateFee = calculateLateFee(
            [{ harga_per_hari: oi.harga_satuan, qty: oi.qty }],
            lateDays,
            persentaseDenda
          );
          const itemDamageFee = Math.max(0, Math.round(Number(retItem.biaya_kerusakan || 0)));

          await tx.return.create({
            data: {
              order_id: orderId,
              item_id: oi.item_id,
              qty: oi.qty,
              tanggal_kembali_aktual: tanggalKembaliAktual,
              kondisi: retItem.kondisi || 'BAIK',
              catatan: retItem.catatan || null,
              denda: itemLateFee,
              biaya_kerusakan: itemDamageFee,
            },
          });

          // Jika ada unit rusak atau hilang, kurangi stok_total yang tersedia atau tandai kondisi perawatan
          if (retItem.kondisi === 'RUSAK' || retItem.kondisi === 'HILANG') {
            const newStok = Math.max(0, oi.item.stok_total - oi.qty);
            await tx.item.update({
              where: { id: oi.item_id },
              data: {
                stok_total: newStok,
                kondisi: newStok === 0 ? 'Perawatan' : oi.item.kondisi,
              },
            });
          }
        }

        // Perbarui status deposit pada invoice utama jika ada
        const mainInvoice = order.invoices.find((i) => i.jenis === 'UTAMA');
        if (mainInvoice) {
          const alasanPotongan =
            depositResolution.status_deposit === 'DIPOTONG'
              ? `Dipotong Rp ${depositResolution.potongan_deposit.toLocaleString('id-ID')} untuk ${lateDays > 0 ? `keterlambatan ${lateDays} hari` : ''
              }${lateDays > 0 && totalBiayaKerusakan > 0 ? ' & ' : ''}${totalBiayaKerusakan > 0 ? 'biaya kerusakan/kehilangan alat' : ''
              }`
              : null;

          await tx.invoice.update({
            where: { id: mainInvoice.id },
            data: {
              status_deposit: depositResolution.status_deposit,
              potongan_deposit: depositResolution.potongan_deposit,
              alasan_potongan_deposit: alasanPotongan,
            },
          });
        }

        // Buat invoice tambahan otomatis jika terdapat denda keterlambatan atau biaya kerusakan
        let additionalInvoice = null;
        if (totalDendaDanKerusakan > 0) {
          const prefix = settings.prefix_invoice || 'INV';
          const nomorTambahan = formatInvoiceNumber(
            tanggalKembaliAktual,
            allInvoices.map((i) => i.nomor),
            prefix
          );
          const tokenPublik = `tok-${order.kode.toLowerCase()}-add-${crypto
            .randomBytes(5)
            .toString('hex')}`;

          const addItems = [];
          if (dendaKeterlambatan > 0) {
            addItems.push({
              deskripsi: `Denda keterlambatan (${lateDays} hari x ${persentaseDenda}% sewa harian)`,
              qty: 1,
              harga_satuan: dendaKeterlambatan,
              jumlah_hari: lateDays,
              jumlah: dendaKeterlambatan,
            });
          }
          for (const retItem of itemsReturnInput) {
            const dmg = Math.max(0, Math.round(Number(retItem.biaya_kerusakan || 0)));
            if (dmg > 0) {
              const oi = order.order_items.find((o) => o.item_id === Number(retItem.item_id));
              addItems.push({
                deskripsi: `Biaya ${retItem.kondisi.toLowerCase()} - ${oi?.item.nama || 'Alat'}${retItem.catatan ? ` (${retItem.catatan})` : ''
                  }`,
                qty: 1,
                harga_satuan: dmg,
                jumlah_hari: 1,
                jumlah: dmg,
              });
            }
          }

          // Potongan dari deposit otomatis tercatat sebagai pengurang / pembayaran awal pada invoice denda
          const statusPembayaranTambahan =
            depositResolution.tagihan_tambahan_bersih === 0
              ? 'LUNAS'
              : depositResolution.potongan_deposit > 0
                ? 'DIBAYAR_SEBAGIAN'
                : 'BELUM_DIBAYAR';

          additionalInvoice = await tx.invoice.create({
            data: {
              nomor: nomorTambahan,
              order_id: orderId,
              token_publik: tokenPublik,
              tanggal_terbit: tanggalKembaliAktual,
              jatuh_tempo: tanggalKembaliAktual,
              subtotal: 0,
              biaya_antar: 0,
              diskon: 0,
              deposit: 0,
              denda: dendaKeterlambatan,
              biaya_kerusakan: totalBiayaKerusakan,
              total: totalDendaDanKerusakan,
              status_pembayaran: statusPembayaranTambahan,
              status_deposit: depositResolution.status_deposit,
              potongan_deposit: depositResolution.potongan_deposit,
              alasan_potongan_deposit: 'Kompensasi pemotongan deposit atas denda/kerusakan',
              jenis: 'TAMBAHAN',
              revisi_ke: 0,
              dibuat_oleh: req.user!.id,
              invoice_items: { create: addItems },
              ...(depositResolution.potongan_deposit > 0
                ? {
                  payments: {
                    create: [
                      {
                        tanggal: tanggalKembaliAktual,
                        nominal: depositResolution.potongan_deposit,
                        metode: 'TUNAI',
                        catatan: 'Dipotong otomatis dari uang deposit pelanggan',
                        dicatat_oleh: req.user!.id,
                      },
                    ],
                  },
                }
                : {}),
            },
          });
        }

        const updatedOrd = await tx.order.update({
          where: { id: orderId },
          data: { status: 'SELESAI' },
        });

        await tx.orderLog.create({
          data: {
            order_id: orderId,
            user_id: req.user!.id,
            aksi: 'Pengembalian alat selesai diproses',
            dari_status: order.status,
            ke_status: 'SELESAI',
            catatan: `Tanggal kembali aktual: ${tanggalKembaliAktual}. Terlambat: ${lateDays} hari. Denda: Rp ${dendaKeterlambatan.toLocaleString(
              'id-ID'
            )}. Biaya kerusakan: Rp ${totalBiayaKerusakan.toLocaleString('id-ID')}.`,
          },
        });

        return {
          order: updatedOrd,
          additional_invoice: additionalInvoice,
          deposit_resolution: depositResolution,
          late_days: lateDays,
          denda: dendaKeterlambatan,
          biaya_kerusakan: totalBiayaKerusakan,
        };
      });

      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Gagal memproses pengembalian alat.' });
    }
  }
);

// ============================================================================
// E6. PENGELOLAAN DATA MASTER, LAPORAN, PENGGUNA, PENGATURAN (Hanya Admin)
// ============================================================================

// E6.1 Pengelolaan Alat, Gambar, Kategori Kustom, & Jadwal Reservasi per Alat
app.get('/api/admin/items', requireAuth, requirePageAccess('alat', 'read'), async (_req, res) => {
  try {
    const today = getTodayDateString();
    const [items, reservations, categoryRows] = await Promise.all([
      prisma.item.findMany({ orderBy: { id: 'asc' } }),
      getActiveReservations(),
      ensureDefaultCategories(),
    ]);

    const itemCountByCat = new Map<string, number>();
    for (const item of items) {
      const key = (item.kategori || '').trim().toLowerCase();
      itemCountByCat.set(key, (itemCountByCat.get(key) || 0) + 1);
    }

    const enriched = items.map((item) => {
      const itemRes = reservations.filter((r) => r.item_id === item.id);
      const stokTersediaHariIni = calculateAvailableStockForDates(
        item.stok_total,
        item.kondisi,
        item.aktif,
        today,
        today,
        itemRes
      );
      return {
        ...item,
        stok_tersedia_hari_ini: stokTersediaHariIni,
        jadwal_reservasi: itemRes,
      };
    });

    const categories = categoryRows.map((c) => ({
      id: c.id,
      nama: c.nama,
      urutan: c.urutan,
      jumlah_alat: itemCountByCat.get(c.nama.trim().toLowerCase()) || 0,
    }));

    res.json({ items: enriched, categories });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat inventaris alat.' });
  }
});

function parseOptionalTierPrice(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num);
}

app.post('/api/admin/items', requireAuth, requirePageAccess('alat', 'create'), async (req, res) => {
  try {
    const {
      nama,
      kategori,
      harga_per_hari,
      harga_hari_2,
      harga_hari_3_dst,
      stok_total,
      kondisi,
      deskripsi,
      foto_url,
      aktif,
    } = req.body || {};
    const namaBersih = String(nama || '').trim();
    const kategoriBersih = String(kategori || '').trim();
    if (!namaBersih || !kategoriBersih || harga_per_hari === undefined || stok_total === undefined) {
      res.status(400).json({ error: 'Nama, kategori, harga per hari, dan stok total wajib diisi.' });
      return;
    }

    await upsertCategoryByName(kategoriBersih);

    const item = await prisma.item.create({
      data: {
        nama: namaBersih,
        kategori: kategoriBersih,
        harga_per_hari: Math.max(0, Math.round(Number(harga_per_hari))),
        harga_hari_2: parseOptionalTierPrice(harga_hari_2),
        harga_hari_3_dst: parseOptionalTierPrice(harga_hari_3_dst),
        stok_total: Math.max(0, Math.round(Number(stok_total))),
        kondisi: String(kondisi || 'Baik'),
        deskripsi: String(deskripsi || '').trim(),
        foto_url: String(foto_url || '').trim(),
        aktif: aktif !== undefined ? Boolean(aktif) : true,
      },
    });
    invalidateActiveItemsCache();
    res.status(201).json({ item });
  } catch (err) {
    res.status(500).json({ error: 'Gagal menambahkan alat baru.' });
  }
});

app.put('/api/admin/items/:id', requireAuth, requirePageAccess('alat', 'update'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const {
      nama,
      kategori,
      harga_per_hari,
      harga_hari_2,
      harga_hari_3_dst,
      stok_total,
      kondisi,
      deskripsi,
      foto_url,
      aktif,
    } = req.body || {};

    const kategoriBersih = kategori !== undefined ? String(kategori).trim() : undefined;
    if (kategoriBersih) {
      await upsertCategoryByName(kategoriBersih);
    }

    const updated = await prisma.item.update({
      where: { id },
      data: {
        ...(nama !== undefined ? { nama: String(nama).trim() } : {}),
        ...(kategori !== undefined ? { kategori: String(kategori).trim() } : {}),
        ...(kategoriBersih !== undefined && kategoriBersih.length > 0
          ? { kategori: kategoriBersih }
          : {}),
        ...(harga_per_hari !== undefined
          ? { harga_per_hari: Math.max(0, Math.round(Number(harga_per_hari))) }
          : {}),
        ...(harga_hari_2 !== undefined
          ? { harga_hari_2: parseOptionalTierPrice(harga_hari_2) }
          : {}),
        ...(harga_hari_3_dst !== undefined
          ? { harga_hari_3_dst: parseOptionalTierPrice(harga_hari_3_dst) }
          : {}),
        ...(stok_total !== undefined
          ? { stok_total: Math.max(0, Math.round(Number(stok_total))) }
          : {}),
        ...(kondisi !== undefined ? { kondisi: String(kondisi) } : {}),
        ...(deskripsi !== undefined ? { deskripsi: String(deskripsi).trim() } : {}),
        ...(foto_url !== undefined ? { foto_url: String(foto_url).trim() } : {}),
        ...(aktif !== undefined ? { aktif: Boolean(aktif) } : {}),
      },
    });

    invalidateActiveItemsCache();
    res.json({ item: updated });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memperbarui data alat.' });
  }
});

app.delete('/api/admin/items/:id', requireAuth, requirePageAccess('alat', 'delete'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID alat tidak valid.' });
      return;
    }

    const [orderRefCount, returnRefCount] = await Promise.all([
      prisma.orderItem.count({ where: { item_id: id } }),
      prisma.return.count({ where: { item_id: id } }),
    ]);

    if (orderRefCount > 0 || returnRefCount > 0) {
      res.status(400).json({
        error:
          'Alat ini sudah memiliki riwayat pesanan/pengembalian sehingga tidak bisa dihapus permanen. Gunakan tombol Nonaktifkan agar riwayat transaksi tetap aman.',
      });
      return;
    }

    await prisma.item.delete({ where: { id } });
    invalidateActiveItemsCache();
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus alat.' });
  }
});

// E6.1b CRUD Kategori Barang (Hanya Admin)
app.get('/api/admin/categories', requireAuth, requirePageAccess('alat', 'read'), async (_req, res) => {
  try {
    const [categoryRows, items] = await Promise.all([
      ensureDefaultCategories(),
      prisma.item.findMany({ select: { kategori: true } }),
    ]);
    const countMap = new Map<string, number>();
    for (const it of items) {
      const key = (it.kategori || '').trim().toLowerCase();
      countMap.set(key, (countMap.get(key) || 0) + 1);
    }
    res.json({
      categories: categoryRows.map((c) => ({
        id: c.id,
        nama: c.nama,
        urutan: c.urutan,
        jumlah_alat: countMap.get(c.nama.trim().toLowerCase()) || 0,
      })),
    });
  } catch {
    res.status(500).json({ error: 'Gagal memuat daftar kategori.' });
  }
});

app.post('/api/admin/categories', requireAuth, requirePageAccess('alat', 'create'), async (req, res) => {
  try {
    const nama = String(req.body?.nama || '').trim();
    if (nama.length < 2) {
      res.status(400).json({ error: 'Nama kategori minimal 2 karakter.' });
      return;
    }

    const existingAll = await ensureDefaultCategories();
    const dup = existingAll.find((c) => c.nama.trim().toLowerCase() === nama.toLowerCase());
    if (dup) {
      res.status(409).json({ error: `Kategori "${dup.nama}" sudah ada.` });
      return;
    }

    const maxUrutan = existingAll.reduce((m, c) => Math.max(m, c.urutan), 0);
    const created = await prisma.category.create({
      data: {
        nama,
        urutan: maxUrutan + 1,
      },
    });
    res.status(201).json({ category: { ...created, jumlah_alat: 0 } });
  } catch {
    res.status(500).json({ error: 'Gagal menambahkan kategori baru.' });
  }
});

app.put('/api/admin/categories/:id', requireAuth, requirePageAccess('alat', 'update'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const namaBaru = String(req.body?.nama || '').trim();
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID kategori tidak valid.' });
      return;
    }
    if (namaBaru.length < 2) {
      res.status(400).json({ error: 'Nama kategori minimal 2 karakter.' });
      return;
    }

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }

    const allCats = await prisma.category.findMany();
    const dup = allCats.find(
      (c) => c.id !== id && c.nama.trim().toLowerCase() === namaBaru.toLowerCase()
    );
    if (dup) {
      res.status(409).json({ error: `Kategori "${dup.nama}" sudah ada.` });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const cat = await tx.category.update({
        where: { id },
        data: { nama: namaBaru },
      });
      await tx.item.updateMany({
        where: { kategori: existing.nama },
        data: { kategori: namaBaru },
      });
      return cat;
    });

    const jumlahAlat = await prisma.item.count({ where: { kategori: updated.nama } });
    res.json({ category: { ...updated, jumlah_alat: jumlahAlat } });
  } catch {
    res.status(500).json({ error: 'Gagal memperbarui nama kategori.' });
  }
});

app.delete('/api/admin/categories/:id', requireAuth, requirePageAccess('alat', 'delete'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID kategori tidak valid.' });
      return;
    }

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }

    const fallback = String(
      req.body?.fallback_kategori || req.query?.fallback_kategori || ''
    ).trim();
    const usedCount = await prisma.item.count({ where: { kategori: existing.nama } });

    if (usedCount > 0 && !fallback) {
      res.status(400).json({
        error: `Kategori "${existing.nama}" masih digunakan oleh ${usedCount} alat. Pilih kategori pengganti sebelum menghapus.`,
      });
      return;
    }

    if (fallback && fallback.toLowerCase() === existing.nama.toLowerCase()) {
      res.status(400).json({ error: 'Kategori pengganti harus berbeda dari kategori yang dihapus.' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      if (usedCount > 0 && fallback) {
        const fallbackAll = await tx.category.findMany();
        const existingFallback = fallbackAll.find(
          (c) => c.nama.trim().toLowerCase() === fallback.toLowerCase()
        );
        const targetCategoryName = existingFallback ? existingFallback.nama : fallback;
        if (!existingFallback) {
          const maxUrutan = fallbackAll.reduce((m, c) => Math.max(m, c.urutan), 0);
          await tx.category.create({
            data: { nama: targetCategoryName, urutan: maxUrutan + 1 },
          });
        }
        await tx.item.updateMany({
          where: { kategori: existing.nama },
          data: { kategori: targetCategoryName },
        });
      }

      await tx.category.delete({ where: { id } });
    });

    res.json({ deleted: true });
  } catch {
    res.status(500).json({ error: 'Gagal menghapus kategori.' });
  }
});

// E6.2 Pengelolaan Pelanggan
app.get('/api/admin/customers', requireAuth, requirePageAccess('pelanggan', 'read'), async (_req, res) => {
  try {
    const today = getTodayDateString();
    const customers = await prisma.customer.findMany({
      include: {
        orders: {
          include: {
            returns: true,
            order_items: { include: { item: true } },
          },
          orderBy: { dibuat_pada: 'desc' },
        },
      },
      orderBy: { dibuat_pada: 'desc' },
    });

    const result = customers.map((c) => {
      const totalTransaksi = c.orders.filter(
        (o) => o.status !== 'DITOLAK' && o.status !== 'DIBATALKAN'
      ).length;
      const totalBelanja = c.orders
        .filter((o) => o.status !== 'DITOLAK' && o.status !== 'DIBATALKAN')
        .reduce((s, o) => s + o.subtotal, 0);

      const riwayatKeterlambatan = c.orders.filter((o) => {
        const eff = getEffectiveOrderStatus(o.status, o.tanggal_kembali, today);
        const hasLateReturn = o.returns.some((r) => r.denda > 0);
        return eff === 'TERLAMBAT' || hasLateReturn;
      }).length;

      return {
        ...c,
        total_transaksi: totalTransaksi,
        total_belanja: totalBelanja,
        riwayat_keterlambatan: riwayatKeterlambatan,
      };
    });

    res.json({ customers: result });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat data pelanggan.' });
  }
});

app.put('/api/admin/customers/:id', requireAuth, requirePageAccess('pelanggan', 'update'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const updated = await prisma.customer.update({
      where: { id },
      data: {
        ...(req.body.nama !== undefined ? { nama: String(req.body.nama).trim() } : {}),
        ...(req.body.whatsapp !== undefined ? { whatsapp: String(req.body.whatsapp).trim() } : {}),
        ...(req.body.catatan_internal !== undefined
          ? { catatan_internal: String(req.body.catatan_internal) }
          : {}),
      },
    });
    res.json({ customer: updated });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memperbarui catatan pelanggan.' });
  }
});

// E6.3 Laporan (Transaksi, Pendapatan, Inventaris, Pelanggan) dengan filter tanggal
app.get('/api/admin/reports', requireAuth, requirePageAccess('laporan', 'read'), async (req, res) => {
  try {
    const startDate = String(req.query.start_date || '2020-01-01');
    const endDate = String(req.query.end_date || '2099-12-31');

    const [orders, payments, items, customers] = await Promise.all([
      prisma.order.findMany({
        where: {
          tanggal_ambil: { gte: startDate, lte: endDate },
        },
        include: {
          customer: true,
          order_items: { include: { item: true } },
          invoices: true,
        },
        orderBy: { tanggal_ambil: 'desc' },
      }),
      prisma.payment.findMany({
        where: {
          tanggal: { gte: startDate, lte: endDate },
        },
        include: {
          invoice: { include: { order: { include: { customer: true } } } },
        },
        orderBy: { tanggal: 'desc' },
      }),
      prisma.item.findMany({
        include: {
          order_items: { include: { order: true } },
          returns: true,
        },
        orderBy: { id: 'asc' },
      }),
      prisma.customer.findMany({
        include: { orders: true },
        orderBy: { id: 'asc' },
      }),
    ]);

    const totalPendapatan = payments.reduce((s, p) => s + p.nominal, 0);
    const totalNilaiSewa = orders
      .filter((o) => o.status !== 'DITOLAK' && o.status !== 'DIBATALKAN')
      .reduce((s, o) => s + o.subtotal, 0);

    const laporanInventaris = items.map((it) => {
      const validOrderItems = it.order_items.filter(
        (oi) =>
          oi.order.status !== 'DITOLAK' &&
          oi.order.status !== 'DIBATALKAN' &&
          oi.order.tanggal_ambil >= startDate &&
          oi.order.tanggal_ambil <= endDate
      );
      const totalUnitDisewa = validOrderItems.reduce((s, oi) => s + oi.qty, 0);
      const totalPendapatanAlat = validOrderItems.reduce(
        (s, oi) => s + oi.qty * oi.harga_satuan * oi.order.durasi_hari,
        0
      );
      return {
        id: it.id,
        nama: it.nama,
        kategori: it.kategori,
        harga_per_hari: it.harga_per_hari,
        stok_total: it.stok_total,
        kondisi: it.kondisi,
        aktif: it.aktif,
        total_unit_disewa: totalUnitDisewa,
        total_pendapatan_alat: totalPendapatanAlat,
      };
    });

    res.json({
      start_date: startDate,
      end_date: endDate,
      ringkasan: {
        jumlah_pesanan: orders.length,
        total_nilai_sewa: totalNilaiSewa,
        total_pendapatan_masuk: totalPendapatan,
        jumlah_pembayaran: payments.length,
      },
      transaksi: orders.map((o) => enrichOrderWithEffectiveStatus(o)),
      pendapatan: payments,
      inventaris: laporanInventaris,
      pelanggan: customers.map((c) => ({
        id: c.id,
        nama: c.nama,
        whatsapp: c.whatsapp,
        jumlah_pesanan: c.orders.length,
        total_nilai: c.orders
          .filter((o) => o.status !== 'DITOLAK' && o.status !== 'DIBATALKAN')
          .reduce((s, o) => s + o.subtotal, 0),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat laporan.' });
  }
});

// E6.4 Pengelolaan Pengguna & Hak Akses Halaman (CRUD)
app.get('/api/admin/users', requireAuth, requirePageAccess('pengguna', 'read'), async (_req, res) => {
  try {
    const rows = await prisma.user.findMany({
      where: { role: { in: ['admin', 'petugas'] } },
      select: {
        id: true,
        nama: true,
        email: true,
        no_hp: true,
        role: true,
        akses_halaman: true,
        aktif: true,
        dibuat_pada: true,
      },
      orderBy: { id: 'asc' },
    });
    const users = rows.map((u) => {
      const permMap = parseStoredPagePermissionsMap(u.akses_halaman, u.role);
      return {
        ...u,
        akses_halaman: getAllowedPagesFromMap(permMap),
        akses_crud: permMap,
      };
    });
    res.json({ users });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat daftar pengguna.' });
  }
});

app.post('/api/admin/users', requireAuth, requirePageAccess('pengguna', 'create'), async (req, res) => {
  try {
    const { nama, email, no_hp, password, role, akses_halaman, akses_crud } = req.body || {};
    if (!nama || !email || !password || String(password).length < 6) {
      res.status(400).json({
        error: 'Nama, email, dan kata sandi (minimal 6 karakter) wajib diisi.',
      });
      return;
    }

    const nextRole = role === 'admin' ? 'admin' : 'petugas';
    let aksesStored = '';
    const permInput = akses_crud !== undefined ? akses_crud : akses_halaman;
    if (permInput !== undefined) {
      const cleanedMap = sanitizePagePermissionsMap(permInput);
      if (getAllowedPagesFromMap(cleanedMap).length === 0) {
        res.status(400).json({ error: 'Pilih minimal 1 halaman yang boleh diakses pengguna.' });
        return;
      }
      aksesStored = serializePagePermissionsMap(cleanedMap);
    }

    const passwordHash = await hashPassword(String(password));
    const created = await prisma.user.create({
      data: {
        nama: String(nama).trim(),
        email: String(email).trim().toLowerCase(),
        no_hp: String(no_hp || '').trim(),
        password_hash: passwordHash,
        role: nextRole,
        akses_halaman: aksesStored,
        aktif: true,
      },
      select: {
        id: true,
        nama: true,
        email: true,
        no_hp: true,
        role: true,
        akses_halaman: true,
        aktif: true,
        dibuat_pada: true,
      },
    });
    const permMap = parseStoredPagePermissionsMap(created.akses_halaman, created.role);
    res.status(201).json({
      user: {
        ...created,
        akses_halaman: getAllowedPagesFromMap(permMap),
        akses_crud: permMap,
      },
    });
  } catch (err: any) {
    res.status(400).json({ error: 'Email sudah terdaftar atau data tidak valid.' });
  }
});

app.put('/api/admin/users/:id', requireAuth, requirePageAccess('pengguna', 'update'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const dataToUpdate: Record<string, any> = {};
    if (req.body.nama !== undefined) dataToUpdate.nama = String(req.body.nama).trim();
    if (req.body.email !== undefined && String(req.body.email).trim()) {
      dataToUpdate.email = String(req.body.email).trim().toLowerCase();
    }
    if (req.body.no_hp !== undefined) dataToUpdate.no_hp = String(req.body.no_hp || '').trim();
    if (req.body.role !== undefined) {
      dataToUpdate.role = req.body.role === 'admin' ? 'admin' : 'petugas';
    }
    if (req.body.aktif !== undefined) dataToUpdate.aktif = Boolean(req.body.aktif);
    if (req.body.password && String(req.body.password).length >= 6) {
      dataToUpdate.password_hash = await hashPassword(String(req.body.password));
    }
    const permInput = req.body.akses_crud !== undefined ? req.body.akses_crud : req.body.akses_halaman;
    if (permInput !== undefined) {
      const cleanedMap = sanitizePagePermissionsMap(permInput);
      if (getAllowedPagesFromMap(cleanedMap).length === 0) {
        res.status(400).json({ error: 'Pilih minimal 1 halaman yang boleh diakses pengguna.' });
        return;
      }
      dataToUpdate.akses_halaman = serializePagePermissionsMap(cleanedMap);
    }

    const updated = await prisma.user.update({
      where: { id },
      data: dataToUpdate,
      select: {
        id: true,
        nama: true,
        email: true,
        no_hp: true,
        role: true,
        akses_halaman: true,
        aktif: true,
        dibuat_pada: true,
      },
    });
    const permMap = parseStoredPagePermissionsMap(updated.akses_halaman, updated.role);
    invalidateUserAccessCache(id);
    res.json({
      user: {
        ...updated,
        akses_halaman: getAllowedPagesFromMap(permMap),
        akses_crud: permMap,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memperbarui akun pengguna.' });
  }
});

app.delete('/api/admin/users/:id', requireAuth, requirePageAccess('pengguna', 'delete'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (id === req.user!.id) {
      res.status(400).json({ error: 'Anda tidak dapat menghapus akun yang sedang digunakan.' });
      return;
    }
    await prisma.user.delete({ where: { id } });
    invalidateUserAccessCache(id);
    res.json({ deleted: true });
  } catch {
    res.status(400).json({
      error: 'Pengguna memiliki riwayat transaksi sehingga tidak bisa dihapus. Gunakan tombol Nonaktifkan.',
    });
  }
});

// E6.5 Pengaturan Usaha & Template WhatsApp
app.get('/api/admin/settings', requireAuth, async (_req, res) => {
  try {
    const settings = await getSettingsMap();
    res.json({ settings });
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat pengaturan.' });
  }
});

app.put('/api/admin/settings', requireAuth, requirePageAccess('pengaturan', 'update'), async (req, res) => {
  try {
    const entries = Object.entries(req.body || {});
    await prisma.$transaction(
      entries.map(([kunci, nilai]) =>
        prisma.setting.upsert({
          where: { kunci },
          update: { nilai: String(nilai) },
          create: { kunci, nilai: String(nilai) },
        })
      )
    );
    invalidateSettingsCache();
    const settings = await getSettingsMap();
    res.json({ settings });
  } catch (err) {
    res.status(500).json({ error: 'Gagal menyimpan pengaturan.' });
  }
});
