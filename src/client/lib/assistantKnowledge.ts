import { CatalogItemDTO } from '../../shared/types';
import {
  calculateTieredItemRentalCost,
  calculateTieredItemSavings,
} from '../../shared/businessRules';
import {
  DEFAULT_HOW_TO_RENT_TITLE,
  parseHowToRentSteps,
} from '../../shared/howToRent';
import { MpProduct } from '../components/marketplace/marketplaceApi';
import { formatRupiah, formatTanggalIndo } from './format';

export interface AssistantPublicSettings {
  nama_usaha?: string;
  tagline_usaha?: string;
  alamat_toko?: string;
  jam_operasional?: string;
  kontak_wa?: string;
  syarat_sewa?: string;
  cara_sewa_judul?: string;
  cara_sewa_steps?: string;
  link_google_maps?: string;
  instagram_url?: string;
  kebijakan_privasi?: string;
  info_rekening?: string;
  nama_bank?: string;
  nomor_rekening?: string;
  atas_nama_rekening?: string;
}

export interface AssistantContext {
  settings: AssistantPublicSettings;
  catalogItems: CatalogItemDTO[];
  marketplaceProducts: MpProduct[];
  tanggalAmbil: string;
  tanggalKembali: string;
  durasiHari: number;
  cartCount: number;
  whatsappUrl: string;
}

export interface AssistantAction {
  label: string;
  type: 'route' | 'external' | 'prompt' | 'tour';
  target: string;
}

export interface AssistantReply {
  text: string;
  actions?: AssistantAction[];
}

export const QUICK_TOPICS: Array<{ label: string; prompt: string; startTour?: boolean }> = [
  { label: 'Tutorial Klik-per-Klik', prompt: 'Mulai tutorial interaktif website ini', startTour: true },
  { label: 'Pricelist Lengkap', prompt: 'Tampilkan daftar harga lengkap semua alat sewa' },
  { label: 'Rekomendasi Pemula', prompt: 'Rekomendasi perlengkapan camping untuk pemula' },
  { label: 'Cara Sewa & Diskon', prompt: 'Bagaimana cara sewa dan diskon multi-hari?' },
  { label: 'Pembayaran & DP 50%', prompt: 'Bagaimana metode pembayaran lunas dan DP 50%?' },
  { label: 'Syarat & Jaminan', prompt: 'Apa syarat sewa, jaminan, dan apakah ada deposit?' },
  { label: 'Antar & Lokasi', prompt: 'Bagaimana cara pengantaran, alamat toko, dan jam buka?' },
  { label: 'Jual Beli Baru/Bekas', prompt: 'Info produk jual beli baru dan bekas' },
  { label: 'Cek Pesanan & Invoice', prompt: 'Bagaimana cara cek pesanan dan cetak invoice?' },
];

// Peta sinonim istilah outdoor / bahasa sehari-hari customer
const SYNONYM_MAP: Record<string, string[]> = {
  ransel: ['tas', 'carrier', 'daypack'],
  keril: ['carrier', 'tas'],
  backpack: ['tas', 'carrier', 'daypack'],
  tas: ['tas', 'carrier', 'daypack'],
  senter: ['cahaya', 'headlamp', 'lampu', 'senter'],
  headlamp: ['cahaya', 'headlamp', 'lampu'],
  lampu: ['cahaya', 'lampu', 'lantern', 'headlamp'],
  selimut: ['tidur', 'sleeping bag', 'matras'],
  sb: ['sleeping bag', 'tidur'],
  kasur: ['matras', 'tidur'],
  matras: ['matras', 'tidur'],
  gas: ['masak', 'kompor', 'gas'],
  kompor: ['masak', 'kompor', 'nesting'],
  panci: ['masak', 'nesting', 'cooking'],
  nesting: ['masak', 'nesting', 'cooking'],
  dome: ['tenda', 'dome'],
  flysheet: ['tenda', 'flysheet'],
  tenda: ['tenda', 'dome'],
  jaket: ['aksesori', 'jaket'],
  sepatu: ['aksesori', 'sepatu'],
  tongkat: ['aksesori', 'trekking pole'],
  pole: ['aksesori', 'trekking pole'],
  kursi: ['aksesori', 'kursi', 'meja'],
  meja: ['aksesori', 'meja', 'kursi'],
  hammock: ['aksesori', 'hammock', 'tidur'],
};

const STOP_WORDS = new Set([
  'harga',
  'sewa',
  'stok',
  'stock',
  'ada',
  'berapa',
  'daftar',
  'alat',
  'barang',
  'produk',
  'mau',
  'cari',
  'info',
  'beli',
  'jual',
  'yang',
  'untuk',
  'di',
  'ke',
  'dan',
  'atau',
  'apa',
  'apakah',
  'bisa',
  'dong',
  'kak',
  'min',
  'admin',
  'tersedia',
  'ready',
  'per',
  'hari',
  'hr',
  'malam',
  'bekas',
  'baru',
  'second',
  'seken',
  'preloved',
  'tolong',
  'jelaskan',
  'detail',
  'secara',
  'lengkap',
  'kalau',
  'kalo',
  'gimana',
  'bagaimana',
  'saya',
  'aku',
  'mau',
  'ingin',
  'butuh',
  'pakai',
  'pake',
  'kira',
  'total',
  'biaya',
  'tarif',
  'estimasi',
  'paling',
  'murah',
  'termurah',
  'mahal',
  'termahal',
]);

