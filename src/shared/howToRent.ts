export interface HowToRentStep {
  judul: string;
  deskripsi: string;
}

export const DEFAULT_HOW_TO_RENT_TITLE = 'Cara sewa alat di Forest Adventure';

export const DEFAULT_HOW_TO_RENT_STEPS: HowToRentStep[] = [
  {
    judul: 'Pilih tanggal & perlengkapan',
    deskripsi:
      'Buka halaman Katalog, tentukan tanggal ambil dan kembali untuk melihat sisa unit yang tersedia, lalu masukkan alat ke keranjang.',
  },
  {
    judul: 'Kirim pesanan & unggah bukti bayar',
    deskripsi:
      'Atur durasi sewa di keranjang, isi data penyewa, lalu unggah bukti pembayaran QRIS untuk langsung menerbitkan kode pesanan dan invoice.',
  },
  {
    judul: 'Konfirmasi via WhatsApp & ambil alat',
    deskripsi:
      'Admin memverifikasi pesanan dan menyiapkan perlengkapan Anda. Sertakan identitas asli (KTP/SIM) saat pengambilan atau pengantaran alat.',
  },
  {
    judul: 'Kembalikan alat & ambil identitas',
    deskripsi:
      'Saat alat dikembalikan tepat waktu dalam kondisi baik dan lengkap, petugas langsung menyerahkan kembali identitas asli Anda.',
  },
];

export function parseHowToRentSteps(raw: string | undefined | null): HowToRentStep[] {
  if (!raw || !raw.trim()) {
    return DEFAULT_HOW_TO_RENT_STEPS;
  }
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const cleaned = parsed
        .filter((item) => item && typeof item === 'object')
        .map((item) => ({
          judul: String(item.judul || '').trim(),
          deskripsi: String(item.deskripsi || '').trim(),
        }))
        .filter((item) => item.judul || item.deskripsi);
      if (cleaned.length > 0) {
        return cleaned;
      }
    }
  } catch {
    // Abaikan jika JSON tidak valid, kembali ke default
  }
  return DEFAULT_HOW_TO_RENT_STEPS;
}
