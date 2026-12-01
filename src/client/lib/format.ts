const IDR_NUMBER_FORMATTER = new Intl.NumberFormat('id-ID');

/**
 * Format integer Rupiah menjadi teks Rp X.XXX menggunakan singleton Intl.NumberFormat.
 */
export function formatRupiah(nominal: number): string {
  const n = Math.round(Number(nominal || 0));
  return `Rp ${IDR_NUMBER_FORMATTER.format(n)}`;
}

/**
 * Format tanggal YYYY-MM-DD menjadi "15 Nov 2026".
 */
export function formatTanggalIndo(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const parts = dateStr.slice(0, 10).split('-');
  if (parts.length !== 3) return dateStr;
  const bulan = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  const idx = parseInt(parts[1], 10) - 1;
  return `${parseInt(parts[2], 10)} ${bulan[idx] || parts[1]} ${parts[0]}`;
}

/**
 * Format timestamp ISO menjadi tanggal + jam WIB.
 */
export function formatWaktuIndo(isoStr?: string | Date | null): string {
  if (!isoStr) return '-';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return String(isoStr);
  return d.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Normalisasi nomor WhatsApp ke format internasional 628... untuk wa.me
 */
export function normalizeWhatsAppNumber(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

/**
 * Mengisi variabel pada template pesan WhatsApp dan membuat URL wa.me
 */
export function buildWhatsAppUrl(
  phone: string,
  template: string,
  vars: Record<string, string>
): string {
  const cleanPhone = normalizeWhatsAppNumber(phone);
  let message = template || '';
  for (const [key, val] of Object.entries(vars)) {
    message = message.replace(new RegExp(`\\{${key}\\}`, 'g'), val);
  }
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Label Bahasa Indonesia yang rapi untuk status pesanan
 */
export function getOrderStatusLabel(status: string): string {
  const map: Record<string, string> = {
    MENUNGGU_KONFIRMASI: 'Menunggu konfirmasi',
    DIKONFIRMASI: 'Dikonfirmasi',
    SEDANG_DISEWA: 'Sedang disewa',
    TERLAMBAT: 'Terlambat',
    SELESAI: 'Selesai',
    DITOLAK: 'Ditolak',
    DIBATALKAN: 'Dibatalkan',
  };
  return map[status] || status;
}

/**
 * Kelas warna semantik untuk badge status pesanan
 */
export function getOrderStatusBadgeClass(status: string): string {
  switch (status) {
    case 'MENUNGGU_KONFIRMASI':
      return 'bg-amber/20 text-pine dark:bg-amber/30 dark:text-offwhite border border-amber';
    case 'DIKONFIRMASI':
      return 'bg-brandgreen/15 text-brandgreen dark:bg-brandgreen/30 dark:text-offwhite border border-brandgreen';
    case 'SEDANG_DISEWA':
      return 'bg-pine text-offwhite dark:bg-offwhite dark:text-pine border border-pine';
    case 'SELESAI':
      return 'bg-brandgreen text-offwhite border border-brandgreen';
    case 'TERLAMBAT':
    case 'DITOLAK':
    case 'DIBATALKAN':
      return 'bg-brandred text-offwhite border border-brandred';
    default:
      return 'bg-offwhite-muted text-pine border border-pine/20';
  }
}

export function getPaymentStatusLabel(status: string): string {
  const map: Record<string, string> = {
    BELUM_DIBAYAR: 'Belum dibayar',
    DIBAYAR_SEBAGIAN: 'Dibayar sebagian',
    LUNAS: 'Lunas',
    BELUM_ADA_INVOICE: 'Belum ada invoice',
  };
  return map[status] || status;
}

export function getPaymentStatusBadgeClass(status: string): string {
  switch (status) {
    case 'LUNAS':
      return 'bg-brandgreen text-offwhite';
    case 'DIBAYAR_SEBAGIAN':
      return 'bg-amber text-pine font-semibold';
    case 'BELUM_DIBAYAR':
      return 'bg-brandred text-offwhite';
    default:
      return 'bg-offwhite-muted text-pine/80 dark:bg-pine-light dark:text-offwhite/80';
  }
}

/**
 * Ekspor array objek ke file CSV dan unduh di browser
 */
export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
