import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import {
  calculateDurationDays,
  calculateTieredItemRentalCost,
  calculateTieredItemSavings,
  calculateOrderSubtotal,
  calculateDeposit,
  calculateLateDays,
  calculateLateFee,
  isDateRangeOverlapping,
  calculateAvailableStockForDates,
  canTransitionOrderStatus,
  getEffectiveOrderStatus,
  calculateInvoiceSummary,
  calculateDepositResolution,
  formatInvoiceNumber,
} from '../src/shared/businessRules';
import { app } from '../src/server/app';
import { prisma } from '../src/server/db';
import { signToken } from '../src/server/auth';
import { runSeed } from '../prisma/seed';

describe('1. Perhitungan Durasi, Subtotal, Deposit, Denda, dan Sisa Tagihan', () => {
  it('menghitung durasi hari dengan benar dan menolak tanggal kembali <= tanggal ambil', () => {
    expect(calculateDurationDays('2026-11-15', '2026-11-16')).toBe(1);
    expect(calculateDurationDays('2026-11-15', '2026-11-18')).toBe(3);
    expect(() => calculateDurationDays('2026-11-15', '2026-11-15')).toThrow();
    expect(() => calculateDurationDays('2026-11-16', '2026-11-15')).toThrow();
  });

  it('menghitung total harga sewa (subtotal) dan deposit 20% yang dibulatkan ke ribuan', () => {
    const items = [
      { harga_per_hari: 35000, qty: 2 }, // 70.000
      { harga_per_hari: 8000, qty: 3 }, // 24.000
    ];
    // Per hari = 94.000; 3 hari = 282.000
    const subtotal = calculateOrderSubtotal(items, 3);
    expect(subtotal).toBe(282000);

    // 20% dari 282.000 = 56.400 -> dibulatkan ke ribuan menjadi 56.000
    const deposit = calculateDeposit(subtotal, 20);
    expect(deposit).toBe(56000);

    // Uji pembulatan ke atas: 123.000 * 20% = 24.600 -> 25.000
    expect(calculateDeposit(123000, 20)).toBe(25000);
  });

  it('menghitung tarif sewa bertingkat (Hari ke-1, Paket 2 Hari, Hari ke-3+) sesuai tabel skema diskon', () => {
    const pdfRates = [
      { nama: 'Tenda 4 Orang', harga_per_hari: 45000, harga_hari_2: 25000, harga_hari_3_dst: 20000, d1: 45000, d2: 70000, d5: 130000 },
      { nama: 'Tenda 2 Orang', harga_per_hari: 35000, harga_hari_2: 20000, harga_hari_3_dst: 15000, d1: 35000, d2: 55000, d5: 100000 },
      { nama: 'Carrier 60L', harga_per_hari: 30000, harga_hari_2: 20000, harga_hari_3_dst: 15000, d1: 30000, d2: 50000, d5: 95000 },
      { nama: 'Sleeping Bag', harga_per_hari: 15000, harga_hari_2: 10000, harga_hari_3_dst: 7000, d1: 15000, d2: 25000, d5: 46000 },
      { nama: 'Kompor Portable', harga_per_hari: 15000, harga_hari_2: 10000, harga_hari_3_dst: 7000, d1: 15000, d2: 25000, d5: 46000 },
      { nama: 'Nesting', harga_per_hari: 15000, harga_hari_2: 10000, harga_hari_3_dst: 7000, d1: 15000, d2: 25000, d5: 46000 },
      { nama: 'Matras Spons', harga_per_hari: 5000, harga_hari_2: 3000, harga_hari_3_dst: 2000, d1: 5000, d2: 8000, d5: 14000 },
      { nama: 'Headlamp', harga_per_hari: 10000, harga_hari_2: 6000, harga_hari_3_dst: 5000, d1: 10000, d2: 16000, d5: 31000 },
    ];

    for (const r of pdfRates) {
      expect(calculateTieredItemRentalCost(r, 1)).toBe(r.d1);
      expect(calculateTieredItemRentalCost(r, 2)).toBe(r.d2);
      expect(calculateTieredItemRentalCost(r, 5)).toBe(r.d5);
    }

    // Hemat Tenda 4 Orang selama 5 hari (normal 225.000, bertingkat 130.000 -> hemat 95.000)
    expect(calculateTieredItemSavings(pdfRates[0], 5, 1)).toBe(95000);
    // Fallback tarif flat jika harga_hari_2 & harga_hari_3_dst null
    expect(calculateTieredItemRentalCost({ harga_per_hari: 20000, harga_hari_2: null, harga_hari_3_dst: null }, 5)).toBe(100000);
  });

  it('menghitung denda keterlambatan 50% dari harga sewa harian per hari keterlambatan', () => {
    const lateDays = calculateLateDays('2026-11-10', '2026-11-13');
    expect(lateDays).toBe(3);

    const items = [
      { harga_per_hari: 60000, qty: 1 },
      { harga_per_hari: 20000, qty: 2 },
    ];
    // Total harian = 100.000. Denda 50%/hari = 50.000/hari. 3 hari = 150.000
    const denda = calculateLateFee(items, lateDays, 50);
    expect(denda).toBe(150000);
  });

  it('menghitung total invoice, sisa tagihan, status pembayaran, dan resolusi deposit', () => {
    const summary1 = calculateInvoiceSummary({
      subtotal: 200000,
      biaya_antar: 25000,
      diskon: 15000,
      deposit: 40000,
      denda: 0,
      biaya_kerusakan: 0,
      total_dibayar: 100000,
    });
    expect(summary1.total).toBe(250000);
    expect(summary1.sisa_tagihan).toBe(150000);
    expect(summary1.status_pembayaran).toBe('DIBAYAR_SEBAGIAN');

    const summaryLunas = calculateInvoiceSummary({
      subtotal: 200000,
      deposit: 40000,
      total_dibayar: 240000,
    });
    expect(summaryLunas.sisa_tagihan).toBe(0);
    expect(summaryLunas.status_pembayaran).toBe('LUNAS');

    const depCut = calculateDepositResolution(50000, 35000);
    expect(depCut.status_deposit).toBe('DIPOTONG');
    expect(depCut.potongan_deposit).toBe(35000);
    expect(depCut.deposit_dikembalikan).toBe(15000);
    expect(depCut.tagihan_tambahan_bersih).toBe(0);
  });
});