function stripHtmlToLines(html?: string): string[] {
  if (!html || !html.trim()) return [];
  const normalized = html
    .replace(/<\/(p|li|div|h1|h2|h3|h4|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"');

  return normalized
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function includesAny(q: string, keywords: string[]): boolean {
  return keywords.some((kw) => q.includes(kw));
}

function extractRequestedDays(q: string, fallbackDays: number): { days: number; explicit: boolean } {
  const match = q.match(/\b(\d{1,2})\s*(hari|hr|malam)\b/);
  if (match) {
    const parsed = Number(match[1]);
    if (parsed >= 1 && parsed <= 30) {
      return { days: parsed, explicit: true };
    }
  }
  return { days: Math.max(1, fallbackDays), explicit: false };
}

function expandSearchTerms(q: string): string[] {
  const rawTokens = q.split(' ').filter((w) => w.length >= 2 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
  const expanded = new Set<string>();
  for (const tok of rawTokens) {
    expanded.add(tok);
    if (SYNONYM_MAP[tok]) {
      for (const syn of SYNONYM_MAP[tok]) {
        expanded.add(syn);
      }
    }
  }
  return Array.from(expanded);
}

function scoreMatch(haystack: string, terms: string[]): number {
  let score = 0;
  for (const t of terms) {
    if (haystack.includes(t)) {
      score += 3;
    } else if (t.length >= 4 && haystack.includes(t.slice(0, 4))) {
      score += 1;
    }
  }
  return score;
}

function formatCatalogItemDetail(item: CatalogItemDTO, durasiHari: number): string {
  const stokText =
    item.stok_tersedia > 0
      ? `Tersedia ${item.stok_tersedia} unit`
      : 'Stok habis untuk tanggal ini (coba cek tanggal lain)';

  const h1 = formatRupiah(item.harga_per_hari);
  const h2 = formatRupiah(item.harga_hari_2 ?? item.harga_per_hari);
  const h3 = formatRupiah(item.harga_hari_3_dst ?? item.harga_hari_2 ?? item.harga_per_hari);

  const lines = [
    `• **${item.nama}** (${item.kategori})`,
    `  Status: ${stokText}`,
    `  Tarif: Hari ke-1 **${h1}** | Hari ke-2 **+${h2}** | Hari ke-3+ **+${h3}/hr**`,
  ];

  if (durasiHari >= 2) {
    const total = calculateTieredItemRentalCost(item, durasiHari);
    const hemat = calculateTieredItemSavings(item, durasiHari);
    lines.push(
      `  Estimasi **${durasiHari} hari**: **${formatRupiah(total)}**${
        hemat > 0 ? ` (hemat ${formatRupiah(hemat)})` : ''
      }`
    );
  }

  if (item.deskripsi?.trim()) {
    const shortDesc =
      item.deskripsi.trim().length > 110
        ? `${item.deskripsi.trim().slice(0, 107)}...`
        : item.deskripsi.trim();
    lines.push(`  Ket: ${shortDesc}`);
  }

  return lines.join('\n');
}

function formatMarketplaceDetail(p: MpProduct): string {
  const kondisi = p.kondisi === 'BARU' ? 'Baru' : 'Bekas Terawat';
  const lines = [
    `• **${p.nama}** [${kondisi}]`,
    `  Harga: **${formatRupiah(p.harga)}** | Stok: ${p.stok} | Terjual: ${p.terjual}`,
  ];
  if (p.deskripsi?.trim()) {
    const shortDesc =
      p.deskripsi.trim().length > 100
        ? `${p.deskripsi.trim().slice(0, 97)}...`
        : p.deskripsi.trim();
    lines.push(`  Detail: ${shortDesc}`);
  }
  return lines.join('\n');
}

function buildWaLinkWithMessage(baseWaUrl: string, message: string): string {
  if (!baseWaUrl) return '';
  try {
    const url = new URL(baseWaUrl);
    url.searchParams.set('text', message);
    return url.toString();
  } catch {
    return baseWaUrl;
  }
}

function getSafeExternalUrl(raw?: string, prefix?: string): string {
  if (!raw || !raw.trim()) return '';
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (prefix) return `${prefix}${trimmed.replace(/^@/, '')}`;
  return `https://${trimmed}`;
}

export function buildWelcomeMessage(ctx: AssistantContext): AssistantReply {
  const storeName = ctx.settings.nama_usaha?.trim() || 'Forest Adventure';
  return {
    text:
      `Halo! Saya **Asisten Pintar ${storeName}**.\n\n` +
      `Saya siap menjawab secara **detail dan real-time** semua pertanyaan Anda tentang website ini:\n` +
      `• **Tutorial Interaktif Klik-per-Klik** dari awal sampai akhir\n` +
      `• **Cek Harga, Stok Live, & Simulasi Biaya** (contoh: *"harga tenda 3 hari"*)\n` +
      `• **Rekomendasi Alat Pemula**, **DP 50% / Lunas**, **Pengantaran**, **Jual Beli**, hingga **Cek Pesanan & Invoice**\n\n` +
      `Pilih tombol cepat di bawah atau ketik pertanyaan apa saja langsung di kolom chat!`,
    actions: [
      { label: 'Mulai Tutorial Interaktif', type: 'tour', target: '0' },
      { label: 'Pricelist Lengkap', type: 'prompt', target: 'Tampilkan daftar harga lengkap semua alat sewa' },
      { label: 'Rekomendasi Pemula', type: 'prompt', target: 'Rekomendasi perlengkapan camping untuk pemula' },
    ],
  };
}

export function generateAssistantReply(rawInput: string, ctx: AssistantContext): AssistantReply {
  const q = normalizeQuery(rawInput);
  const storeName = ctx.settings.nama_usaha?.trim() || 'Forest Adventure';
  const waUrl = ctx.whatsappUrl;
  const { days: requestedDays, explicit: hasExplicitDays } = extractRequestedDays(q, ctx.durasiHari);

  if (!q) {
    return buildWelcomeMessage(ctx);
  }

  // 0. Permintaan Tutorial Interaktif Klik-per-Klik
  if (
    includesAny(q, [
      'tutorial',
      'tur interaktif',
      'mulai tur',
      'klik per klik',
      'cara pakai',
      'cara menggunakan',
      'panduan interaktif',
      'ajarin',
      'ajari',
    ])
  ) {
    return {
      text:
        `Siap! Saya sudah menyiapkan **Tutorial Interaktif Klik-per-Klik (8 Langkah)** yang langsung menyorot tombol dan halaman penting dari awal sampai akhir:\n\n` +
        `1. **Beranda & Navigasi Utama** (menu, tema, WhatsApp)\n` +
        `2. **Filter Jadwal & Pencarian** di Katalog Sewa\n` +
        `3. **Kartu Alat, Stok Live, Diskon Multi-Hari & Tombol Tambah**\n` +
        `4. **Keranjang & Pengaturan Durasi Cepat** (1/2/3/5/7 hari)\n` +
        `5. **Checkout, DP 50% / Lunas 100%, QRIS & Tanpa Deposit**\n` +
        `6. **Bursa Jual Beli** perlengkapan Baru & Bekas\n` +
        `7. **Cek Status Pesanan & Cetak Invoice PDF**\n` +
        `8. **Bantuan Cepat Asisten**\n\n` +
        `Klik tombol di bawah untuk langsung memulai!`,
      actions: [{ label: 'Mulai Tutorial Interaktif', type: 'tour', target: '0' }],
    };
  }

  // 1. Pengenalan semua fitur website secara detail
  if (
    includesAny(q, [
      'semua fitur',
      'fitur website',
      'fitur apa',
      'kenalkan',
      'panduan lengkap',
      'menu apa',
      'bisa apa saja',
      'tur website',
      'fungsi website',
    ])
  ) {
    return {
      text:
        `Berikut penjelasan **detail seluruh fitur** di website **${storeName}**:\n\n` +
        `1. **Beranda (/)**\n` +
        `Menampilkan ringkasan layanan, perlengkapan pilihan, dan panduan langkah penyewaan yang selalu up-to-date.\n\n` +
        `2. **Katalog Sewa Live (/katalog)**\n` +
        `Menampilkan stok unit real-time sesuai Tanggal Ambil & Tanggal Kembali yang Anda pilih. Dilengkapi filter kategori, pencarian nama/deskripsi, pengurutan harga (Rekomendasi/Termurah/Termahal), pagination adaptif, dan hitungan otomatis diskon sewa multi-hari.\n\n` +
        `3. **Keranjang & Pengaturan Durasi**\n` +
        `Akses lewat tombol Keranjang di kanan atas. Anda dapat menambah/mengurangi unit, mengubah Tanggal Ambil, atau memilih preset durasi cepat (**1, 2, 3, 5, atau 7 hari**) dengan rincian biaya dan penghematan otomatis.\n\n` +
        `4. **Checkout Fleksibel (Lunas 100% / DP 50% & Tanpa Deposit)**\n` +
        `Pilih ambil di toko (Gratis) atau diantar ke lokasi, bayar via **QRIS dinamis otomatis** atau **Transfer Bank**, unggah bukti pembayaran, dan stok langsung terkunci. Invoice resmi langsung terbit & pesan WhatsApp ke admin otomatis terbuka.\n\n` +
        `5. **Bursa Jual Beli (/marketplace)**\n` +
        `Menjual perlengkapan outdoor kondisi **Baru** & **Bekas** terawat. Bisa difilter berdasarkan kategori, kondisi, dan rentang harga, melihat galeri foto detail, lalu klik **Beli WA** langsung ke admin.\n\n` +
        `6. **Cek Pesanan & Invoice PDF (/cek-pesanan)**\n` +
        `Lacak status pesanan kapan saja memakai Kode Pesanan (` + '`ATC-XXXXX`' + `) dan Nomor WhatsApp, pantau sisa pembayaran DP bila ada, serta cetak/simpan Invoice resmi sebagai PDF.\n\n` +
        `7. **Tanpa Login & Mode Tema Gelap/Terang**\n` +
        `Pelanggan bisa langsung sewa/beli tanpa perlu buat akun, dan bisa mengganti tampilan Terang, Gelap, atau Otomatis dari menu atas.`,
      actions: [
        { label: 'Mulai Tutorial Interaktif', type: 'tour', target: '0' },
        { label: 'Buka Katalog Sewa', type: 'route', target: '/katalog' },
        { label: 'Buka Jual Beli', type: 'route', target: '/marketplace' },
        { label: 'Cek Pesanan', type: 'route', target: '/cek-pesanan' },
      ],
    };
  }

  // 2. Rekomendasi Paket / Pemula / Pendakian / Camping
  if (
    includesAny(q, [
      'rekomendasi',
      'pemula',
      'paket',
      'naik gunung',
      'mendaki',
      'pendakian',
      'persiapan',
      'butuh apa',
      'perlengkapan wajib',
      'bawa apa',
      'camping 2 orang',
      'camping keluarga',
    ])
  ) {
    const pickByCategory = (keywords: string[]) =>
      ctx.catalogItems.find(
        (it) =>
          it.stok_tersedia > 0 &&
          keywords.some((kw) => `${it.kategori} ${it.nama}`.toLowerCase().includes(kw))
      ) ||
      ctx.catalogItems.find((it) =>
        keywords.some((kw) => `${it.kategori} ${it.nama}`.toLowerCase().includes(kw))
      );

    const picks = [
      pickByCategory(['tenda']),
      pickByCategory(['sleeping', 'tidur']),
      pickByCategory(['matras']),
      pickByCategory(['tas', 'carrier']),
      pickByCategory(['kompor', 'masak']),
      pickByCategory(['headlamp', 'lampu', 'cahaya']),
    ].filter((x, idx, arr): x is CatalogItemDTO => Boolean(x) && arr.findIndex((y) => y?.id === x?.id) === idx);

    const totalEstimate = picks.reduce(
      (sum, it) => sum + calculateTieredItemRentalCost(it, requestedDays),
      0
    );
    const totalSavings = picks.reduce(
      (sum, it) => sum + calculateTieredItemSavings(it, requestedDays),
      0
    );

    const listText =
      picks.length > 0
        ? `\n\n**Contoh Set Perlengkapan Live dari Katalog (${requestedDays} hari):**\n` +
          picks
            .map(
              (it) =>
                `• **${it.nama}** (${it.kategori}) - ${formatRupiah(
                  calculateTieredItemRentalCost(it, requestedDays)
                )} (${it.stok_tersedia > 0 ? `stok ${it.stok_tersedia}` : 'cek tanggal lain'})`
            )
            .join('\n') +
          `\n\n**Total Estimasi Set (${requestedDays} hari):** **${formatRupiah(totalEstimate)}**` +
          (totalSavings > 0 ? ` (sudah hemat **${formatRupiah(totalSavings)}** dari diskon multi-hari!)` : '')
        : '';

    return {
      text:
        `**Checklist & Rekomendasi Perlengkapan Camping / Pendakian:**\n\n` +
        `1. **Shelter**: Tenda double layer sesuai kapasitas rombongan (2, 4, atau 6 orang) + flysheet bila cuaca hujan.\n` +
        `2. **Perlengkapan Tidur**: Sleeping bag + matras (sangat penting agar tidak kedinginan dari tanah).\n` +
        `3. **Tas**: Carrier 45L-60L untuk pendakian atau daypack untuk camp ceria.\n` +
        `4. **Alat Masak**: Kompor portable + nesting / panci + tabung gas.\n` +
        `5. **Penerangan**: Headlamp (untuk jalan malam) + lampu tenda.\n` +
        `6. **Aksesori Pendukung**: Trekking pole, jaket hangat, atau kursi/meja lipat untuk camp santai.` +
        listText,
      actions: [
        { label: 'Pilih Alat di Katalog', type: 'route', target: '/katalog' },
        { label: 'Cara Sewa & Diskon', type: 'prompt', target: 'Bagaimana cara sewa dan diskon multi-hari?' },
        ...(waUrl ? [{ label: 'Konsultasi via WA', type: 'external' as const, target: waUrl }] : []),
      ],
    };
  }

  // 3. Perlu Login / Buat Akun?
  if (
    includesAny(q, [
      'login',
      'daftar akun',
      'buat akun',
      'register',
      'sign up',
      'registrasi',
      'akun pelanggan',
    ])
  ) {
    return {
      text:
        `**Apakah Pelanggan Perlu Login atau Buat Akun?**\n\n` +
        `• **Tidak perlu!** Anda dapat langsung memilih alat di Katalog, mengatur durasi di Keranjang, hingga Checkout tanpa harus mendaftar akun atau login.\n` +
        `• Setelah memesan, Anda langsung mendapatkan **Kode Pesanan** (contoh: \`ATC-XXXXX\`) dan **Invoice Resmi**.\n` +
        `• Untuk melacak pesanan atau mencetak ulang invoice di lain waktu, cukup buka menu **Cek Pesanan** dan masukkan Kode Pesanan beserta Nomor WhatsApp Anda.`,
      actions: [
        { label: 'Langsung ke Katalog', type: 'route', target: '/katalog' },
        { label: 'Buka Cek Pesanan', type: 'route', target: '/cek-pesanan' },
      ],
    };
  }

  // 4. Perpanjangan (Extend), Pembatalan (Cancel/Refund), Ubah Jadwal (Reschedule)
  if (
    includesAny(q, [
      'perpanjang',
      'extend',
      'nambah hari',
      'tambah hari',
      'ubah jadwal',
      'ganti tanggal',
      'reschedule',
      'batal',
      'cancel',
      'refund',
      'kembalikan uang',
    ])
  ) {
    const waExtend = buildWaLinkWithMessage(
      waUrl,
      `Halo ${storeName}, saya ingin menanyakan soal perpanjangan / perubahan jadwal / pembatalan pesanan.`
    );
    return {
      text:
        `**Panduan Perpanjangan Sewa, Ubah Jadwal & Pembatalan:**\n\n` +
        `1. **Perpanjangan Durasi (Extend)**\n` +
        `Hubungi Admin via WhatsApp **sebelum jadwal pengembalian berakhir** sambil menyebutkan Kode Pesanan Anda. Admin akan mengecek ketersediaan stok untuk hari tambahan agar tidak terkena denda keterlambatan.\n\n` +
        `2. **Ubah Tanggal / Reschedule**\n` +
        `Jika jadwal keberangkatan berubah, segera konfirmasi ke Admin WA dengan Kode Pesanan agar jadwal blokir stok unit bisa disesuaikan (menyesuaikan ketersediaan alat di tanggal baru).\n\n` +
        `3. **Pembatalan Pesanan**\n` +
        `Hubungi Admin WA dengan menyertakan Kode Pesanan & bukti bayar. Setelah pesanan dibatalkan oleh admin, stok unit otomatis kembali tersedia untuk pelanggan lain.`,
      actions: [
        ...(waExtend
          ? [{ label: 'Konfirmasi ke Admin WA', type: 'external' as const, target: waExtend }]
          : []),
        { label: 'Cek Pesanan Saya', type: 'route', target: '/cek-pesanan' },
        { label: 'Lihat Syarat & Ketentuan', type: 'prompt', target: 'Apa syarat sewa, jaminan, dan apakah ada deposit?' },
      ],
    };
  }

  // 5. Sewa Dadakan / Hari Ini, Hitungan 1 Hari Sewa, & Jam Ambil/Kembali
  if (
    includesAny(q, [
      'dadakan',
      'hari ini',
      'mendadak',
      'sekarang',
      'hitung 1 hari',
      'hitungan hari',
      'jam ambil',
      'kapan ambil',
      'kapan kembali',
      'batas kembali',
      'berapa jam',
      '24 jam',
    ])
  ) {
    const jam =
      ctx.settings.jam_operasional?.trim() ||
      'Setiap hari (konfirmasi jam pengambilan via WhatsApp admin).';
    return {
      text:
        `**Aturan Jadwal, Sewa Dadakan & Perhitungan Hari Sewa:**\n\n` +
        `• **Sewa Dadakan / Hari Ini**: Sangat bisa selama stok di Katalog untuk tanggal hari ini masih berstatus **Tersedia**. Begitu Anda menyelesaikan checkout, unit langsung dikunci untuk Anda.\n` +
        `• **Perhitungan Durasi Sewa**: Sistem menghitung durasi berdasarkan selisih **Tanggal Ambil** hingga **Tanggal Kembali** (minimal 1 hari). Contoh: ambil tanggal 2 dan kembali tanggal 4 dihitung **2 hari** (otomatis mendapat tarif diskon Hari ke-2).\n` +
        `• **Jam Operasional Pengambilan & Pengembalian**: ${jam}\n` +
        `• **Tips**: Tuliskan perkiraan jam kedatangan Anda pada kolom **Catatan Tambahan** saat checkout agar alat sudah disiapkan petugas sebelum Anda tiba.`,
      actions: [
        { label: 'Cek Stok Hari Ini di Katalog', type: 'route', target: '/katalog' },
        ...(waUrl ? [{ label: 'Tanya Admin WA', type: 'external' as const, target: waUrl }] : []),
      ],
    };
  }

  // 6. Kebersihan, Kondisi Alat, Cuci / Kotor / Basah & Kebijakan Privasi
  if (
    includesAny(q, [
      'cuci',
      'kotor',
      'basah',
      'bersih',
      'wangi',
      'kualitas',
      'kondisi alat',
      'terawat',
      'privasi',
      'keamanan data',
      'data aman',
      'ktp aman',
    ])
  ) {
    const isPrivacy = includesAny(q, ['privasi', 'keamanan data', 'data aman', 'ktp aman']);
    if (isPrivacy) {
      const privacyText =
        ctx.settings.kebijakan_privasi?.trim() ||
        `Data yang Anda kirimkan saat memesan (nama lengkap, nomor WhatsApp, alamat pengantaran, dan bukti pembayaran) hanya digunakan untuk memproses pesanan sewa, menerbitkan invoice, dan koordinasi pengambilan/pengembalian alat. Dokumen identitas asli (KTP/SIM/Kartu Pelajar) disimpan aman di basecamp selama masa sewa dan dikembalikan penuh saat seluruh alat kembali.`;
      return {
        text: `**Kebijakan Privasi & Keamanan Data (${storeName}):**\n\n${privacyText}`,
        actions: [
          { label: 'Syarat & Jaminan', type: 'prompt', target: 'Apa syarat sewa, jaminan, dan apakah ada deposit?' },
          ...(waUrl ? [{ label: 'Tanya Admin WA', type: 'external' as const, target: waUrl }] : []),
        ],
      };
    }

    return {
      text:
        `**Kualitas, Kebersihan & Perawatan Alat (${storeName}):**\n\n` +
        `• **Terawat & Siap Pakai**: Seluruh perlengkapan (tenda, sleeping bag, matras, kompor, carrier) dibersihkan, dijemur, dan dicek kelengkapannya setiap kali selesai disewa.\n` +
        `• **Cek Bersama Saat Serah Terima**: Saat pengambilan alat, Anda dapat mengecek kondisi & kelengkapan unit bersama petugas kami.\n` +
        `• **Saat Pengembalian**: Jika tenda atau alat terkena hujan/lumpur, tidak perlu dicuci dengan deterjen keras agar lapisan waterproof tidak rusak; cukup bersihkan kotoran besar/tanah seperlunya dan informasikan kepada petugas saat pengembalian.`,
      actions: [
        { label: 'Lihat Katalog Alat', type: 'route', target: '/katalog' },
        { label: 'Syarat & Ketentuan Sewa', type: 'prompt', target: 'Apa syarat sewa, jaminan, dan apakah ada deposit?' },
      ],
    };
  }

  // 7. Cara sewa & diskon multi-hari
  if (
    includesAny(q, [
      'cara sewa',
      'cara pesan',
      'cara booking',
      'langkah sewa',
      'bagaimana sewa',
      'gimana sewa',
      'diskon',
      'promo',
      'voucher',
      'multi hari',
      'bertingkat',
      'lebih dari 1 hari',
    ])
  ) {
    const title = ctx.settings.cara_sewa_judul?.trim() || DEFAULT_HOW_TO_RENT_TITLE;
    const steps = parseHowToRentSteps(ctx.settings.cara_sewa_steps);
    const stepsText = steps
      .map((s, idx) => `${idx + 1}. **${s.judul}**: ${s.deskripsi}`)
      .join('\n');

    const sampleItem = ctx.catalogItems.find(
      (it) => it.harga_hari_2 != null || it.harga_hari_3_dst != null
    );
    const sampleText = sampleItem
      ? `\n\n**Contoh Simulasi Diskon pada ${sampleItem.nama}:**\n` +
        `• Hari ke-1: **${formatRupiah(sampleItem.harga_per_hari)}**\n` +
        `• Hari ke-2: **+${formatRupiah(sampleItem.harga_hari_2 ?? sampleItem.harga_per_hari)}** (Total 2 hr: ${formatRupiah(
          calculateTieredItemRentalCost(sampleItem, 2)
        )})\n` +
        `• Hari ke-3 dst.: **+${formatRupiah(
          sampleItem.harga_hari_3_dst ?? sampleItem.harga_hari_2 ?? sampleItem.harga_per_hari
        )}/hr** (Total 3 hr: ${formatRupiah(
          calculateTieredItemRentalCost(sampleItem, 3)
        )}, hemat **${formatRupiah(calculateTieredItemSavings(sampleItem, 3))}**)`
      : '';

    return {
      text:
        `**${title}**\n\n` +
        `${stepsText}\n\n` +
        `**Sistem Diskon Otomatis Sewa Multi-Hari:**\n` +
        `Tidak perlu kode voucher! Setiap sewa 2 hari atau lebih otomatis mendapatkan potongan tarif bertingkat pada Hari ke-2 dan Hari ke-3 seterusnya. Total biaya & nominal hemat tampil langsung di Katalog dan Keranjang.` +
        sampleText,
      actions: [
        { label: 'Mulai Tutorial Interaktif', type: 'tour', target: '1' },
        { label: 'Mulai Pilih Alat', type: 'route', target: '/katalog' },
        { label: 'Pembayaran & DP 50%', type: 'prompt', target: 'Bagaimana metode pembayaran lunas dan DP 50%?' },
      ],
    };
  }

  // 8. Pembayaran, DP 50%, Lunas 100%, QRIS, Transfer Bank, COD / Tunai
  if (
    includesAny(q, [
      'dp',
      '50',
      'lunas',
      'bayar',
      'pembayaran',
      'qris',
      'transfer',
      'rekening',
      'bca',
      'bri',
      'mandiri',
      'bni',
      'pelunasan',
      'sisa',
      'bukti',
      'cod',
      'tunai',
      'cash',
      'bayar di tempat',
    ])
  ) {
    const bankInfo = ctx.settings.info_rekening?.trim()
      ? `\n\n**Info Rekening Transfer Resmi:**\n${ctx.settings.info_rekening.trim()}`
      : ctx.settings.nama_bank && ctx.settings.nomor_rekening
        ? `\n\n**Info Rekening Transfer Resmi:**\n• Bank: ${ctx.settings.nama_bank}\n• No. Rekening: ${ctx.settings.nomor_rekening}${
            ctx.settings.atas_nama_rekening ? `\n• Atas Nama: ${ctx.settings.atas_nama_rekening}` : ''
          }`
        : '';

    return {
      text:
        `**Panduan Lengkap Pembayaran di ${storeName}:**\n\n` +
        `1. **Opsi Bayar Lunas (100%)**\n` +
        `Melunasi seluruh total sewa saat checkout. Setelah bukti bayar diverifikasi petugas, status invoice otomatis menjadi **Lunas**.\n\n` +
        `2. **Opsi Bayar DP (50%)**\n` +
        `Cukup membayar **50%** di awal saat checkout untuk langsung mengunci stok alat. **Sisa 50%** bisa dibayar tunai (cash), QRIS, atau transfer saat pengambilan alat di toko, dan petugas akan menginput pelunasannya pada invoice Anda.\n\n` +
        `**Metode Transaksi yang Tersedia:**\n` +
        `• **QRIS Otomatis**: Kode QRIS muncul langsung di halaman Checkout dengan nominal (Lunas 100% atau DP 50%) yang sudah otomatis terisi.\n` +
        `• **Transfer Bank**: Transfer sesuai nominal tagihan lalu unggah foto/screenshot bukti bayar.\n` +
        `• **Apakah bisa bayar tunai di tempat (COD)?**: Untuk mengunci stok secara online, minimal pembayaran awal adalah DP 50% (atau Lunas 100%) via QRIS/Transfer; sisanya 50% dapat dibayar tunai saat ambil alat.` +
        bankInfo,
      actions: [
        { label: 'Cek Syarat & Jaminan', type: 'prompt', target: 'Apa syarat sewa, jaminan, dan apakah ada deposit?' },
        { label: 'Buka Katalog', type: 'route', target: '/katalog' },
      ],
    };
  }

  // 9. Syarat sewa, jaminan identitas, deposit, denda, rusak/hilang
  if (
    includesAny(q, [
      'syarat',
      'ketentuan',
      'jaminan',
      'deposit',
      'ktp',
      'sim',
      'kartu pelajar',
      'ktm',
      'denda',
      'telat',
      'terlambat',
      'rusak',
      'hilang',
      'aturan',
      's&k',
    ])
  ) {
    const termsLines = stripHtmlToLines(ctx.settings.syarat_sewa);
    const termsPreview =
      termsLines.length > 0
        ? `\n\n**Syarat & Ketentuan Sewa Resmi Toko:**\n` +
          termsLines
            .slice(0, 12)
            .map((line) => (line.startsWith('•') || /^\d+\./.test(line) ? line : `• ${line}`))
            .join('\n')
        : '';

    return {
      text:
        `**Syarat Sewa, Jaminan Identitas & Kebijakan Deposit:**\n\n` +
        `• **Bebas Deposit Uang (Rp 0)**: Penyewaan di ${storeName} **tidak memungut uang deposit**.\n` +
        `• **Jaminan 1 Identitas Asli**: Penyewa cukup menitipkan 1 dokumen identitas asli yang masih berlaku (**KTP / SIM / Kartu Pelajar / KTM**) saat pengambilan alat. Identitas dikembalikan utuh saat seluruh perlengkapan kembali tepat waktu dalam kondisi baik.\n` +
        `• **Keterlambatan & Kerusakan**: Pengembalian melewati jadwal atau kerusakan/kehilangan komponen akan mengikuti ketentuan resmi toko di bawah ini.` +
        termsPreview,
      actions: [
        { label: 'Pembayaran & DP 50%', type: 'prompt', target: 'Bagaimana metode pembayaran lunas dan DP 50%?' },
        { label: 'Kebijakan Privasi', type: 'prompt', target: 'Bagaimana kebijakan privasi dan keamanan data KTP?' },
        ...(waUrl ? [{ label: 'Tanya Admin WA', type: 'external' as const, target: waUrl }] : []),
      ],
    };
  }

  // 10. Cek pesanan, arti status, invoice / nota / PDF
  if (
    includesAny(q, [
      'cek pesanan',
      'lacak',
      'status pesanan',
      'invoice',
      'nota',
      'struk',
      'kwitansi',
      'cetak',
      'pdf',
      'kode pesanan',
    ])
  ) {
    return {
      text:
        `**Panduan Lengkap Cek Pesanan & Cetak Invoice Resmi:**\n\n` +
        `1. Buka halaman **Cek Pesanan** melalui menu navigasi atas.\n` +
        `2. Masukkan **Kode Pesanan** (format \`ATC-XXXXX\`) dan **Nomor WhatsApp** yang dipakai saat checkout.\n` +
        `3. Anda akan melihat rincian item, jadwal sewa, total sudah dibayar, sisa tagihan DP (bila ada), serta progres status pesanan:\n` +
        `   • **Menunggu Konfirmasi**: Pesanan masuk, stok sudah terkunci, menunggu verifikasi bukti bayar oleh petugas.\n` +
        `   • **Dikonfirmasi**: Pembayaran terverifikasi, alat siap diambil/diantar sesuai jadwal.\n` +
        `   • **Sedang Disewa**: Alat sedang digunakan penyewa.\n` +
        `   • **Selesai**: Seluruh alat sudah dikembalikan & transaksi selesai.\n` +
        `4. Klik **Lihat Invoice** untuk membuka nota resmi dan menekan tombol **Cetak / Simpan PDF**.`,
      actions: [
        { label: 'Buka Halaman Cek Pesanan', type: 'route', target: '/cek-pesanan' },
        ...(waUrl ? [{ label: 'Hubungi Admin WA', type: 'external' as const, target: waUrl }] : []),
      ],
    };
  }

  // 11. Pengantaran, ambil di toko, alamat, lokasi, jam buka, kontak, tentang toko
  if (
    includesAny(q, [
      'antar',
      'pengantaran',
      'delivery',
      'ongkir',
      'ambil di toko',
      'basecamp',
      'lokasi',
      'alamat',
      'maps',
      'jam buka',
      'jam operasional',
      'buka jam',
      'kontak',
      'nomor wa',
      'whatsapp',
      'admin',
      'instagram',
      'ig',
      'tentang',
      'profil',
      'siapa',
    ])
  ) {
    const alamat =
      ctx.settings.alamat_toko?.trim() || 'Lihat di bagian Kontak / Google Maps pada footer website.';
    const jam =
      ctx.settings.jam_operasional?.trim() ||
      'Setiap hari (hubungi admin WA untuk konfirmasi jam ambil).';
    const mapsUrl = getSafeExternalUrl(ctx.settings.link_google_maps);
    const igUrl = getSafeExternalUrl(ctx.settings.instagram_url, 'https://instagram.com/');

    const actions: AssistantAction[] = [];
    if (waUrl) actions.push({ label: 'Chat Admin WhatsApp', type: 'external', target: waUrl });
    if (mapsUrl) actions.push({ label: 'Buka Google Maps', type: 'external', target: mapsUrl });
    if (igUrl) actions.push({ label: 'Buka Instagram', type: 'external', target: igUrl });
    actions.push({ label: 'Lihat Katalog', type: 'route', target: '/katalog' });

    return {
      text:
        `**Informasi Lengkap ${storeName}**` +
        (ctx.settings.tagline_usaha?.trim() ? ` (${ctx.settings.tagline_usaha.trim()})` : '') +
        `\n\n**Opsi Penerimaan Alat:**\n` +
        `• **Ambil di Toko (Basecamp)**: Gratis! Datang langsung sesuai jadwal pengambilan sambil membawa 1 identitas asli.\n` +
        `• **Diantar ke Lokasi**: Pilih opsi *Diantar ke lokasi* saat checkout dan isi alamat lengkap pengiriman. Biaya & jadwal kurir akan dikoordinasikan langsung oleh admin via WhatsApp.\n\n` +
        `**Lokasi, Jam Operasional & Kontak Resmi:**\n` +
        `• **Alamat**: ${alamat}\n` +
        `• **Jam Operasional**: ${jam}` +
        (ctx.settings.kontak_wa?.trim() ? `\n• **WhatsApp**: ${ctx.settings.kontak_wa.trim()}` : '') +
        (ctx.settings.instagram_url?.trim()
          ? `\n• **Instagram**: ${ctx.settings.instagram_url.trim()}`
          : ''),
      actions,
    };
  }

  // 12. Keranjang & ubah durasi sewa
  if (includesAny(q, ['keranjang', 'cart', 'durasi', 'ubah tanggal', 'tambah alat', 'checkout'])) {
    return {
      text:
        `**Panduan Mengatur Keranjang, Durasi & Checkout:**\n\n` +
        `• Klik tombol **Tambah** pada alat yang diinginkan di halaman Katalog.\n` +
        `• Klik tombol **Keranjang** di pojok kanan atas (saat ini ada **${ctx.cartCount} unit** di keranjang Anda).\n` +
        `• Di dalam Keranjang, Anda dapat langsung:\n` +
        `  1. Menambah atau mengurangi jumlah unit tiap alat (dibatasi otomatis sesuai stok tersedia).\n` +
        `  2. Mengubah **Tanggal Ambil**.\n` +
        `  3. Memilih preset durasi cepat (**1, 2, 3, 5, atau 7 hari**) atau tekan tombol **- / +**.\n` +
        `• Total sewa & diskon multi-hari terhitung real-time. Klik **Lanjut ke Checkout** untuk menyelesaikan pemesanan.`,
      actions: [
        { label: 'Buka Katalog Sewa', type: 'route', target: '/katalog' },
        { label: 'Mulai Tutorial Interaktif', type: 'tour', target: '3' },
      ],
    };
  }

  // 13. Pricelist Lengkap Semua Alat (jika user minta daftar lengkap / semua harga)
  if (
    includesAny(q, [
      'pricelist',
      'price list',
      'daftar harga lengkap',
      'semua alat',
      'semua harga',
      'daftar semua',
      'list harga',
    ])
  ) {
    if (ctx.catalogItems.length === 0) {
      return {
        text: `Data katalog sedang dimuat. Silakan buka halaman **Katalog Sewa** untuk melihat seluruh daftar alat beserta stok live.`,
        actions: [{ label: 'Buka Katalog Sewa', type: 'route', target: '/katalog' }],
      };
    }

    const grouped = new Map<string, CatalogItemDTO[]>();
    for (const item of ctx.catalogItems) {
      const cat = item.kategori || 'Lainnya';
      const arr = grouped.get(cat) || [];
      arr.push(item);
      grouped.set(cat, arr);
    }

    const sections: string[] = [];
    for (const [cat, items] of grouped.entries()) {
      const rows = items
        .map((it) => {
          const stok = it.stok_tersedia > 0 ? `Stok ${it.stok_tersedia}` : 'Habis';
          const extra =
            hasExplicitDays && requestedDays >= 2
              ? ` | ${requestedDays} hr: **${formatRupiah(
                  calculateTieredItemRentalCost(it, requestedDays)
                )}**`
              : it.harga_hari_2 != null
                ? ` (Hr-2 +${formatRupiah(it.harga_hari_2)})`
                : '';
          return `• **${it.nama}**: ${formatRupiah(it.harga_per_hari)}/hr${extra} [${stok}]`;
        })
        .join('\n');
      sections.push(`**Kategori ${cat} (${items.length}):**\n${rows}`);
    }

    return {
      text:
        `**Pricelist Lengkap Katalog Sewa ${storeName}**\n` +
        `Jadwal aktif: ${formatTanggalIndo(ctx.tanggalAmbil)} - ${formatTanggalIndo(
          ctx.tanggalKembali
        )} (${ctx.durasiHari} hari)\n\n` +
        `${sections.join('\n\n')}\n\n` +
        `Ingin simulasi biaya untuk durasi tertentu? Ketik misal: *"harga tenda 3 hari"* atau *"carrier 5 hari"*.`,
      actions: [
        { label: 'Buka Katalog Sewa', type: 'route', target: '/katalog' },
        { label: 'Lihat Cara Sewa & Diskon', type: 'prompt', target: 'Bagaimana cara sewa dan diskon multi-hari?' },
      ],
    };
  }

  // 14. Pencarian Produk Spesifik (Katalog Sewa & Bursa Jual Beli) dengan Sinonim + Fuzzy Match
  const isMarketplaceIntent = includesAny(q, [
    'jual',
    'beli',
    'bekas',
    'second',
    'seken',
    'preloved',
    'baru',
    'bursa',
    'marketplace',
  ]);

  const searchTerms = expandSearchTerms(q);

  const scoredMarketplace =
    searchTerms.length > 0
      ? ctx.marketplaceProducts
          .map((p) => ({
            item: p,
            score: scoreMatch(
              `${p.nama} ${p.category?.nama || ''} ${p.kondisi} ${p.deskripsi || ''}`.toLowerCase(),
              searchTerms
            ),
          }))
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score)
          .map((x) => x.item)
      : [];

  const scoredCatalog =
    searchTerms.length > 0
      ? ctx.catalogItems
          .map((it) => ({
            item: it,
            score: scoreMatch(
              `${it.nama} ${it.kategori} ${it.deskripsi || ''}`.toLowerCase(),
              searchTerms
            ),
          }))
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score)
          .map((x) => x.item)
      : [];

  // Urutkan jika user minta termurah / termahal
  const wantsCheapest = includesAny(q, ['termurah', 'paling murah', 'murah']);
  const wantsExpensive = includesAny(q, ['termahal', 'paling mahal']);

  if (isMarketplaceIntent) {
    let mpList = scoredMarketplace;
    if (mpList.length === 0) {
      if (includesAny(q, ['bekas', 'second', 'seken', 'preloved'])) {
        mpList = ctx.marketplaceProducts.filter((p) => p.kondisi === 'BEKAS');
      } else if (q.includes('baru')) {
        mpList = ctx.marketplaceProducts.filter((p) => p.kondisi === 'BARU');
      } else {
        mpList = [...ctx.marketplaceProducts];
      }
    }

    if (wantsCheapest) {
      mpList = [...mpList].sort((a, b) => a.harga - b.harga);
    } else if (wantsExpensive) {
      mpList = [...mpList].sort((a, b) => b.harga - a.harga);
    }

    const preview = mpList.slice(0, 6).map(formatMarketplaceDetail).join('\n\n');
    return {
      text:
        `**Bursa Jual Beli Perlengkapan Outdoor (${storeName}):**\n\n` +
        `Kami menyediakan perlengkapan outdoor kondisi **Baru** maupun **Bekas Terawat** yang bisa langsung dibeli.\n` +
        `**Cara Beli:** Buka menu **Jual Beli**, filter kategori/kondisi/harga, klik **Detail** untuk melihat foto lengkap & deskripsi, lalu klik **Beli WA** untuk langsung terhubung dengan admin.` +
        (preview
          ? `\n\n**Daftar Produk (${mpList.length} item):**\n${preview}${
              mpList.length > 6 ? `\n\n...dan ${mpList.length - 6} produk lainnya di halaman Jual Beli.` : ''
            }`
          : '\n\nBelum ada produk yang cocok untuk kriteria tersebut. Anda bisa cek langsung halaman Jual Beli atau tanya stok terbaru ke admin WA.'),
      actions: [
        { label: 'Buka Halaman Jual Beli', type: 'route', target: '/marketplace' },
        ...(waUrl ? [{ label: 'Tanya Admin WA', type: 'external' as const, target: waUrl }] : []),
      ],
    };
  }

  // Pencarian spesifik alat sewa di katalog live
  if (scoredCatalog.length > 0) {
    let list = scoredCatalog;
    if (wantsCheapest) {
      list = [...list].sort((a, b) => a.harga_per_hari - b.harga_per_hari);
    } else if (wantsExpensive) {
      list = [...list].sort((a, b) => b.harga_per_hari - a.harga_per_hari);
    }

    const shown = list.slice(0, 6);
    const lines = shown.map((it) => formatCatalogItemDetail(it, requestedDays)).join('\n\n');
    const mpBonus =
      scoredMarketplace.length > 0
        ? `\n\n**Juga tersedia untuk dibeli di Bursa Jual Beli:**\n` +
          scoredMarketplace.slice(0, 2).map(formatMarketplaceDetail).join('\n')
        : '';

    const scheduleNote = hasExplicitDays
      ? `Simulasi biaya untuk **${requestedDays} hari** (stok mengacu jadwal aktif ${formatTanggalIndo(
          ctx.tanggalAmbil
        )} - ${formatTanggalIndo(ctx.tanggalKembali)}):`
      : `Data live untuk jadwal **${formatTanggalIndo(ctx.tanggalAmbil)} - ${formatTanggalIndo(
          ctx.tanggalKembali
        )}** (${ctx.durasiHari} hari):`;

    return {
      text:
        `${scheduleNote}\n\n${lines}` +
        (list.length > 6 ? `\n\nMenampilkan 6 dari ${list.length} alat yang cocok.` : '') +
        mpBonus,
      actions: [
        { label: 'Pilih di Katalog', type: 'route', target: '/katalog' },
        { label: 'Cara Sewa & Diskon', type: 'prompt', target: 'Bagaimana cara sewa dan diskon multi-hari?' },
        ...(scoredMarketplace.length > 0
          ? [{ label: 'Lihat di Jual Beli', type: 'route' as const, target: '/marketplace' }]
          : []),
      ],
    };
  }

  if (scoredMarketplace.length > 0) {
    const lines = scoredMarketplace.slice(0, 6).map(formatMarketplaceDetail).join('\n\n');
    return {
      text: `Produk berikut ditemukan di **Bursa Jual Beli ${storeName}**:\n\n${lines}`,
      actions: [{ label: 'Buka Jual Beli', type: 'route', target: '/marketplace' }],
    };
  }

  // 15. Pertanyaan harga/katalog/termurah/termahal secara umum
  if (
    includesAny(q, [
      'harga',
      'daftar',
      'katalog',
      'stok',
      'tarif',
      'biaya',
      'list',
      'alat',
      'termurah',
      'termahal',
      'murah',
    ])
  ) {
    if (ctx.catalogItems.length === 0) {
      return {
        text: `Data katalog sedang dimuat. Silakan buka halaman **Katalog Sewa** untuk melihat seluruh daftar alat beserta stok per tanggal.`,
        actions: [{ label: 'Buka Katalog Sewa', type: 'route', target: '/katalog' }],
      };
    }

    if (wantsCheapest || wantsExpensive) {
      const sorted = [...ctx.catalogItems].sort((a, b) =>
        wantsCheapest ? a.harga_per_hari - b.harga_per_hari : b.harga_per_hari - a.harga_per_hari
      );
      const top = sorted.slice(0, 5).map((it) => formatCatalogItemDetail(it, requestedDays)).join('\n\n');
      return {
        text: `**Daftar 5 Alat ${wantsCheapest ? 'Termurah' : 'Termahal'} di ${storeName}:**\n\n${top}`,
        actions: [
          { label: 'Buka Katalog Lengkap', type: 'route', target: '/katalog' },
          { label: 'Pricelist Lengkap', type: 'prompt', target: 'Tampilkan daftar harga lengkap semua alat sewa' },
        ],
      };
    }

    const byCategory = new Map<string, { count: number; minPrice: number; maxPrice: number }>();
    for (const item of ctx.catalogItems) {
      const cat = item.kategori || 'Lainnya';
      const prev = byCategory.get(cat);
      if (!prev) {
        byCategory.set(cat, {
          count: 1,
          minPrice: item.harga_per_hari,
          maxPrice: item.harga_per_hari,
        });
      } else {
        byCategory.set(cat, {
          count: prev.count + 1,
          minPrice: Math.min(prev.minPrice, item.harga_per_hari),
          maxPrice: Math.max(prev.maxPrice, item.harga_per_hari),
        });
      }
    }

    const summaryLines = Array.from(byCategory.entries())
      .map(
        ([cat, info]) =>
          `• **${cat}** (${info.count} alat) - ${formatRupiah(info.minPrice)}${
            info.maxPrice > info.minPrice ? ` s/d ${formatRupiah(info.maxPrice)}` : ''
          }/hari`
      )
      .join('\n');

    return {
      text:
        `**Ringkasan Katalog Sewa Live (${ctx.catalogItems.length} alat)**\n` +
        `Jadwal aktif: ${formatTanggalIndo(ctx.tanggalAmbil)} - ${formatTanggalIndo(
          ctx.tanggalKembali
        )} (${ctx.durasiHari} hari)\n\n` +
        `${summaryLines}\n\n` +
        `Ketik nama alat dan durasi untuk simulasi detail (contoh: *"harga tenda 3 hari"*, *"stok carrier"*, *"kompor 2 hari"*), atau klik **Pricelist Lengkap** di bawah.`,
      actions: [
        { label: 'Pricelist Lengkap', type: 'prompt', target: 'Tampilkan daftar harga lengkap semua alat sewa' },
        { label: 'Buka Katalog Lengkap', type: 'route', target: '/katalog' },
      ],
    };
  }

  // 16. Sapaan & Terima kasih
  if (
    includesAny(q, [
      'halo',
      'hai',
      'hello',
      'hi',
      'permisi',
      'assalamualaikum',
      'pagi',
      'siang',
      'sore',
      'malam',
      'p',
    ]) &&
    q.length <= 24
  ) {
    return buildWelcomeMessage(ctx);
  }

  if (includesAny(q, ['terima kasih', 'makasih', 'thanks', 'thank you', 'oke', 'sip', 'mantap'])) {
    return {
      text:
        `Sama-sama! Jika ada pertanyaan lain seputar sewa alat, simulasi harga, jual beli, DP 50%, atau cek pesanan di **${storeName}**, silakan tanyakan kapan saja.`,
      actions: [
        { label: 'Mulai Tutorial Interaktif', type: 'tour', target: '0' },
        { label: 'Buka Katalog', type: 'route', target: '/katalog' },
        ...(waUrl ? [{ label: 'Chat Admin WA', type: 'external' as const, target: waUrl }] : []),
      ],
    };
  }

  // 17. Fallback Cerdas + Direktori Pertanyaan + Tombol WA Membawa Pertanyaan User
  const directQuestionWa = buildWaLinkWithMessage(
    waUrl,
    `Halo ${storeName}, saya ingin bertanya: ${rawInput.trim()}`
  );

  return {
    text:
      `Saya belum menemukan kecocokan langsung untuk *"${rawInput.trim()}"*, namun saya bisa membantu Anda secara detail untuk topik-topik berikut:\n\n` +
      `• **Simulasi Harga & Stok Live**: ketik misal *"harga tenda 3 hari"*, *"pricelist lengkap"*, *"alat termurah"*\n` +
      `• **Rekomendasi Pemula**: ketik *"rekomendasi alat naik gunung"* atau *"paket camping"*\n` +
      `• **Pembayaran & Syarat**: ketik *"DP 50%"*, *"QRIS"*, *"apakah ada deposit?"*, *"syarat KTP"*\n` +
      `• **Jadwal & Layanan**: ketik *"cara antar ke lokasi"*, *"sewa dadakan hari ini"*, *"cara perpanjang sewa"*, *"batal pesanan"*\n` +
      `• **Jual Beli & Lacak Pesanan**: ketik *"barang bekas"*, *"cek pesanan"*, atau *"cetak invoice"*\n\n` +
      `Atau klik tombol di bawah untuk langsung menanyakan hal tersebut ke Admin WhatsApp kami.`,
    actions: [
      { label: 'Mulai Tutorial Interaktif', type: 'tour', target: '0' },
      { label: 'Pricelist Lengkap', type: 'prompt', target: 'Tampilkan daftar harga lengkap semua alat sewa' },
      ...(directQuestionWa
        ? [{ label: 'Tanya Langsung via WA', type: 'external' as const, target: directQuestionWa }]
        : []),
    ],
  };
}
