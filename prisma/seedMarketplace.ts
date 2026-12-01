import bcrypt from 'bcryptjs';
import { prisma } from '../src/server/db';

const MP_CATEGORIES = [
  { nama: 'Tenda & Shelter', slug: 'tenda-shelter' },
  { nama: 'Tas & Carrier', slug: 'tas-carrier' },
  { nama: 'Pakaian & Jaket', slug: 'pakaian-jaket' },
  { nama: 'Sepatu & Sandal', slug: 'sepatu-sandal' },
  { nama: 'Alat Masak & Minum', slug: 'alat-masak-minum' },
  { nama: 'Penerangan & Navigasi', slug: 'penerangan-navigasi' },
];

const MP_PRODUCTS_SEED: Array<{
  sellerIndex: 0 | 1;
  catSlug: string;
  nama: string;
  slug: string;
  deskripsi: string;
  harga: number;
  stok: number;
  kondisi: 'BARU' | 'BEKAS';
  lokasi: string;
  terjual: number;
}> = [
  {
    sellerIndex: 0,
    catSlug: 'tenda-shelter',
    nama: 'Tenda Ultralight Naturehike Cloud Up 2',
    slug: 'tenda-ultralight-naturehike-cloud-up-2',
    deskripsi: 'Tenda ultralight kapasitas 2 orang, bobot 1.7 kg, bahan 20D silicone nylon tahan badai dan hujan deras.',
    harga: 1350000,
    stok: 4,
    kondisi: 'BARU',
    lokasi: 'Malang',
    terjual: 14,
  },
  {
    sellerIndex: 0,
    catSlug: 'tenda-shelter',
    nama: 'Tenda Dome Eiger Equator 2P Preloved',
    slug: 'tenda-dome-eiger-equator-2p-preloved',
    deskripsi: 'Baru dipakai 3 kali naik gunung, kondisi 95% mulus, frame alloy utuh, seam seal masih rapat tidak rembes.',
    harga: 875000,
    stok: 1,
    kondisi: 'BEKAS',
    lokasi: 'Malang',
    terjual: 5,
  },
  {
    sellerIndex: 1,
    catSlug: 'tenda-shelter',
    nama: 'Flysheet Ultralight 3x4 Meter Waterproof',
    slug: 'flysheet-ultralight-3x4-meter-waterproof',
    deskripsi: 'Pelindung bivak dan dapur lapangan ukuran 3x4 m, 19 loop jahitan bartack kuat, termasuk pouch ringkas.',
    harga: 165000,
    stok: 12,
    kondisi: 'BARU',
    lokasi: 'Bandung',
    terjual: 28,
  },
  {
    sellerIndex: 1,
    catSlug: 'tenda-shelter',
    nama: 'Hammock Double Parasut + Webbing 2.5m',
    slug: 'hammock-double-parasut-webbing-25m',
    deskripsi: 'Hammock kapasitas beban hingga 180 kg bahan parasut ripstop adem, sudah termasuk sepasang tali webbing.',
    harga: 115000,
    stok: 15,
    kondisi: 'BARU',
    lokasi: 'Bandung',
    terjual: 22,
  },
  {
    sellerIndex: 0,
    catSlug: 'tas-carrier',
    nama: 'Carrier Osprey Atmos AG 65L Bekas Mulus',
    slug: 'carrier-osprey-atmos-ag-65l-bekas-mulus',
    deskripsi: 'Size M/L warna abu-hijau. Backsystem Anti-Gravity sangat nyaman, tidak ada sobek, buckle semua original.',
    harga: 2450000,
    stok: 1,
    kondisi: 'BEKAS',
    lokasi: 'Malang',
    terjual: 3,
  },
  {
    sellerIndex: 0,
    catSlug: 'tas-carrier',
    nama: 'Carrier Consina Tarebbi 60L Baru',
    slug: 'carrier-consina-tarebbi-60l-baru',
    deskripsi: 'Tas gunung 60 liter tangguh dengan torso adjustable, kompartemen sleeping bag terpisah, bonus raincover.',
    harga: 785000,
    stok: 7,
    kondisi: 'BARU',
    lokasi: 'Surabaya',
    terjual: 19,
  },
  {
    sellerIndex: 1,
    catSlug: 'tas-carrier',
    nama: 'Daypack Summit Attack 20L Foldable',
    slug: 'daypack-summit-attack-20l-foldable',
    deskripsi: 'Tas lipat super ringan 180 gram, cocok untuk summit attack dan tektok harian, bahan water repellent.',
    harga: 145000,
    stok: 18,
    kondisi: 'BARU',
    lokasi: 'Bandung',
    terjual: 35,
  },
  {
    sellerIndex: 1,
    catSlug: 'tas-carrier',
    nama: 'Dry Bag 15L Anti Air Rafting & Hiking',
    slug: 'dry-bag-15l-anti-air-rafting-hiking',
    deskripsi: 'Kantong kering PVC 500D menjaga pakaian dan elektronik tetap kering saat hujan deras atau arung jeram.',
    harga: 95000,
    stok: 20,
    kondisi: 'BARU',
    lokasi: 'Yogyakarta',
    terjual: 31,
  },
  {
    sellerIndex: 0,
    catSlug: 'pakaian-jaket',
    nama: 'Jaket Gunung Waterproof 3-Layer Gorpcore',
    slug: 'jaket-gunung-waterproof-3-layer-gorpcore',
    deskripsi: 'Jaket hardshell full seam-sealed tahan angin dan hujan, resleting YKK AquaGuard, tersedia ukuran L.',
    harga: 620000,
    stok: 6,
    kondisi: 'BARU',
    lokasi: 'Malang',
    terjual: 16,
  },
  {
    sellerIndex: 1,
    catSlug: 'pakaian-jaket',
    nama: 'Jaket Bulu Angsa Uniqlo Ultra Light Down Bekas',
    slug: 'jaket-bulu-angsa-uniqlo-uld-bekas',
    deskripsi: 'Kondisi 90% sangat hangat untuk puncak Semeru/Rinjani, ukuran M, lengkap dengan pouch penyimpanan.',
    harga: 380000,
    stok: 2,
    kondisi: 'BEKAS',
    lokasi: 'Bandung',
    terjual: 7,
  },
  {
    sellerIndex: 0,
    catSlug: 'pakaian-jaket',
    nama: 'Celana Quickdry Sambung Panjang-Pendek',
    slug: 'celana-quickdry-sambung-panjang-pendek',
    deskripsi: 'Bahan stretch cepat kering, resleting di bagian lutut bisa dilepas menjadi celana pendek.',
    harga: 210000,
    stok: 10,
    kondisi: 'BARU',
    lokasi: 'Malang',
    terjual: 24,
  },
  {
    sellerIndex: 1,
    catSlug: 'pakaian-jaket',
    nama: 'Sarung Tangan Polar Windproof Touchscreen',
    slug: 'sarung-tangan-polar-windproof-touchscreen',
    deskripsi: 'Hangat di suhu dingin gunung, ujung jari kompatibel layar sentuh smartphone, grip anti slip.',
    harga: 65000,
    stok: 25,
    kondisi: 'BARU',
    lokasi: 'Jakarta',
    terjual: 42,
  },
  {
    sellerIndex: 0,
    catSlug: 'sepatu-sandal',
    nama: 'Sepatu Gunung Mid-Cut Waterproof Size 42',
    slug: 'sepatu-gunung-mid-cut-waterproof-size-42',
    deskripsi: 'Outsole Vibram grip kuat di jalur berlumpur dan berbatu, pelindung engkel kokoh, kondisi baru dus lengkap.',
    harga: 980000,
    stok: 5,
    kondisi: 'BARU',
    lokasi: 'Malang',
    terjual: 11,
  },
  {
    sellerIndex: 1,
    catSlug: 'sepatu-sandal',
    nama: 'Sepatu Trail Running Salomon Bekas Size 41',
    slug: 'sepatu-trail-running-salomon-bekas-size-41',
    deskripsi: 'Kondisi sol masih tebal 85%, sistem tali Quicklace normal, nyaman untuk tektok dan trail run.',
    harga: 750000,
    stok: 1,
    kondisi: 'BEKAS',
    lokasi: 'Bandung',
    terjual: 2,
  },
  {
    sellerIndex: 0,
    catSlug: 'sepatu-sandal',
    nama: 'Sandal Gunung Webbing Grip Anti Slip',
    slug: 'sandal-gunung-webbing-grip-anti-slip',
    deskripsi: 'Sandal outdoor ringan dengan footbed ergonomis untuk santai di area camp maupun jalan berbatu.',
    harga: 135000,
    stok: 14,
    kondisi: 'BARU',
    lokasi: 'Surabaya',
    terjual: 27,
  },
  {
    sellerIndex: 1,
    catSlug: 'alat-masak-minum',
    nama: 'Kompor Ultralight Mini Titanium 45g',
    slug: 'kompor-ultralight-mini-titanium-45g',
    deskripsi: 'Kompor lipat super ringan berbahan titanium, api fokus cepat mendidihkan 1 liter air dalam 3.5 menit.',
    harga: 185000,
    stok: 9,
    kondisi: 'BARU',
    lokasi: 'Bandung',
    terjual: 29,
  },
  {
    sellerIndex: 0,
    catSlug: 'alat-masak-minum',
    nama: 'Cooking Set Nesting DS-308 Aluminium Anodize',
    slug: 'cooking-set-nesting-ds-308-aluminium',
    deskripsi: 'Set panci, teko, dan wajan anti lengket untuk 2-3 orang lengkap dengan kantong jaring.',
    harga: 225000,
    stok: 11,
    kondisi: 'BARU',
    lokasi: 'Malang',
    terjual: 33,
  },
  {
    sellerIndex: 1,
    catSlug: 'alat-masak-minum',
    nama: 'Tumbler Vacuum Stainless 750ml Tahan Panas 12 Jam',
    slug: 'tumbler-vacuum-stainless-750ml',
    deskripsi: 'Botol minum insulasi ganda menjaga kopi tetap panas hingga 12 jam saat camp di suhu dingin.',
    harga: 155000,
    stok: 16,
    kondisi: 'BARU',
    lokasi: 'Yogyakarta',
    terjual: 21,
  },
  {
    sellerIndex: 0,
    catSlug: 'penerangan-navigasi',
    nama: 'Headlamp Rechargeable 500 Lumen USB-C',
    slug: 'headlamp-rechargeable-500-lumen-usbc',
    deskripsi: 'Senter kepala tahan cipratan IPX6 dengan 4 mode cahaya + lampu merah darurat, baterai tahan 10 jam.',
    harga: 175000,
    stok: 13,
    kondisi: 'BARU',
    lokasi: 'Malang',
    terjual: 37,
  },
  {
    sellerIndex: 1,
    catSlug: 'penerangan-navigasi',
    nama: 'Trekking Pole Carbon Lipat 3 Seksi (Sepasang)',
    slug: 'trekking-pole-carbon-lipat-sepasang',
    deskripsi: 'Tongkat pendakian bahan karbon sangat ringan dengan handle EVA foam ergonomis dan mud basket.',
    harga: 340000,
    stok: 8,
    kondisi: 'BARU',
    lokasi: 'Bandung',
    terjual: 18,
  },
];