describe('2. Deteksi Bentrok Tanggal & Perhitungan Stok per Tanggal', () => {
  it('mendeteksi irisan rentang tanggal secara akurat', () => {
    expect(isDateRangeOverlapping('2026-11-10', '2026-11-14', '2026-11-12', '2026-11-16')).toBe(
      true
    );
    expect(isDateRangeOverlapping('2026-11-10', '2026-11-12', '2026-11-12', '2026-11-15')).toBe(
      true
    );
    expect(isDateRangeOverlapping('2026-11-10', '2026-11-12', '2026-11-13', '2026-11-15')).toBe(
      false
    );
  });

  it('hanya mengunci stok untuk pesanan berstatus DIKONFIRMASI atau SEDANG_DISEWA', () => {
    const reservations = [
      {
        order_id: 1,
        status: 'MENUNGGU_KONFIRMASI',
        tanggal_ambil: '2026-11-20',
        tanggal_kembali: '2026-11-22',
        qty: 2,
      },
      {
        order_id: 2,
        status: 'DIKONFIRMASI',
        tanggal_ambil: '2026-11-20',
        tanggal_kembali: '2026-11-23',
        qty: 2,
      },
      {
        order_id: 3,
        status: 'SEDANG_DISEWA',
        tanggal_ambil: '2026-11-19',
        tanggal_kembali: '2026-11-21',
        qty: 1,
      },
      {
        order_id: 4,
        status: 'SELESAI',
        tanggal_ambil: '2026-11-20',
        tanggal_kembali: '2026-11-22',
        qty: 2,
      },
    ];

    const available = calculateAvailableStockForDates(
      5,
      'Baik',
      true,
      '2026-11-20',
      '2026-11-22',
      reservations
    );
    expect(available).toBe(2);
  });
});

