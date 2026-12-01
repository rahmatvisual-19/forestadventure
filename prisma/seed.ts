import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { addDaysToDateString, getTodayDateString } from '../src/shared/businessRules';
import { runMarketplaceSeed } from './seedMarketplace';

const prisma = new PrismaClient();

export async function runSeed() {
  console.log('Memulai pengisian data awal (seed) Adventure Time Camp...');

  // Bersihkan tabel marketplace terlebih dahulu sebelum tabel users
  await prisma.mpFavorite.deleteMany();
  await prisma.mpReview.deleteMany();
  await prisma.mpPayment.deleteMany();
  await prisma.mpOrderItem.deleteMany();
  await prisma.mpOrder.deleteMany();
  await prisma.mpCartItem.deleteMany();
  await prisma.mpProductImage.deleteMany();
  await prisma.mpProduct.deleteMany();
  await prisma.mpAddress.deleteMany();
  await prisma.mpCategory.deleteMany();

  // Bersihkan tabel dengan urutan ketergantungan
  await prisma.payment.deleteMany();
  await prisma.invoiceItem.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.return.deleteMany();
  await prisma.orderLog.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.item.deleteMany();
  await prisma.category.deleteMany();
  await prisma.user.deleteMany();
  await prisma.setting.deleteMany();

  // 1. Akun pengguna (Admin & Petugas)
  const adminPasswordHash = await bcrypt.hash('AdminCamp2026!', 10);
  const petugasPasswordHash = await bcrypt.hash('PetugasCamp2026!', 10);

  const adminUser = await prisma.user.create({
    data: {
      nama: 'Raka Pratama (Admin)',
      email: 'admin@adventuretimecamp.id',
      password_hash: adminPasswordHash,
      role: 'admin',
      aktif: true,
    },
  });

  const petugasUser = await prisma.user.create({
    data: {
      nama: 'Dimas Saputra (Petugas)',
      email: 'petugas@adventuretimecamp.id',
      password_hash: petugasPasswordHash,
      role: 'petugas',
      aktif: true,
    },
  });

  // 2. Pengaturan Usaha & Template WhatsApp
  const defaultSettings: Array<{ kunci: string; nilai: string }> = [
    { kunci: 'nama_usaha', nilai: 'Adventure Time Camp' },
    { kunci: 'alamat_usaha', nilai: 'Jl. Raya Punten No. 48, Kota Batu, Jawa Timur 65312' },
    { kunci: 'kontak_wa', nilai: '6282184668503' },
    { kunci: 'email_usaha', nilai: 'halo@adventuretimecamp.id' },
    { kunci: 'logo_teks', nilai: 'ADVENTURE TIME CAMP' },
    {
      kunci: 'info_rekening',
      nilai: 'BCA 8160-4421-99 a.n. Adventure Time Camp / Bayar Tunai di Basecamp saat pengambilan',
    },
    {
      kunci: 'syarat_sewa',
      nilai:
        '1. Penyewa wajib meninggalkan 1 identitas asli (KTP/SIM/Kartu Pelajar) yang masih berlaku saat pengambilan alat.\n2. Deposit sebesar 20% dibayarkan saat pengambilan dan dikembalikan penuh saat seluruh alat kembali tepat waktu dalam kondisi baik.\n3. Keterlambatan pengembalian dikenakan denda 50% dari harga sewa harian per hari keterlambatan.\n4. Kerusakan atau kehilangan alat menjadi tanggung jawab penyewa sesuai biaya perbaikan atau penggantian unit.',
    },
    { kunci: 'persentase_deposit', nilai: '20' },
    { kunci: 'persentase_denda', nilai: '50' },
    { kunci: 'prefix_pesanan', nilai: 'ATC' },
    { kunci: 'prefix_invoice', nilai: 'INV' },
    {
      kunci: 'wa_template_dikonfirmasi',
      nilai:
        'Halo {nama}, pesanan sewa alat camping Anda di Adventure Time Camp dengan kode *{kode}* telah *DIKONFIRMASI*. Jadwal ambil: {tanggal_ambil}. Total tagihan + deposit: {total}. Silakan tunjukkan kode pesanan saat pengambilan alat.',
    },
    {
      kunci: 'wa_template_ditolak',
      nilai:
        'Halo {nama}, pesanan Anda dengan kode *{kode}* untuk tanggal ambil {tanggal_ambil} belum dapat kami proses karena: {alasan}. Silakan pilih tanggal atau alat lain melalui katalog kami.',
    },
    {
      kunci: 'wa_template_pengingat_ambil',
      nilai:
        'Halo {nama}, mengingatkan jadwal pengambilan alat camping pesanan *{kode}* besok pada tanggal {tanggal_ambil}. Jangan lupa membawa identitas asli (KTP/SIM) dan menyiapkan pembayaran sebesar {total}.',
    },
    {
      kunci: 'wa_template_pengingat_kembali',
      nilai:
        'Halo {nama}, mengingatkan jadwal pengembalian alat camping untuk pesanan *{kode}* hari ini ({tanggal_kembali}) maksimal pukul 20.00 WIB agar deposit dapat dikembalikan penuh tanpa denda keterlambatan.',
    },
    {
      kunci: 'wa_template_invoice',
      nilai:
        'Halo {nama}, berikut rincian tagihan untuk pesanan *{kode}* sebesar {total}. Anda dapat melihat dan mengunduh invoice resmi melalui tautan berikut: {link_invoice}',
    },
  ];

  for (const s of defaultSettings) {
    await prisma.setting.create({ data: s });
  }

  // 2b. Kategori Default Inventaris
  const defaultCategories = ['Tenda', 'Tas', 'Tidur', 'Masak', 'Cahaya', 'Aksesori'];
  for (let i = 0; i < defaultCategories.length; i++) {
    await prisma.category.create({
      data: {
        nama: defaultCategories[i],
        urutan: i + 1,
      },
    });
  }

  // 3. 12 Alat Contoh
  // 3. 12 Alat Contoh (dengan skema harga berjenjang / tiered pricing sesuai daftar tarif)
  const itemsData = [
    {
      nama: 'Tenda Dome 2 Orang',
      kategori: 'Tenda',
      harga_per_hari: 35000,
      harga_hari_2: 20000,
      harga_hari_3_dst: 15000,
      stok_total: 6,
      kondisi: 'Baik',
      deskripsi: 'Tenda double layer tahan hujan dengan frame fiber kokoh, kapasitas 2 orang dewasa.',
      foto_url: 'tenda-dome-2',
      aktif: true,
    },
    {
      nama: 'Tenda Family 4 Orang',
      kategori: 'Tenda',
      harga_per_hari: 45000,
      harga_hari_2: 25000,
      harga_hari_3_dst: 20000,
      stok_total: 3,
      kondisi: 'Baik',
      deskripsi: 'Tenda kapasitas 4-5 orang dengan teras depan luas untuk menyimpan logistik dan sepatu.',
      foto_url: 'tenda-family-4',
      aktif: true,
    },
    {
      nama: 'Flysheet 3x4 m',
      kategori: 'Tenda',
      harga_per_hari: 15000,
      harga_hari_2: 10000,
      harga_hari_3_dst: 7000,
      stok_total: 5,
      kondisi: 'Baik',
      deskripsi: 'Pelindung tambahan tahan air ukuran 3x4 meter lengkap dengan 12 loop pengikat.',
      foto_url: 'flysheet-3x4',
      aktif: true,
    },
    {
      nama: 'Carrier 60 Liter',
      kategori: 'Tas',
      harga_per_hari: 30000,
      harga_hari_2: 20000,
      harga_hari_3_dst: 15000,
      stok_total: 8,
      kondisi: 'Baik',
      deskripsi: 'Tas gunung 60L dengan backsystem empuk, sabuk pinggang tebal, dan raincover bawaan.',
      foto_url: 'carrier-60l',
      aktif: true,
    },
    {
      nama: 'Daypack 25 Liter',
      kategori: 'Tas',
      harga_per_hari: 15000,
      harga_hari_2: 10000,
      harga_hari_3_dst: 7000,
      stok_total: 2,
      kondisi: 'Baik',
      deskripsi: 'Tas ransel ringkas 25L cocok untuk summit attack atau pendakian singkat 1 malam.',
      foto_url: 'daypack-25l',
      aktif: true,
    },
    {
      nama: 'Sleeping Bag Polar',
      kategori: 'Tidur',
      harga_per_hari: 15000,
      harga_hari_2: 10000,
      harga_hari_3_dst: 7000,
      stok_total: 10,
      kondisi: 'Baik',
      deskripsi: 'Kantong tidur model tikar dengan lapisan dalam polar hangat, nyaman untuk suhu 10-15°C.',
      foto_url: 'sleeping-bag-polar',
      aktif: true,
    },
    {
      nama: 'Matras Gulung',
      kategori: 'Tidur',
      harga_per_hari: 5000,
      harga_hari_2: 3000,
      harga_hari_3_dst: 2000,
      stok_total: 12,
      kondisi: 'Baik',
      deskripsi: 'Matras spons karet anti-slip tebal 4 mm untuk insulasi dingin dari tanah.',
      foto_url: 'matras-gulung',
      aktif: true,
    },
    {
      nama: 'Kompor Portable + Gas',
      kategori: 'Masak',
      harga_per_hari: 15000,
      harga_hari_2: 10000,
      harga_hari_3_dst: 7000,
      stok_total: 4,
      kondisi: 'Baik',
      deskripsi: 'Kompor lipat windproof dengan pemantik piezo, sudah termasuk 1 kaleng gas hi-cook.',
      foto_url: 'kompor-portable',
      aktif: true,
    },
    {
      nama: 'Nesting Set',
      kategori: 'Masak',
      harga_per_hari: 15000,
      harga_hari_2: 10000,
      harga_hari_3_dst: 7000,
      stok_total: 6,
      kondisi: 'Baik',
      deskripsi: 'Satu set panci dan penggorengan aluminium anodize ringan untuk memasak 2-4 porsi.',
      foto_url: 'nesting-set',
      aktif: true,
    },
    {
      nama: 'Headlamp 300 Lumen',
      kategori: 'Cahaya',
      harga_per_hari: 10000,
      harga_hari_2: 6000,
      harga_hari_3_dst: 5000,
      stok_total: 0,
      kondisi: 'Baik',
      deskripsi: 'Senter kepala tahan cipratan air 3 mode terang dengan baterai isi ulang penuh.',
      foto_url: 'headlamp-300',
      aktif: true,
    },
    {
      nama: 'Lampu Tenda LED',
      kategori: 'Cahaya',
      harga_per_hari: 8000,
      harga_hari_2: 5000,
      harga_hari_3_dst: 4000,
      stok_total: 7,
      kondisi: 'Baik',
      deskripsi: 'Lentera gantung LED cahaya hangat hemat daya untuk penerangan di dalam tenda.',
      foto_url: 'lampu-tenda-led',
      aktif: true,
    },
    {
      nama: 'Kursi Lipat',
      kategori: 'Aksesori',
      harga_per_hari: 10000,
      harga_hari_2: 6000,
      harga_hari_3_dst: 5000,
      stok_total: 5,
      kondisi: 'Baik',
      deskripsi: 'Kursi camping lipat rangka baja ringan lengkap dengan sarung jinjing.',
      foto_url: 'kursi-lipat',
      aktif: true,
    },
  ];

  try {
    await prisma.$executeRawUnsafe("DELETE FROM sqlite_sequence WHERE name = 'items';");
  } catch {
    // Abaikan jika bukan SQLite atau tabel sqlite_sequence belum ada
  }

  const createdItems = [];
  for (let idx = 0; idx < itemsData.length; idx++) {
    const item = itemsData[idx];
    const created = await prisma.item.create({
      data: {
        id: idx + 1,
        ...item,
      },
    });
    createdItems.push(created);
  }

  const [
    tendaDome,
    tendaFamily,
    flysheet,
    carrier60,
    daypack25,
    sleepingBag,
    matras,
    kompor,
    nesting,
    _headlamp,
    lampuTenda,
    kursiLipat,
  ] = createdItems;

  // 4. Data Pelanggan
  const customers = await Promise.all([
    prisma.customer.create({
      data: {
        nama: 'Bima Arya Nugraha',
        whatsapp: '081234560001',
        catatan_internal: 'Pelanggan tetap mahasiswa UB, selalu mengembalikan alat bersih.',
      },
    }),
    prisma.customer.create({
      data: {
        nama: 'Nadia Kusuma Wardhani',
        whatsapp: '081234560002',
        catatan_internal: 'Rombongan keluarga ke Coban Talun.',
      },
    }),
    prisma.customer.create({
      data: {
        nama: 'Fajar Setyawan',
        whatsapp: '081234560003',
        catatan_internal: 'Pendakian Gunung Buthak.',
      },
    }),
    prisma.customer.create({
      data: {
        nama: 'Rizky Maulana',
        whatsapp: '081234560004',
        catatan_internal: 'Pernah terlambat 1 hari karena cuaca buruk di jalur turun.',
      },
    }),
    prisma.customer.create({
      data: {
        nama: 'Siti Rahmawati',
        whatsapp: '081234560005',
        catatan_internal: 'Sewa alat untuk kemah komunitas fotografi.',
      },
    }),
    prisma.customer.create({
      data: {
        nama: 'Hendra Wijaya',
        whatsapp: '081234560006',
        catatan_internal: '',
      },
    }),
  ]);

  const today = getTodayDateString();
  const yearMonth = today.slice(0, 7).replace('-', '');
  const threeHoursAgo = new Date(Date.now() - 3.5 * 60 * 60 * 1000);

  // 5. Enam Pesanan Contoh dengan Status Berbeda
  // Pesanan 1: MENUNGGU_KONFIRMASI (dibuat > 3 jam lalu agar muncul badge >2 jam di Dashboard)
  const order1 = await prisma.order.create({
    data: {
      kode: 'ATC-10001',
      customer_id: customers[0].id,
      tanggal_ambil: addDaysToDateString(today, 1),
      tanggal_kembali: addDaysToDateString(today, 3),
      durasi_hari: 2,
      subtotal: (35000 * 1 + 15000 * 2 + 8000 * 2) * 2, // 81.000 * 2 = 162.000
      deposit: 32000, // 20% dari 162.000 = 32.400 -> 32.000
      status: 'MENUNGGU_KONFIRMASI',
      metode_penerimaan: 'AMBIL_DI_TOKO',
      catatan: 'Rencana ambil jam 09.00 pagi sebelum berangkat ke Ranu Kumbolo.',
      dibuat_pada: threeHoursAgo,
      order_items: {
        create: [
          { item_id: tendaDome.id, qty: 1, harga_satuan: 35000 },
          { item_id: sleepingBag.id, qty: 2, harga_satuan: 15000 },
          { item_id: matras.id, qty: 2, harga_satuan: 8000 },
        ],
      },
      order_logs: {
        create: [
          {
            aksi: 'Pesanan dibuat oleh pelanggan melalui katalog online',
            dari_status: null,
            ke_status: 'MENUNGGU_KONFIRMASI',
            catatan: 'Menunggu konfirmasi ketersediaan dari admin.',
            waktu: threeHoursAgo,
          },
        ],
      },
    },
  });

  // Pesanan 2: DIKONFIRMASI (Pengambilan HARI INI, punya Invoice DIBAYAR_SEBAGIAN)
  const order2 = await prisma.order.create({
    data: {
      kode: 'ATC-10002',
      customer_id: customers[1].id,
      tanggal_ambil: today,
      tanggal_kembali: addDaysToDateString(today, 2),
      durasi_hari: 2,
      subtotal: (60000 * 1 + 20000 * 1 + 10000 * 2) * 2, // 100.000 * 2 = 200.000
      deposit: 40000,
      status: 'DIKONFIRMASI',
      metode_penerimaan: 'AMBIL_DI_TOKO',
      catatan: 'Mohon disiapkan pasak cadangan.',
      direspons_oleh: adminUser.id,
      direspons_pada: new Date(Date.now() - 12 * 60 * 60 * 1000),
      dibuat_pada: new Date(Date.now() - 18 * 60 * 60 * 1000),
      order_items: {
        create: [
          { item_id: tendaFamily.id, qty: 1, harga_satuan: 60000 },
          { item_id: kompor.id, qty: 1, harga_satuan: 20000 },
          { item_id: kursiLipat.id, qty: 2, harga_satuan: 10000 },
        ],
      },
      order_logs: {
        create: [
          {
            aksi: 'Pesanan dibuat oleh pelanggan',
            dari_status: null,
            ke_status: 'MENUNGGU_KONFIRMASI',
            waktu: new Date(Date.now() - 18 * 60 * 60 * 1000),
          },
          {
            user_id: adminUser.id,
            aksi: 'Pesanan dikonfirmasi oleh admin',
            dari_status: 'MENUNGGU_KONFIRMASI',
            ke_status: 'DIKONFIRMASI',
            catatan: 'Stok aman dan telah dikunci untuk tanggal sewa.',
            waktu: new Date(Date.now() - 12 * 60 * 60 * 1000),
          },
        ],
      },
    },
  });

  // Invoice untuk Pesanan 2 (Status: DIBAYAR_SEBAGIAN)
  await prisma.invoice.create({
    data: {
      nomor: `INV-${yearMonth}-0001`,
      order_id: order2.id,
      token_publik: 'tok-atc10002-9f8a7b6c5d4e',
      tanggal_terbit: today,
      jatuh_tempo: today,
      subtotal: 200000,
      biaya_antar: 0,
      diskon: 0,
      deposit: 40000,
      denda: 0,
      biaya_kerusakan: 0,
      total: 240000,
      status_pembayaran: 'DIBAYAR_SEBAGIAN',
      status_deposit: 'DITAHAN',
      jenis: 'UTAMA',
      revisi_ke: 0,
      dibuat_oleh: adminUser.id,
      invoice_items: {
        create: [
          {
            deskripsi: 'Tenda Family 4 Orang',
            qty: 1,
            harga_satuan: 60000,
            jumlah_hari: 2,
            jumlah: 120000,
          },
          {
            deskripsi: 'Kompor Portable + Gas',
            qty: 1,
            harga_satuan: 20000,
            jumlah_hari: 2,
            jumlah: 40000,
          },
          {
            deskripsi: 'Kursi Lipat',
            qty: 2,
            harga_satuan: 10000,
            jumlah_hari: 2,
            jumlah: 40000,
          },
        ],
      },
      payments: {
        create: [
          {
            tanggal: today,
            nominal: 100000,
            metode: 'TRANSFER',
            catatan: 'DP via Transfer BCA',
            dicatat_oleh: adminUser.id,
          },
        ],
      },
    },
  });

  // Pesanan 3: SEDANG_DISEWA (Pengembalian HARI INI, punya Invoice LUNAS)
  const order3 = await prisma.order.create({
    data: {
      kode: 'ATC-10003',
      customer_id: customers[2].id,
      tanggal_ambil: addDaysToDateString(today, -2),
      tanggal_kembali: today,
      durasi_hari: 2,
      subtotal: (30000 * 2 + 15000 * 1 + 12000 * 1) * 2, // 87.000 * 2 = 174.000
      deposit: 35000, // 20% dari 174.000 = 34.800 -> 35.000
      status: 'SEDANG_DISEWA',
      metode_penerimaan: 'AMBIL_DI_TOKO',
      catatan: 'Ambil sore sepulang kerja.',
      direspons_oleh: adminUser.id,
      direspons_pada: new Date(Date.now() - 48 * 60 * 60 * 1000),
      dibuat_pada: new Date(Date.now() - 52 * 60 * 60 * 1000),
      order_items: {
        create: [
          { item_id: carrier60.id, qty: 2, harga_satuan: 30000 },
          { item_id: flysheet.id, qty: 1, harga_satuan: 15000 },
          { item_id: nesting.id, qty: 1, harga_satuan: 12000 },
        ],
      },
      order_logs: {
        create: [
          {
            aksi: 'Pesanan dibuat oleh pelanggan',
            dari_status: null,
            ke_status: 'MENUNGGU_KONFIRMASI',
            waktu: new Date(Date.now() - 52 * 60 * 60 * 1000),
          },
          {
            user_id: adminUser.id,
            aksi: 'Pesanan dikonfirmasi',
            dari_status: 'MENUNGGU_KONFIRMASI',
            ke_status: 'DIKONFIRMASI',
            waktu: new Date(Date.now() - 48 * 60 * 60 * 1000),
          },
          {
            user_id: petugasUser.id,
            aksi: 'Alat diserahkan ke pelanggan (Sedang disewa)',
            dari_status: 'DIKONFIRMASI',
            ke_status: 'SEDANG_DISEWA',
            catatan: 'KTP asli diterima oleh petugas Dimas.',
            waktu: new Date(Date.now() - 44 * 60 * 60 * 1000),
          },
        ],
      },
    },
  });

  // Invoice untuk Pesanan 3 (Status: LUNAS)
  await prisma.invoice.create({
    data: {
      nomor: `INV-${yearMonth}-0002`,
      order_id: order3.id,
      token_publik: 'tok-atc10003-1a2b3c4d5e6f',
      tanggal_terbit: addDaysToDateString(today, -2),
      jatuh_tempo: addDaysToDateString(today, -2),
      subtotal: 174000,
      biaya_antar: 0,
      diskon: 0,
      deposit: 35000,
      denda: 0,
      biaya_kerusakan: 0,
      total: 209000,
      status_pembayaran: 'LUNAS',
      status_deposit: 'DITAHAN',
      jenis: 'UTAMA',
      revisi_ke: 0,
      dibuat_oleh: adminUser.id,
      invoice_items: {
        create: [
          {
            deskripsi: 'Carrier 60 Liter',
            qty: 2,
            harga_satuan: 30000,
            jumlah_hari: 2,
            jumlah: 120000,
          },
          {
            deskripsi: 'Flysheet 3x4 m',
            qty: 1,
            harga_satuan: 15000,
            jumlah_hari: 2,
            jumlah: 30000,
          },
          {
            deskripsi: 'Nesting Set',
            qty: 1,
            harga_satuan: 12000,
            jumlah_hari: 2,
            jumlah: 24000,
          },
        ],
      },
      payments: {
        create: [
          {
            tanggal: addDaysToDateString(today, -2),
            nominal: 209000,
            metode: 'TUNAI',
            catatan: 'Lunas tunai saat pengambilan alat di toko',
            dicatat_oleh: adminUser.id,
          },
        ],
      },
    },
  });

  // Pesanan 4: TERLAMBAT (Status DB: SEDANG_DISEWA dengan tanggal_kembali 2 hari yang lalu, Invoice BELUM_DIBAYAR)
  const order4 = await prisma.order.create({
    data: {
      kode: 'ATC-10004',
      customer_id: customers[3].id,
      tanggal_ambil: addDaysToDateString(today, -4),
      tanggal_kembali: addDaysToDateString(today, -2),
      durasi_hari: 2,
      subtotal: (35000 * 1 + 15000 * 1 + 8000 * 1) * 2, // 58.000 * 2 = 116.000
      deposit: 23000,
      status: 'SEDANG_DISEWA',
      metode_penerimaan: 'ANTAR_KE_LOKASI',
      catatan: 'Antar ke pos pendakian Arjuno via Tretes.',
      direspons_oleh: adminUser.id,
      direspons_pada: new Date(Date.now() - 96 * 60 * 60 * 1000),
      dibuat_pada: new Date(Date.now() - 100 * 60 * 60 * 1000),
      order_items: {
        create: [
          { item_id: tendaDome.id, qty: 1, harga_satuan: 35000 },
          { item_id: daypack25.id, qty: 1, harga_satuan: 15000 },
          { item_id: lampuTenda.id, qty: 1, harga_satuan: 8000 },
        ],
      },
      order_logs: {
        create: [
          {
            aksi: 'Pesanan dibuat oleh pelanggan',
            dari_status: null,
            ke_status: 'MENUNGGU_KONFIRMASI',
            waktu: new Date(Date.now() - 100 * 60 * 60 * 1000),
          },
          {
            user_id: adminUser.id,
            aksi: 'Pesanan dikonfirmasi',
            dari_status: 'MENUNGGU_KONFIRMASI',
            ke_status: 'DIKONFIRMASI',
            waktu: new Date(Date.now() - 96 * 60 * 60 * 1000),
          },
          {
            user_id: petugasUser.id,
            aksi: 'Alat diantar dan diserahkan ke pelanggan',
            dari_status: 'DIKONFIRMASI',
            ke_status: 'SEDANG_DISEWA',
            waktu: new Date(Date.now() - 90 * 60 * 60 * 1000),
          },
        ],
      },
    },
  });

  await prisma.invoice.create({
    data: {
      nomor: `INV-${yearMonth}-0003`,
      order_id: order4.id,
      token_publik: 'tok-atc10004-7c8d9e0f1a2b',
      tanggal_terbit: addDaysToDateString(today, -4),
      jatuh_tempo: addDaysToDateString(today, -2),
      subtotal: 116000,
      biaya_antar: 25000,
      diskon: 0,
      deposit: 23000,
      denda: 0,
      biaya_kerusakan: 0,
      total: 164000,
      status_pembayaran: 'BELUM_DIBAYAR',
      status_deposit: 'DITAHAN',
      jenis: 'UTAMA',
      revisi_ke: 0,
      dibuat_oleh: adminUser.id,
      invoice_items: {
        create: [
          {
            deskripsi: 'Tenda Dome 2 Orang',
            qty: 1,
            harga_satuan: 35000,
            jumlah_hari: 2,
            jumlah: 70000,
          },
          {
            deskripsi: 'Daypack 25 Liter',
            qty: 1,
            harga_satuan: 15000,
            jumlah_hari: 2,
            jumlah: 30000,
          },
          {
            deskripsi: 'Lampu Tenda LED',
            qty: 1,
            harga_satuan: 8000,
            jumlah_hari: 2,
            jumlah: 16000,
          },
        ],
      },
    },
  });

  // Pesanan 5: SELESAI (Sudah dikembalikan tepat waktu dan lunas)
  const order5 = await prisma.order.create({
    data: {
      kode: 'ATC-10005',
      customer_id: customers[4].id,
      tanggal_ambil: addDaysToDateString(today, -6),
      tanggal_kembali: addDaysToDateString(today, -4),
      durasi_hari: 2,
      subtotal: (35000 * 2 + 15000 * 4 + 8000 * 4) * 2, // 162.000 * 2 = 324.000
      deposit: 65000,
      status: 'SELESAI',
      metode_penerimaan: 'AMBIL_DI_TOKO',
      catatan: 'Kegiatan kemah fotografi 2 malam.',
      direspons_oleh: adminUser.id,
      direspons_pada: new Date(Date.now() - 140 * 60 * 60 * 1000),
      dibuat_pada: new Date(Date.now() - 144 * 60 * 60 * 1000),
      order_items: {
        create: [
          { item_id: tendaDome.id, qty: 2, harga_satuan: 35000 },
          { item_id: sleepingBag.id, qty: 4, harga_satuan: 15000 },
          { item_id: matras.id, qty: 4, harga_satuan: 8000 },
        ],
      },
      order_logs: {
        create: [
          {
            aksi: 'Pesanan dibuat oleh pelanggan',
            dari_status: null,
            ke_status: 'MENUNGGU_KONFIRMASI',
            waktu: new Date(Date.now() - 144 * 60 * 60 * 1000),
          },
          {
            user_id: adminUser.id,
            aksi: 'Pesanan dikonfirmasi',
            dari_status: 'MENUNGGU_KONFIRMASI',
            ke_status: 'DIKONFIRMASI',
            waktu: new Date(Date.now() - 140 * 60 * 60 * 1000),
          },
          {
            user_id: petugasUser.id,
            aksi: 'Alat diambil pelanggan',
            dari_status: 'DIKONFIRMASI',
            ke_status: 'SEDANG_DISEWA',
            waktu: new Date(Date.now() - 136 * 60 * 60 * 1000),
          },
          {
            user_id: petugasUser.id,
            aksi: 'Alat dikembalikan lengkap dalam kondisi baik',
            dari_status: 'SEDANG_DISEWA',
            ke_status: 'SELESAI',
            catatan: 'Deposit Rp 65.000 dikembalikan penuh kepada pelanggan.',
            waktu: new Date(Date.now() - 92 * 60 * 60 * 1000),
          },
        ],
      },
      returns: {
        create: [
          {
            item_id: tendaDome.id,
            qty: 2,
            tanggal_kembali_aktual: addDaysToDateString(today, -4),
            kondisi: 'BAIK',
            catatan: 'Lengkap dengan pasak dan tali.',
            denda: 0,
            biaya_kerusakan: 0,
          },
          {
            item_id: sleepingBag.id,
            qty: 4,
            tanggal_kembali_aktual: addDaysToDateString(today, -4),
            kondisi: 'BAIK',
            catatan: 'Bersih dan kering.',
            denda: 0,
            biaya_kerusakan: 0,
          },
          {
            item_id: matras.id,
            qty: 4,
            tanggal_kembali_aktual: addDaysToDateString(today, -4),
            kondisi: 'BAIK',
            catatan: 'Lengkap.',
            denda: 0,
            biaya_kerusakan: 0,
          },
        ],
      },
    },
  });

  await prisma.invoice.create({
    data: {
      nomor: `INV-${yearMonth}-0004`,
      order_id: order5.id,
      token_publik: 'tok-atc10005-3e4f5a6b7c8d',
      tanggal_terbit: addDaysToDateString(today, -6),
      jatuh_tempo: addDaysToDateString(today, -6),
      subtotal: 324000,
      biaya_antar: 0,
      diskon: 14000,
      deposit: 65000,
      denda: 0,
      biaya_kerusakan: 0,
      total: 375000,
      status_pembayaran: 'LUNAS',
      status_deposit: 'DIKEMBALIKAN_PENUH',
      jenis: 'UTAMA',
      revisi_ke: 0,
      dibuat_oleh: adminUser.id,
      invoice_items: {
        create: [
          {
            deskripsi: 'Tenda Dome 2 Orang',
            qty: 2,
            harga_satuan: 35000,
            jumlah_hari: 2,
            jumlah: 140000,
          },
          {
            deskripsi: 'Sleeping Bag Polar',
            qty: 4,
            harga_satuan: 15000,
            jumlah_hari: 2,
            jumlah: 120000,
          },
          {
            deskripsi: 'Matras Gulung',
            qty: 4,
            harga_satuan: 8000,
            jumlah_hari: 2,
            jumlah: 64000,
          },
        ],
      },
      payments: {
        create: [
          {
            tanggal: addDaysToDateString(today, -6),
            nominal: 375000,
            metode: 'TRANSFER',
            catatan: 'Lunas via BCA sebelum pengambilan',
            dicatat_oleh: adminUser.id,
          },
        ],
      },
    },
  });

  // Pesanan 6: DITOLAK (dengan alasan penolakan yang tampil di halaman Cek Pesanan)
  await prisma.order.create({
    data: {
      kode: 'ATC-10006',
      customer_id: customers[5].id,
      tanggal_ambil: addDaysToDateString(today, 1),
      tanggal_kembali: addDaysToDateString(today, 3),
      durasi_hari: 2,
      subtotal: 60000 * 3 * 2, // 360.000
      deposit: 72000,
      status: 'DITOLAK',
      alasan_penolakan: 'Stok Tenda Family 4 Orang pada tanggal tersebut sudah dipesan pelanggan lain.',
      metode_penerimaan: 'AMBIL_DI_TOKO',
      catatan: 'Butuh 3 tenda family sekaligus.',
      direspons_oleh: adminUser.id,
      direspons_pada: new Date(Date.now() - 5 * 60 * 60 * 1000),
      dibuat_pada: new Date(Date.now() - 6 * 60 * 60 * 1000),
      order_items: {
        create: [{ item_id: tendaFamily.id, qty: 3, harga_satuan: 60000 }],
      },
      order_logs: {
        create: [
          {
            aksi: 'Pesanan dibuat oleh pelanggan',
            dari_status: null,
            ke_status: 'MENUNGGU_KONFIRMASI',
            waktu: new Date(Date.now() - 6 * 60 * 60 * 1000),
          },
          {
            user_id: adminUser.id,
            aksi: 'Pesanan ditolak oleh admin',
            dari_status: 'MENUNGGU_KONFIRMASI',
            ke_status: 'DITOLAK',
            catatan: 'Stok Tenda Family 4 Orang pada tanggal tersebut sudah dipesan pelanggan lain.',
            waktu: new Date(Date.now() - 5 * 60 * 60 * 1000),
          },
        ],
      },
    },
  });

  console.log('Seed selesai: 12 alat, 2 akun pengguna, 6 pelanggan, 6 pesanan, dan 4 invoice telah dibuat.');
  await runMarketplaceSeed();
}

// Jalankan langsung jika dipanggil dari CLI
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('seed.ts') || process.argv[1].includes('prisma\\seed') || process.argv[1].includes('prisma/seed'));

if (isDirectRun) {
  runSeed()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