export async function runMarketplaceSeed() {
  const passHash = await bcrypt.hash('marketplace123', 10);

  // 1. Seed 3 pengguna marketplace (idempoten via upsert)
  const seller1 = await prisma.user.upsert({
    where: { email: 'penjual1@campmarket.id' },
    update: { nama: 'Budi Outdoor Malang', no_hp: '081234500001', role: 'seller', aktif: true },
    create: {
      nama: 'Budi Outdoor Malang',
      email: 'penjual1@campmarket.id',
      password_hash: passHash,
      no_hp: '081234500001',
      role: 'seller',
      aktif: true,
    },
  });

  const seller2 = await prisma.user.upsert({
    where: { email: 'penjual2@campmarket.id' },
    update: { nama: 'Sinta Gear Bandung', no_hp: '081234500002', role: 'seller', aktif: true },
    create: {
      nama: 'Sinta Gear Bandung',
      email: 'penjual2@campmarket.id',
      password_hash: passHash,
      no_hp: '081234500002',
      role: 'seller',
      aktif: true,
    },
  });

  const buyer = await prisma.user.upsert({
    where: { email: 'pembeli@campmarket.id' },
    update: { nama: 'Dika Pendaki', no_hp: '081234500003', role: 'buyer', aktif: true },
    create: {
      nama: 'Dika Pendaki',
      email: 'pembeli@campmarket.id',
      password_hash: passHash,
      no_hp: '081234500003',
      role: 'buyer',
      aktif: true,
    },
  });

  // Alamat default untuk pembeli demo
  const existingAddr = await prisma.mpAddress.findFirst({ where: { user_id: buyer.id } });
  if (!existingAddr) {
    await prisma.mpAddress.create({
      data: {
        user_id: buyer.id,
        penerima: 'Dika Pendaki',
        no_hp: '081234500003',
        alamat: 'Jl. Veteran No. 18, Lowokwaru',
        kota: 'Kota Malang',
        provinsi: 'Jawa Timur',
        kode_pos: '65145',
        is_default: true,
      },
    });
  }

  // 2. Seed 6 kategori marketplace
  const catMap = new Map<string, number>();
  for (const cat of MP_CATEGORIES) {
    const row = await prisma.mpCategory.upsert({
      where: { slug: cat.slug },
      update: { nama: cat.nama },
      create: { nama: cat.nama, slug: cat.slug },
    });
    catMap.set(cat.slug, row.id);
  }

  // 3. Seed 20 produk contoh
  const sellers = [seller1, seller2];
  for (const prod of MP_PRODUCTS_SEED) {
    const seller = sellers[prod.sellerIndex];
    const categoryId = catMap.get(prod.catSlug)!;
    await prisma.mpProduct.upsert({
      where: { slug: prod.slug },
      update: {
        nama: prod.nama,
        deskripsi: prod.deskripsi,
        harga: prod.harga,
        stok: prod.stok,
        kondisi: prod.kondisi,
        lokasi: prod.lokasi,
        status: prod.stok > 0 ? 'AKTIF' : 'HABIS',
        deleted_at: null,
        terjual: prod.terjual,
        category_id: categoryId,
        seller_id: seller.id,
      },
      create: {
        seller_id: seller.id,
        category_id: categoryId,
        nama: prod.nama,
        slug: prod.slug,
        deskripsi: prod.deskripsi,
        harga: prod.harga,
        stok: prod.stok,
        kondisi: prod.kondisi,
        lokasi: prod.lokasi,
        status: prod.stok > 0 ? 'AKTIF' : 'HABIS',
        terjual: prod.terjual,
      },
    });
  }

  console.log(
    `Seed marketplace selesai: ${MP_CATEGORIES.length} kategori, ${MP_PRODUCTS_SEED.length} produk, dan 3 pengguna marketplace.`
  );
}

const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('prisma/seedMarketplace.ts');

if (isDirectRun) {
  runMarketplaceSeed()
    .then(async () => {
      await prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error('Gagal menjalankan seed marketplace:', err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
