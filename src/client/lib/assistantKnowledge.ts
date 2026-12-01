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
  { label: 'Kenalkan Semua Fitur', prompt: 'Kenalkan semua fitur website ini secara detail' },
  { label: 'Cara Sewa & Diskon', prompt: 'Bagaimana cara sewa dan diskon multi-hari?' },
  { label: 'Cek Harga Alat', prompt: 'Daftar harga sewa alat dan stok tersedia' },
  { label: 'Pembayaran & DP 50%', prompt: 'Bagaimana metode pembayaran lunas dan DP 50%?' },
  { label: 'Syarat & Jaminan', prompt: 'Apa syarat sewa, jaminan, dan apakah ada deposit?' },
  { label: 'Cek Pesanan & Invoice', prompt: 'Bagaimana cara cek pesanan dan cetak invoice?' },
];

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

function formatCatalogItemLine(item: CatalogItemDTO, durasiHari: number): string {
  const stokText =
    item.stok_tersedia > 0 ? `Tersedia ${item.stok_tersedia} unit` : 'Sedang habis di tanggal ini';
  const baseLine = `• **${item.nama}** (${item.kategori}) - ${formatRupiah(item.harga_per_hari)}/hr (${stokText})`;

  const extraParts: string[] = [];
  if (item.harga_hari_2 != null) {
    extraParts.push(`Hari ke-2 +${formatRupiah(item.harga_hari_2)}`);
  }
  if (item.harga_hari_3_dst != null) {
    extraParts.push(`Hari ke-3+ +${formatRupiah(item.harga_hari_3_dst)}/hr`);
  }
  if (durasiHari >= 2) {
    const total = calculateTieredItemRentalCost(item, durasiHari);
    const hemat = calculateTieredItemSavings(item, durasiHari);
    extraParts.push(
      `Estimasi ${durasiHari} hr: ${formatRupiah(total)}${hemat > 0 ? ` (hemat ${formatRupiah(hemat)})` : ''}`
    );
  }

  return extraParts.length > 0 ? `${baseLine}\n  ${extraParts.join(' | ')}` : baseLine;
}