describe('3. Aturan Transisi Status Pesanan & Deteksi Terlambat Otomatis', () => {
  it('mengizinkan transisi yang valid dan menolak transisi ilegal', () => {
    expect(canTransitionOrderStatus('MENUNGGU_KONFIRMASI', 'DIKONFIRMASI')).toBe(true);
    expect(canTransitionOrderStatus('MENUNGGU_KONFIRMASI', 'DITOLAK')).toBe(true);
    expect(canTransitionOrderStatus('MENUNGGU_KONFIRMASI', 'SELESAI')).toBe(false);

    expect(canTransitionOrderStatus('DIKONFIRMASI', 'SEDANG_DISEWA')).toBe(true);
    expect(canTransitionOrderStatus('DIKONFIRMASI', 'DIBATALKAN')).toBe(true);
    expect(canTransitionOrderStatus('DIKONFIRMASI', 'DITOLAK')).toBe(false);

    expect(canTransitionOrderStatus('SEDANG_DISEWA', 'SELESAI')).toBe(true);
    expect(canTransitionOrderStatus('TERLAMBAT', 'SELESAI')).toBe(true);
    expect(canTransitionOrderStatus('SELESAI', 'SEDANG_DISEWA')).toBe(false);
    expect(canTransitionOrderStatus('DITOLAK', 'DIKONFIRMASI')).toBe(false);
  });

  it('menghitung status efektif TERLAMBAT otomatis jika tanggal kembali sudah lewat', () => {
    expect(getEffectiveOrderStatus('SEDANG_DISEWA', '2026-11-10', '2026-11-14')).toBe('TERLAMBAT');
    expect(getEffectiveOrderStatus('SEDANG_DISEWA', '2026-11-14', '2026-11-14')).toBe(
      'SEDANG_DISEWA'
    );
    expect(getEffectiveOrderStatus('SELESAI', '2026-11-10', '2026-11-14')).toBe('SELESAI');
  });
});

describe('4. Penomoran Invoice Berurutan & Reset per Bulan', () => {
  it('menghasilkan format INV-YYYYMM-0001 dan mereset urutan pada bulan baru', () => {
    const existing = ['INV-202611-0001', 'INV-202611-0002', 'INV-202610-0019'];
    expect(formatInvoiceNumber('2026-11-14', existing, 'INV')).toBe('INV-202611-0003');
    expect(formatInvoiceNumber('2026-12-01', existing, 'INV')).toBe('INV-202612-0001');
  });
});