function formatMarketplaceLine(p: MpProduct): string {
  const kondisi = p.kondisi === 'BARU' ? 'Baru' : 'Bekas';
  return `• **${p.nama}** [${kondisi}] - ${formatRupiah(p.harga)} (Stok: ${p.stok}, Terjual: ${p.terjual})`;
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

export function buildWelcomeMessage(ctx: AssistantContext): AssistantReply {
  const storeName = ctx.settings.nama_usaha?.trim() || 'Forest Adventure';
  return {
    text:
      `Halo! Saya **Asisten Pintar ${storeName}**.\n\n` +
      `Saya bisa memandu Anda secara **interaktif klik-per-klik** menggunakan website ini dari awal sampai akhir, sekaligus menjawab pertanyaan seputar harga & stok alat live, barang jual beli, DP 50% / Lunas, hingga cek pesanan & invoice.\n\n` +
      `Klik tombol **Mulai Tutorial Interaktif** di bawah untuk tur panduan langsung, atau ketik pertanyaan Anda!`,
    actions: [
      { label: 'Mulai Tutorial Interaktif', type: 'tour', target: '0' },
      { label: 'Lihat Katalog Sewa', type: 'route', target: '/katalog' },
    ],
  };
}

export function generateAssistantReply(rawInput: string, ctx: AssistantContext): AssistantReply {
  const q = normalizeQuery(rawInput);
  const storeName = ctx.settings.nama_usaha?.trim() || 'Forest Adventure';
  const waUrl = ctx.whatsappUrl;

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
        `Siap! Saya sudah menyiapkan **Tutorial Interaktif Klik-per-Klik (8 Langkah)** yang akan langsung menyorot tombol dan halaman penting dari awal sampai akhir:\n\n` +
        `1. Beranda & Navigasi Utama\n` +
        `2. Pilih Tanggal & Cari Alat di Katalog\n` +
        `3. Cek Stok Live, Diskon Multi-Hari & Tambah Alat\n` +
        `4. Atur Keranjang & Durasi Sewa\n` +
        `5. Checkout, Bayar Lunas 100% / DP 50% & QRIS\n` +
        `6. Bursa Jual Beli Baru & Bekas\n` +
        `7. Cek Status Pesanan & Cetak Invoice PDF\n` +
        `8. Bantuan Cepat Asisten\n\n` +
        `Klik tombol di bawah untuk langsung memulai!`,
      actions: [
        { label: 'Mulai Tutorial Interaktif', type: 'tour', target: '0' },
      ],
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
        `Berikut panduan lengkap semua fitur yang tersedia di website **${storeName}**:\n\n` +
        `1. **Beranda (/)**\n` +
        `Menampilkan ringkasan layanan, perlengkapan pilihan, dan panduan langkah penyewaan.\n\n` +
        `2. **Katalog Sewa Live (/katalog)**\n` +
        `Cek ketersediaan stok unit secara real-time sesuai Tanggal Ambil dan Tanggal Kembali yang Anda pilih. Tersedia filter kategori, pencarian nama alat, pengurutan harga, dan otomatis menghitung diskon tarif bertingkat untuk sewa lebih dari 1 hari.\n\n` +
        `3. **Keranjang & Pengaturan Durasi**\n` +
        `Klik tombol Keranjang di kanan atas untuk mengubah jumlah unit, mengatur Tanggal Ambil, dan memilih durasi sewa (preset cepat 1/2/3/5/7 hari atau tombol -/+).\n\n` +
        `4. **Checkout Fleksibel (Lunas 100% atau DP 50%)**\n` +
        `Pilih ambil langsung di toko (Gratis) atau diantar ke lokasi, bayar via QRIS otomatis atau Transfer Bank, lalu unggah bukti bayar. Stok langsung terkunci dan konfirmasi WhatsApp terbuka otomatis.\n\n` +
        `5. **Bursa Jual Beli (/marketplace)**\n` +
        `Jual beli perlengkapan outdoor kondisi Baru maupun Bekas berkualitas dengan filter kategori, kondisi, rentang harga, detail foto produk, dan tombol langsung Beli via WhatsApp.\n\n` +
        `6. **Cek Pesanan & Invoice Resmi (/cek-pesanan)**\n` +
        `Lacak status pesanan kapan saja menggunakan Kode Pesanan atau Nomor WhatsApp, serta buka dan cetak Invoice resmi dalam format siap simpan/PDF.\n\n` +
        `7. **Mode Tampilan Gelap/Terang**\n` +
        `Tersedia tombol pengatur tema (Terang, Gelap, atau Otomatis) di bagian navigasi atas.`,
      actions: [
        { label: 'Mulai Tutorial Interaktif', type: 'tour', target: '0' },
        { label: 'Buka Katalog Sewa', type: 'route', target: '/katalog' },
        { label: 'Buka Jual Beli', type: 'route', target: '/marketplace' },
        { label: 'Cek Pesanan', type: 'route', target: '/cek-pesanan' },
      ],
    };
  }

  // 2. Cara sewa & diskon multi-hari
  if (
    includesAny(q, [
      'cara sewa',
      'cara pesan',
      'cara booking',
      'langkah sewa',
      'bagaimana sewa',
      'gimana sewa',
      'diskon',
      'multi hari',
      'bertingkat',
      'lebih dari 1 hari',
      'sewa 2 hari',
      'sewa 3 hari',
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
      ? `\n\nContoh tarif bertingkat pada **${sampleItem.nama}**:\n` +
        `• Hari ke-1: ${formatRupiah(sampleItem.harga_per_hari)}\n` +
        `• Hari ke-2: +${formatRupiah(sampleItem.harga_hari_2 ?? sampleItem.harga_per_hari)}\n` +
        `• Hari ke-3 dst.: +${formatRupiah(sampleItem.harga_hari_3_dst ?? sampleItem.harga_hari_2 ?? sampleItem.harga_per_hari)}/hari`
      : '';

    return {
      text:
        `**${title}**\n\n` +
        `${stepsText}\n\n` +
        `**Sistem Diskon Sewa Multi-Hari:**\n` +
        `Semakin lama durasi sewa, tarif harian berikutnya otomatis lebih hemat dibanding hari pertama. Nominal hemat langsung dihitung otomatis di Katalog dan Keranjang.` +
        sampleText,
      actions: [
        { label: 'Mulai Pilih Alat', type: 'route', target: '/katalog' },
        { label: 'Pembayaran & DP 50%', type: 'prompt', target: 'Bagaimana metode pembayaran lunas dan DP 50%?' },
      ],
    };
  }

  // 3. Pembayaran, DP 50%, QRIS, Transfer Bank, Rekening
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
    ])
  ) {
    const bankInfo = ctx.settings.info_rekening?.trim()
      ? `\n\n**Info Rekening Transfer:**\n${ctx.settings.info_rekening.trim()}`
      : ctx.settings.nama_bank && ctx.settings.nomor_rekening
        ? `\n\n**Info Rekening Transfer:**\n• Bank: ${ctx.settings.nama_bank}\n• No. Rekening: ${ctx.settings.nomor_rekening}${
            ctx.settings.atas_nama_rekening ? `\n• Atas Nama: ${ctx.settings.atas_nama_rekening}` : ''
          }`
        : '';

    return {
      text:
        `**Pilihan & Metode Pembayaran di ${storeName}:**\n\n` +
        `1. **Bayar Lunas (100%)**\n` +
        `Bayar penuh di awal saat checkout. Status invoice menjadi Lunas setelah diverifikasi petugas.\n\n` +
        `2. **Bayar DP (50%)**\n` +
        `Cukup bayar 50% di awal untuk langsung mengunci stok alat. Sisa 50% dapat dilunasi saat pengambilan alat (tunai, QRIS, atau transfer) dan petugas akan mencatat pelunasannya pada invoice Anda.\n\n` +
        `**Cara Membayar saat Checkout:**\n` +
        `• **QRIS Otomatis**: Kode QRIS tampil langsung dengan nominal tagihan (Lunas 100% atau DP 50%) yang sudah terisi otomatis.\n` +
        `• **Transfer Bank**: Transfer sesuai nominal tagihan lalu unggah foto/screenshot bukti bayar.\n` +
        `• Setelah klik kirim pesanan, **Invoice resmi langsung terbit** dan WhatsApp admin otomatis terbuka untuk konfirmasi cepat.` +
        bankInfo,
      actions: [
        { label: 'Cek Syarat & Jaminan', type: 'prompt', target: 'Apa syarat sewa, jaminan, dan apakah ada deposit?' },
        { label: 'Buka Katalog', type: 'route', target: '/katalog' },
      ],
    };
  }

  // 4. Syarat sewa, jaminan identitas, deposit, denda, pembatalan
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
      'batal',
      'cancel',
      'aturan',
    ])
  ) {
    const termsLines = stripHtmlToLines(ctx.settings.syarat_sewa);
    const termsPreview =
      termsLines.length > 0
        ? `\n\n**Ketentuan Sewa Resmi Toko:**\n` +
          termsLines
            .slice(0, 8)
            .map((line) => (line.startsWith('•') || /^\d+\./.test(line) ? line : `• ${line}`))
            .join('\n')
        : '';

    return {
      text:
        `**Syarat, Jaminan & Kebijakan Deposit:**\n\n` +
        `• **Tanpa Deposit Uang**: Penyewaan di ${storeName} **tidak memerlukan uang deposit**.\n` +
        `• **Jaminan Identitas Asli**: Penyewa cukup menitipkan 1 dokumen identitas asli yang masih berlaku (**KTP / SIM / Kartu Pelajar / KTM**) saat pengambilan alat. Identitas dikembalikan penuh saat semua alat kembali dalam kondisi baik.` +
        termsPreview,
      actions: [
        { label: 'Pembayaran & DP 50%', type: 'prompt', target: 'Bagaimana metode pembayaran lunas dan DP 50%?' },
        ...(waUrl ? [{ label: 'Tanya Admin WA', type: 'external' as const, target: waUrl }] : []),
      ],
    };
  }

  // 5. Cek pesanan, lacak status, invoice / nota / PDF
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
        `**Cara Cek Pesanan & Cetak Invoice Resmi:**\n\n` +
        `1. Buka halaman **Cek Pesanan** melalui menu navigasi atas.\n` +
        `2. Masukkan **Kode Pesanan** (contoh: \`ATC-XXXXX\`) atau **Nomor WhatsApp** yang Anda gunakan saat memesan.\n` +
        `3. Anda bisa langsung melihat status terbaru pesanan (*Menunggu Konfirmasi*, *Dikonfirmasi*, *Sedang Disewa*, atau *Selesai*), rincian item, serta sisa tagihan jika memilih DP 50%.\n` +
        `4. Klik tombol **Lihat Invoice** untuk membuka nota resmi dan mencetak atau menyimpannya sebagai PDF.`,
      actions: [
        { label: 'Buka Halaman Cek Pesanan', type: 'route', target: '/cek-pesanan' },
        ...(waUrl ? [{ label: 'Hubungi Admin WA', type: 'external' as const, target: waUrl }] : []),
      ],
    };
  }

  // 6. Pengantaran, ambil di toko, alamat, lokasi, jam buka, kontak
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
    ])
  ) {
    const alamat = ctx.settings.alamat_toko?.trim() || 'Lihat di bagian Kontak / Google Maps pada footer website.';
    const jam = ctx.settings.jam_operasional?.trim() || 'Setiap hari (hubungi admin WA untuk konfirmasi jam ambil).';
    const mapsUrl = ctx.settings.link_google_maps?.trim()
      ? /^https?:\/\//i.test(ctx.settings.link_google_maps.trim())
        ? ctx.settings.link_google_maps.trim()
        : `https://${ctx.settings.link_google_maps.trim()}`
      : '';

    const actions: AssistantAction[] = [];
    if (waUrl) actions.push({ label: 'Chat Admin WhatsApp', type: 'external', target: waUrl });
    if (mapsUrl) actions.push({ label: 'Buka Google Maps', type: 'external', target: mapsUrl });
    actions.push({ label: 'Lihat Katalog', type: 'route', target: '/katalog' });

    return {
      text:
        `**Pengambilan, Pengantaran & Lokasi ${storeName}:**\n\n` +
        `• **Ambil di Toko (Basecamp)**: Gratis, langsung ambil alat sesuai jadwal sewa.\n` +
        `• **Diantar ke Lokasi**: Pilih opsi *Diantar ke lokasi* saat checkout dan lengkapi alamat pengiriman (koordinasi ongkir/kurir melalui WhatsApp admin).\n\n` +
        `**Informasi Toko:**\n` +
        `• **Alamat**: ${alamat}\n` +
        `• **Jam Operasional**: ${jam}` +
        (ctx.settings.instagram_url?.trim() ? `\n• **Instagram**: ${ctx.settings.instagram_url.trim()}` : ''),
      actions,
    };
  }

  // 7. Keranjang & ubah durasi sewa
  if (includesAny(q, ['keranjang', 'cart', 'durasi', 'ubah tanggal', 'tambah alat', 'checkout'])) {
    return {
      text:
        `**Cara Mengatur Keranjang & Durasi Sewa:**\n\n` +
        `• Klik tombol **Tambah** pada alat yang diinginkan di halaman Katalog.\n` +
        `• Buka **Keranjang** di pojok kanan atas (saat ini ada **${ctx.cartCount} unit** di keranjang Anda).\n` +
        `• Di dalam Keranjang, Anda bisa langsung mengubah **Tanggal Ambil**, memilih cepat durasi sewa (**1, 2, 3, 5, atau 7 hari**), atau menambah/mengurangi hari dengan tombol **- / +**.\n` +
        `• Setelah cocok, klik **Lanjut ke Checkout**, lengkapi data pemesan, pilih Lunas 100% atau DP 50%, lalu kirim pesanan.`,
      actions: [
        { label: 'Buka Katalog Sewa', type: 'route', target: '/katalog' },
      ],
    };
  }

  // 8. Cek produk spesifik di Jual Beli atau pertanyaan umum tentang Jual Beli (Baru/Bekas)
  const isMarketplaceIntent = includesAny(q, [
    'jual',
    'beli',
    'bekas',
    'second',
    'seken',
    'baru',
    'bursa',
    'marketplace',
  ]);

  const stopWords = new Set([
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
    'bekas',
    'baru',
    'second',
  ]);
  const searchTokens = q.split(' ').filter((w) => w.length >= 2 && !stopWords.has(w));

  const matchedMarketplace =
    searchTokens.length > 0
      ? ctx.marketplaceProducts.filter((p) => {
          const hay = `${p.nama} ${p.category?.nama || ''} ${p.kondisi} ${p.deskripsi || ''}`.toLowerCase();
          return searchTokens.some((tok) => hay.includes(tok));
        })
      : [];

  const matchedCatalog =
    searchTokens.length > 0
      ? ctx.catalogItems.filter((it) => {
          const hay = `${it.nama} ${it.kategori} ${it.deskripsi || ''}`.toLowerCase();
          return searchTokens.some((tok) => hay.includes(tok));
        })
      : [];

  if (isMarketplaceIntent) {
    let mpList = matchedMarketplace;
    if (mpList.length === 0) {
      if (q.includes('bekas') || q.includes('second') || q.includes('seken')) {
        mpList = ctx.marketplaceProducts.filter((p) => p.kondisi === 'BEKAS');
      } else if (q.includes('baru')) {
        mpList = ctx.marketplaceProducts.filter((p) => p.kondisi === 'BARU');
      } else {
        mpList = ctx.marketplaceProducts;
      }
    }

    const preview = mpList.slice(0, 5).map(formatMarketplaceLine).join('\n');
    return {
      text:
        `**Bursa Jual Beli Perlengkapan Outdoor (${storeName}):**\n\n` +
        `Selain menyewakan alat, kami juga menjual perlengkapan outdoor kondisi **Baru** dan **Bekas** terawat.\n` +
        `Cara membeli: buka halaman **Jual Beli**, filter sesuai kategori/kondisi/harga, klik **Detail** untuk melihat foto lengkap, lalu klik **Beli WA** agar langsung terhubung ke admin dengan nama produk otomatis terisi.` +
        (preview
          ? `\n\n**Produk Tersedia (${mpList.length} item):**\n${preview}${mpList.length > 5 ? '\n...dan lainnya di halaman Jual Beli.' : ''}`
          : '\n\nSaat ini belum ada produk yang cocok. Silakan cek halaman Jual Beli atau tanya stok terbaru ke admin WA.'),
      actions: [
        { label: 'Buka Halaman Jual Beli', type: 'route', target: '/marketplace' },
        ...(waUrl ? [{ label: 'Tanya Admin WA', type: 'external' as const, target: waUrl }] : []),
      ],
    };
  }

  // 9. Pencarian spesifik alat sewa di katalog live
  if (matchedCatalog.length > 0) {
    const shown = matchedCatalog.slice(0, 5);
    const lines = shown.map((it) => formatCatalogItemLine(it, ctx.durasiHari)).join('\n');
    const mpBonus =
      matchedMarketplace.length > 0
        ? `\n\n**Juga tersedia di Bursa Jual Beli:**\n` +
          matchedMarketplace.slice(0, 2).map(formatMarketplaceLine).join('\n')
        : '';

    return {
      text:
        `Berikut hasil dari **Katalog Sewa Live** untuk jadwal **${formatTanggalIndo(ctx.tanggalAmbil)} - ${formatTanggalIndo(ctx.tanggalKembali)}** (${ctx.durasiHari} hari):\n\n` +
        `${lines}` +
        (matchedCatalog.length > 5
          ? `\n\nMenampilkan 5 dari ${matchedCatalog.length} alat yang cocok.`
          : '') +
        mpBonus,
      actions: [
        { label: 'Pilih di Katalog', type: 'route', target: '/katalog' },
        ...(matchedMarketplace.length > 0
          ? [{ label: 'Lihat di Jual Beli', type: 'route' as const, target: '/marketplace' }]
          : []),
      ],
    };
  }

  if (matchedMarketplace.length > 0) {
    const lines = matchedMarketplace.slice(0, 5).map(formatMarketplaceLine).join('\n');
    return {
      text: `Produk berikut ditemukan di **Bursa Jual Beli**:\n\n${lines}`,
      actions: [{ label: 'Buka Jual Beli', type: 'route', target: '/marketplace' }],
    };
  }

  // 10. Daftar harga & stok katalog secara umum
  if (includesAny(q, ['harga', 'daftar', 'katalog', 'stok', 'tarif', 'biaya', 'list', 'alat'])) {
    if (ctx.catalogItems.length === 0) {
      return {
        text:
          `Data katalog sedang dimuat. Anda dapat membuka halaman **Katalog Sewa** secara langsung untuk melihat daftar alat lengkap beserta stok per tanggal.`,
        actions: [{ label: 'Buka Katalog Sewa', type: 'route', target: '/katalog' }],
      };
    }

    const byCategory = new Map<string, { count: number; minPrice: number }>();
    for (const item of ctx.catalogItems) {
      const cat = item.kategori || 'Lainnya';
      const prev = byCategory.get(cat);
      if (!prev) {
        byCategory.set(cat, { count: 1, minPrice: item.harga_per_hari });
      } else {
        byCategory.set(cat, {
          count: prev.count + 1,
          minPrice: Math.min(prev.minPrice, item.harga_per_hari),
        });
      }
    }

    const summaryLines = Array.from(byCategory.entries())
      .map(
        ([cat, info]) =>
          `• **${cat}** (${info.count} alat) - mulai ${formatRupiah(info.minPrice)}/hari`
      )
      .join('\n');

    return {
      text:
        `**Ringkasan Katalog Sewa Live (${ctx.catalogItems.length} alat)**\n` +
        `Jadwal aktif: ${formatTanggalIndo(ctx.tanggalAmbil)} - ${formatTanggalIndo(ctx.tanggalKembali)} (${ctx.durasiHari} hari)\n\n` +
        `${summaryLines}\n\n` +
        `Ingin cek harga dan stok spesifik? Ketik langsung nama alatnya, misalnya: *"harga tenda"*, *"carrier"*, *"kompor"*, atau *"sleeping bag"*.`,
      actions: [
        { label: 'Buka Katalog Lengkap', type: 'route', target: '/katalog' },
        { label: 'Lihat Cara Sewa & Diskon', type: 'prompt', target: 'Bagaimana cara sewa dan diskon multi-hari?' },
      ],
    };
  }

  // 11. Sapaan & Terima kasih
  if (includesAny(q, ['halo', 'hai', 'hello', 'hi', 'permisi', 'assalamualaikum', 'pagi', 'siang', 'sore', 'malam'])) {
    return buildWelcomeMessage(ctx);
  }

  if (includesAny(q, ['terima kasih', 'makasih', 'thanks', 'thank you', 'oke', 'sip', 'mantap'])) {
    return {
      text:
        `Sama-sama! Jika masih ada pertanyaan lain seputar sewa alat, jual beli, pembayaran, atau cek pesanan di **${storeName}**, silakan tanyakan kapan saja.`,
      actions: [
        { label: 'Buka Katalog', type: 'route', target: '/katalog' },
        ...(waUrl ? [{ label: 'Chat Admin WA', type: 'external' as const, target: waUrl }] : []),
      ],
    };
  }

  // 12. Fallback cerdas dengan tombol WA yang membawa pertanyaan user
  const directQuestionWa = buildWaLinkWithMessage(
    waUrl,
    `Halo ${storeName}, saya ingin bertanya: ${rawInput.trim()}`
  );

  return {
    text:
      `Maaf, saya belum menemukan jawaban spesifik untuk *"${rawInput.trim()}"*.\n\n` +
      `Saya bisa membantu Anda dengan cepat untuk hal-hal berikut:\n` +
      `• **Kenalkan semua fitur** website\n` +
      `• **Cek harga & stok alat** (contoh: ketik *"harga tenda"*, *"kompor"*, *"tas"*)\n` +
      `• **Cara sewa, diskon multi-hari, & pembayaran DP 50% / Lunas**\n` +
      `• **Syarat jaminan, pengantaran, & bursa jual beli**\n` +
      `• **Cara cek pesanan & cetak invoice**\n\n` +
      `Atau langsung tanyakan ke Admin kami lewat WhatsApp di bawah ini.`,
    actions: [
      { label: 'Kenalkan Semua Fitur', type: 'prompt', target: 'Kenalkan semua fitur website ini secara detail' },
      { label: 'Cek Harga Alat', type: 'prompt', target: 'Daftar harga sewa alat dan stok tersedia' },
      ...(directQuestionWa
        ? [{ label: 'Tanya Admin via WA', type: 'external' as const, target: directQuestionWa }]
        : []),
    ],
  };
}