describe('5. Integrasi Server: Anti-Double-Booking Konkuren, End-to-End Siklus Sewa, & Proteksi Role', () => {
  let adminToken = '';
  let petugasToken = '';

  beforeAll(async () => {
    await runSeed();
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@adventuretimecamp.id' },
    });
    const petugas = await prisma.user.findUniqueOrThrow({
      where: { email: 'petugas@adventuretimecamp.id' },
    });
    adminToken = signToken({
      id: admin.id,
      nama: admin.nama,
      email: admin.email,
      role: 'admin',
    });
    petugasToken = signToken({
      id: petugas.id,
      nama: petugas.nama,
      email: petugas.email,
      role: 'petugas',
    });
  });

  it('mencegah double booking saat dua admin menekan Konfirmasi hampir bersamaan pada tanggal yang beririsan', async () => {
    const daypack = await prisma.item.findFirstOrThrow({
      where: { nama: 'Daypack 25 Liter' },
    });

    const resOrderA = await request(app)
      .post('/api/orders')
      .send({
        nama: 'Pelanggan Uji Konkuren A',
        whatsapp: '081299990001',
        tanggal_ambil: '2026-12-10',
        tanggal_kembali: '2026-12-12',
        metode_penerimaan: 'AMBIL_DI_TOKO',
        items: [{ item_id: daypack.id, qty: 2 }],
      });
    expect(resOrderA.status).toBe(201);

    const resOrderB = await request(app)
      .post('/api/orders')
      .send({
        nama: 'Pelanggan Uji Konkuren B',
        whatsapp: '081299990002',
        tanggal_ambil: '2026-12-11',
        tanggal_kembali: '2026-12-13',
        metode_penerimaan: 'AMBIL_DI_TOKO',
        items: [{ item_id: daypack.id, qty: 2 }],
      });
    expect(resOrderB.status).toBe(201);

    const idA = resOrderA.body.order.id;
    const idB = resOrderB.body.order.id;

    const [confirmA, confirmB] = await Promise.all([
      request(app)
        .post(`/api/admin/orders/${idA}/confirm`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ catatan: 'Konfirmasi simultan A' }),
      request(app)
        .post(`/api/admin/orders/${idB}/confirm`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ catatan: 'Konfirmasi simultan B' }),
    ]);

    const statuses = [confirmA.status, confirmB.status].sort();
    expect(statuses).toEqual([200, 409]);
  });

  it('menjalankan alur lengkap: Checkout -> Cek Pesanan -> Konfirmasi -> Buat Invoice -> Bayar -> Ambil -> Kembali Terlambat + Denda', async () => {
    const kompor = await prisma.item.findFirstOrThrow({
      where: { nama: 'Kompor Portable + Gas' },
    });

    // 1. Pelanggan checkout
    const createRes = await request(app)
      .post('/api/orders')
      .send({
        nama: 'Gilang Ramadhan',
        whatsapp: '081388887777',
        tanggal_ambil: '2026-12-20',
        tanggal_kembali: '2026-12-22',
        metode_penerimaan: 'AMBIL_DI_TOKO',
        items: [{ item_id: kompor.id, qty: 1 }],
      });
    expect(createRes.status).toBe(201);
    const ord = createRes.body.order;
    expect(ord.subtotal).toBe(25000); // Hari ke-1 15.000 + Hari ke-2 10.000
    expect(ord.deposit).toBe(5000); // 20% dari 25.000

    // 2. Pelanggan cek pesanan
    const checkRes = await request(app).get(
      `/api/orders/check?kode=${ord.kode}&whatsapp=081388887777`
    );
    expect(checkRes.status).toBe(200);
    expect(checkRes.body.order.status).toBe('MENUNGGU_KONFIRMASI');

    // 3. Admin konfirmasi pesanan
    const confRes = await request(app)
      .post(`/api/admin/orders/${ord.id}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ catatan: 'Siap diambil' });
    expect(confRes.status).toBe(200);

    // 4. Admin buat invoice utama
    const invRes = await request(app)
      .post(`/api/admin/orders/${ord.id}/invoices`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ jenis: 'UTAMA', biaya_antar: 0, diskon: 0 });
    expect(invRes.status).toBe(201);
    const inv = invRes.body.invoice;
    expect(inv.total).toBe(30000);

    // 5. Pelanggan buka halaman publik invoice dengan token
    const pubInv = await request(app).get(
      `/api/public/invoices/${inv.nomor}?token=${inv.token_publik}`
    );
    expect(pubInv.status).toBe(200);
    expect(pubInv.body.invoice.nomor).toBe(inv.nomor);

    // 6. Petugas tandai diambil -> SEDANG_DISEWA
    const pickRes = await request(app)
      .post(`/api/admin/orders/${ord.id}/pickup`)
      .set('Authorization', `Bearer ${petugasToken}`)
      .send({ catatan: 'Diambil oleh Gilang' });
    expect(pickRes.status).toBe(200);

    // 7. Petugas proses pengembalian terlambat 1 hari (2026-12-23)
    const retRes = await request(app)
      .post(`/api/admin/orders/${ord.id}/return`)
      .set('Authorization', `Bearer ${petugasToken}`)
      .send({
        tanggal_kembali_aktual: '2026-12-23',
        items: [
          {
            item_id: kompor.id,
            qty: 1,
            kondisi: 'BAIK',
            catatan: 'Bersih',
            biaya_kerusakan: 0,
          },
        ],
      });
    expect(retRes.status).toBe(200);
    // Denda 1 hari = 50% x 15.000 = 7.500
    expect(retRes.body.denda).toBe(7500);
    expect(retRes.body.order.status).toBe('SELESAI');
    expect(retRes.body.additional_invoice).toBeTruthy();

    // Kembalikan database ke kondisi seed awal agar siap dipakai di browser
    await runSeed();
  });

  it('menolak akses petugas ke endpoint khusus admin (403 Forbidden)', async () => {
    const resItems = await request(app)
      .get('/api/admin/items')
      .set('Authorization', `Bearer ${petugasToken}`);
    expect(resItems.status).toBe(403);

    const resSettings = await request(app)
      .put('/api/admin/settings')
      .set('Authorization', `Bearer ${petugasToken}`)
      .send({ nama_usaha: 'Ubah Ilegal' });
    expect(resSettings.status).toBe(403);

    const resInvoices = await request(app)
      .get('/api/admin/invoices')
      .set('Authorization', `Bearer ${petugasToken}`);
    expect(resInvoices.status).toBe(403);
  });

  it('memulihkan item_id kedaluwarsa berdasarkan nama saat checkout dan menjaga ID seed tetap deterministik', async () => {
    const carrier = await prisma.item.findFirstOrThrow({
      where: { nama: 'Carrier 60 Liter' },
    });
    expect(carrier.id).toBeLessThanOrEqual(12);

    const res = await request(app)
      .post('/api/orders')
      .send({
        nama: 'Taufik Hidayat',
        whatsapp: '0888876667789',
        tanggal_ambil: '2026-12-25',
        tanggal_kembali: '2026-12-28',
        metode_penerimaan: 'AMBIL_DI_TOKO',
        jenis_jaminan: 'KTP Asli',
        items: [{ item_id: 100, qty: 1, nama: 'Carrier 60 Liter' }],
      });
    expect(res.status).toBe(201);
    expect(res.body.order.order_items[0].item_id).toBe(carrier.id);

    await runSeed();
  });

  it('mewajibkan alamat pengantaran saat Antar ke Lokasi, wajib persetujuan S&K, dan menyimpan pembayaran QRIS', async () => {
    const tenda = await prisma.item.findFirstOrThrow({
      where: { nama: 'Tenda Dome 2 Orang' },
    });

    // 1. Gagal jika ANTAR_KE_LOKASI tanpa alamat pengantaran
    const missingAddr = await request(app)
      .post('/api/orders')
      .send({
        nama: 'Rina Kusuma',
        whatsapp: '081234500111',
        tanggal_ambil: '2026-12-26',
        tanggal_kembali: '2026-12-28',
        metode_penerimaan: 'ANTAR_KE_LOKASI',
        alamat_pengantaran: '',
        setuju_sk: true,
        opsi_pembayaran: 'QRIS',
        items: [{ item_id: tenda.id, qty: 1 }],
      });
    expect(missingAddr.status).toBe(400);

    // 2. Gagal jika setuju_sk bernilai false
    const missingSk = await request(app)
      .post('/api/orders')
      .send({
        nama: 'Rina Kusuma',
        whatsapp: '081234500111',
        tanggal_ambil: '2026-12-26',
        tanggal_kembali: '2026-12-28',
        metode_penerimaan: 'AMBIL_DI_TOKO',
        setuju_sk: false,
        opsi_pembayaran: 'QRIS',
        items: [{ item_id: tenda.id, qty: 1 }],
      });
    expect(missingSk.status).toBe(400);

    // 3. Sukses dengan ANTAR_KE_LOKASI, alamat pengantaran lengkap, setuju_sk true, dan metode QRIS
    const okRes = await request(app)
      .post('/api/orders')
      .send({
        nama: 'Rina Kusuma',
        whatsapp: '081234500111',
        tanggal_ambil: '2026-12-26',
        tanggal_kembali: '2026-12-28',
        metode_penerimaan: 'ANTAR_KE_LOKASI',
        alamat_pengantaran: 'Jl. Ijen No. 25, Klojen, Kota Malang',
        jenis_jaminan: 'KTP Asli',
        setuju_sk: true,
        opsi_pembayaran: 'QRIS',
        bukti_pembayaran: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        items: [{ item_id: tenda.id, qty: 1 }],
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.order.metode_penerimaan).toBe('ANTAR_KE_LOKASI');
    expect(okRes.body.order.alamat_pengantaran).toBe('Jl. Ijen No. 25, Klojen, Kota Malang');
    expect(okRes.body.order.setuju_sk).toBe(true);
    expect(okRes.body.order.opsi_pembayaran).toBe('QRIS');
    expect(okRes.body.order.invoices[0].payments[0].metode).toBe('QRIS');

    await runSeed();
  });

  it('mendukung CRUD gambar barang dan kategori kustom admin', async () => {
    // 1. Tambah kategori kustom
    const catCreate = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nama: 'Sepatu & Trekking' });
    expect(catCreate.status).toBe(201);
    const catId = catCreate.body.category.id;

    // 2. Tambah alat dengan gambar Data URL dan kategori kustom tersebut
    const sampleImg =
      'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8U';
    const itemCreate = await request(app)
      .post('/api/admin/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nama: 'Trekking Pole Carbon',
        kategori: 'Sepatu & Trekking',
        harga_per_hari: 18000,
        stok_total: 4,
        kondisi: 'Baik',
        deskripsi: 'Tongkat pendakian ringan bahan karbon.',
        foto_url: sampleImg,
        aktif: true,
      });
    expect(itemCreate.status).toBe(201);
    expect(itemCreate.body.item.foto_url).toBe(sampleImg);
    const createdItemId = itemCreate.body.item.id;

    // 3. Ubah nama kategori kustom dan pastikan alat ikut terbarui
    const catRename = await request(app)
      .put(`/api/admin/categories/${catId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nama: 'Perlengkapan Trekking' });
    expect(catRename.status).toBe(200);
    expect(catRename.body.category.nama).toBe('Perlengkapan Trekking');

    const adminItemsAfterRename = await request(app)
      .get('/api/admin/items')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminItemsAfterRename.status).toBe(200);
    const updatedItem = adminItemsAfterRename.body.items.find((i: any) => i.id === createdItemId);
    expect(updatedItem.kategori).toBe('Perlengkapan Trekking');
    expect(adminItemsAfterRename.body.categories.some((c: any) => c.nama === 'Perlengkapan Trekking')).toBe(true);

    // 4. Ubah dan hapus gambar alat (foto_url = '')
    const clearImgRes = await request(app)
      .put(`/api/admin/items/${createdItemId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ foto_url: '' });
    expect(clearImgRes.status).toBe(200);
    expect(clearImgRes.body.item.foto_url).toBe('');

    // 5. Hapus alat lalu hapus kategori kustom
    const delItemRes = await request(app)
      .delete(`/api/admin/items/${createdItemId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delItemRes.status).toBe(200);

    const delCatRes = await request(app)
      .delete(`/api/admin/categories/${catId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delCatRes.status).toBe(200);

    await runSeed();
  });

  it('menerapkan tarif diskon bertingkat pada checkout 5 hari dan CRUD tarif bertingkat admin', async () => {
    const tenda4 = await prisma.item.findFirstOrThrow({
      where: { nama: 'Tenda Family 4 Orang' },
    });
    expect(tenda4.harga_per_hari).toBe(45000);
    expect(tenda4.harga_hari_2).toBe(25000);
    expect(tenda4.harga_hari_3_dst).toBe(20000);

    // Simulasi 5 hari: 45.000 + 25.000 + (3 x 20.000) = 130.000
    const resOrder = await request(app)
      .post('/api/orders')
      .send({
        nama: 'Budi Santoso',
        whatsapp: '081234569999',
        tanggal_ambil: '2026-12-20',
        tanggal_kembali: '2026-12-25',
        metode_penerimaan: 'AMBIL_DI_TOKO',
        jenis_jaminan: 'KTP Asli',
        setuju_sk: true,
        items: [{ item_id: tenda4.id, qty: 1 }],
      });
    expect(resOrder.status).toBe(201);
    expect(resOrder.body.order.durasi_hari).toBe(5);
    expect(resOrder.body.order.subtotal).toBe(130000);
    expect(resOrder.body.order.deposit).toBe(26000);
    expect(resOrder.body.order.invoices[0].invoice_items[0].jumlah).toBe(130000);

    // Admin buat alat dengan tarif bertingkat lalu kosongkan kembali ke tarif flat
    const createRes = await request(app)
      .post('/api/admin/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nama: 'Tenda Ultralight 1P',
        kategori: 'Tenda',
        harga_per_hari: 40000,
        harga_hari_2: 22000,
        harga_hari_3_dst: 18000,
        stok_total: 3,
        kondisi: 'Baik',
        deskripsi: 'Tenda ringan untuk solo hiking.',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.item.harga_hari_2).toBe(22000);
    expect(createRes.body.item.harga_hari_3_dst).toBe(18000);

    const clearTierRes = await request(app)
      .put(`/api/admin/items/${createRes.body.item.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ harga_hari_2: null, harga_hari_3_dst: null });
    expect(clearTierRes.status).toBe(200);
    expect(clearTierRes.body.item.harga_hari_2).toBeNull();
    expect(clearTierRes.body.item.harga_hari_3_dst).toBeNull();

    await runSeed();
  });
});
