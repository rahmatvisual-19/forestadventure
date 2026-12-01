import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Calendar, Check } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  formatRupiah,
  formatTanggalIndo,
  getPaymentStatusBadgeClass,
  getPaymentStatusLabel,
} from '../lib/format';
import { readAndCompressImageFile } from '../lib/image';
import { normalizeAndSanitizeRichText } from '../lib/richText';
import { PageLoader } from '../components/ui';

export function PublicInvoicePage() {
  const { kode } = useParams<{ kode: string }>();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const token = searchParams.get('token') || '';
  const autoPrint = searchParams.get('print') === '1';

  const [opsiBayar, setOpsiBayar] = useState<'DP' | 'LUNAS'>('LUNAS');
  const [buktiBayar, setBuktiBayar] = useState('');
  const [catatanBayar, setCatatanBayar] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [submittingProof, setSubmittingProof] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);
  const [proofSuccess, setProofSuccess] = useState<string | null>(null);
  const [previewProofModal, setPreviewProofModal] = useState<string | null>(null);

  const invoiceQuery = useQuery({
    queryKey: ['public-invoice', kode, token],
    queryFn: () =>
      apiFetch<{ invoice: any; settings: any }>(
        `/api/public/invoices/${encodeURIComponent(kode || '')}?token=${encodeURIComponent(token)}`
      ),
    enabled: Boolean(kode),
  });

  useEffect(() => {
    if (autoPrint && invoiceQuery.data?.invoice) {
      const timer = setTimeout(() => {
        window.print();
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [autoPrint, invoiceQuery.data]);

  if (invoiceQuery.isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-offwhite dark:bg-pine-dark text-pine dark:text-offwhite p-6">
        <div className="w-full max-w-md">
          <PageLoader
            label="Memuat dokumen invoice..."
            sublabel="Mengambil rincian pesanan dan bukti pembayaran."
          />
        </div>
      </div>
    );
  }

  if (invoiceQuery.isError || !invoiceQuery.data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-offwhite text-pine p-6">
        <div className="max-w-md w-full p-6 rounded bg-offwhite-card border border-brandred text-center">
          <h1 className="font-heading font-extrabold uppercase text-3xl text-brandred">
            Akses invoice ditolak atau tidak ditemukan
          </h1>
          <p className="mt-2 text-sm text-pine/80">
            {(invoiceQuery.error as Error)?.message ||
              'Pastikan Anda membuka tautan lengkap beserta token keamanan yang dikirim oleh admin.'}
          </p>
          <Link
            to="/cek-pesanan"
            className="mt-5 inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded bg-pine text-offwhite font-bold text-sm"
          >
            Cek pesanan Anda
          </Link>
        </div>
      </div>
    );
  }

  const { invoice, settings } = invoiceQuery.data;
  const order = invoice.order;

  const getDepositLabel = (status: string) => {
    if (status === 'DIKEMBALIKAN_PENUH') return 'Dikembalikan penuh';
    if (status === 'DIPOTONG') return 'Dipotong untuk denda/kerusakan';
    return 'Ditahan sementara (dikembalikan saat alat kembali baik)';
  };

  const dpNominal = Math.max(1000, Math.round((invoice.total * 0.5) / 1000) * 1000);
  const canPayDp = invoice.total_dibayar === 0 && invoice.sisa_tagihan > dpNominal;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofError(null);
    setUploadingFile(true);
    try {
      const compressed = await readAndCompressImageFile(file);
      setBuktiBayar(compressed);
    } catch (err: any) {
      setProofError(err.message || 'Gagal membaca file gambar.');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    setProofError(null);
    setProofSuccess(null);
    if (!buktiBayar) {
      setProofError('Silakan pilih foto atau tangkapan layar bukti transaksi terlebih dahulu.');
      return;
    }
    setSubmittingProof(true);
    try {
      await apiFetch(`/api/public/invoices/${encodeURIComponent(invoice.nomor)}/payment-proof`, {
        method: 'POST',
        body: JSON.stringify({
          token,
          opsi_pembayaran: canPayDp ? opsiBayar : 'LUNAS',
          bukti_bayar: buktiBayar,
          catatan: catatanBayar,
        }),
      });
      setBuktiBayar('');
      setCatatanBayar('');
      setProofSuccess('Bukti transaksi berhasil disimpan dan langsung tercatat pada invoice ini.');
      invoiceQuery.refetch();
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    } catch (err: any) {
      setProofError(err.message || 'Gagal mengunggah bukti transaksi.');
    } finally {
      setSubmittingProof(false);
    }
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-offwhite dark:bg-pine-dark py-5 sm:py-6 px-3 sm:px-6 text-pine">
      {/* Toolbar Aksi Layar (Disembunyikan saat cetak A4) */}
      <div className="no-print max-w-4xl mx-auto mb-5 flex flex-wrap items-center justify-between gap-2.5 p-3 sm:p-3.5 rounded bg-pine text-offwhite">
        <div className="flex items-center gap-2.5">
          <Link
            to={`/cek-pesanan?kode=${encodeURIComponent(order.kode)}&whatsapp=${encodeURIComponent(
              order.customer?.whatsapp || ''
            )}`}
            className="min-h-[38px] px-3 py-1.5 rounded border border-offwhite/30 text-xs font-bold flex items-center hover:bg-pine-light"
          >
            Kembali ke pesanan
          </Link>
          <span className="text-xs text-offwhite/80 hidden sm:inline">
            Dokumen resmi siap cetak ukuran A4
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[38px] px-4 py-1.5 rounded bg-amber text-pine font-bold text-xs uppercase tracking-wider hover:bg-amber/90"
          >
            Cetak / Simpan PDF (A4)
          </button>
        </div>
      </div>

      {/* Panel Unggah Bukti Transaksi / Pelunasan (Hanya tampil di layar jika masih ada sisa tagihan) */}
      {invoice.sisa_tagihan > 0 && (
        <section className="no-print max-w-4xl mx-auto mb-5 p-4 sm:p-5 rounded bg-offwhite-card dark:bg-pine-surface text-pine dark:text-offwhite border-2 border-amber shadow">
          <h2 className="font-heading font-extrabold uppercase text-xl sm:text-2xl">
            Unggah bukti transaksi ({canPayDp ? 'Bayar DP 50% atau Lunas 100%' : 'Pelunasan sisa tagihan'})
          </h2>
          <p className="text-xs sm:text-sm text-pine/80 dark:text-offwhite/80 mt-0.5">
            Rekening tujuan: <strong>{settings.info_rekening}</strong>
          </p>

          {proofError && (
            <div role="alert" className="mt-3 p-3 rounded bg-brandred text-offwhite text-xs font-bold">
              {proofError}
            </div>
          )}
          {proofSuccess && (
            <div role="status" className="mt-3 p-3 rounded bg-brandgreen text-offwhite text-xs font-bold">
              {proofSuccess}
            </div>
          )}

          <form onSubmit={handleSubmitProof} className="mt-3 space-y-3">
            {canPayDp && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label
                  className={`flex items-start gap-2.5 p-2.5 rounded border cursor-pointer text-xs ${
                    opsiBayar === 'DP'
                      ? 'bg-amber/15 border-amber'
                      : 'bg-offwhite dark:bg-pine-dark border-pine/25 dark:border-offwhite/20'
                  }`}
                >
                  <input
                    type="radio"
                    name="opsi_bayar_invoice"
                    checked={opsiBayar === 'DP'}
                    onChange={() => setOpsiBayar('DP')}
                    className="w-4 h-4 mt-0.5 accent-amber"
                  />
                  <div>
                    <strong className="block">Bayar DP 50% ({formatRupiah(dpNominal)})</strong>
                    <span className="opacity-75">
                      Sisa {formatRupiah(invoice.total - dpNominal)} dibayar saat ambil alat
                    </span>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 p-2.5 rounded border cursor-pointer text-xs ${
                    opsiBayar === 'LUNAS'
                      ? 'bg-amber/15 border-amber'
                      : 'bg-offwhite dark:bg-pine-dark border-pine/25 dark:border-offwhite/20'
                  }`}
                >
                  <input
                    type="radio"
                    name="opsi_bayar_invoice"
                    checked={opsiBayar === 'LUNAS'}
                    onChange={() => setOpsiBayar('LUNAS')}
                    className="w-4 h-4 mt-0.5 accent-amber"
                  />
                  <div>
                    <strong className="block">Bayar Lunas 100% ({formatRupiah(invoice.sisa_tagihan)})</strong>
                    <span className="opacity-75">Melunasi seluruh tagihan sewa</span>
                  </div>
                </label>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <label htmlFor="inv-bukti-file" className="block text-xs font-bold uppercase mb-1">
                  Pilih foto bukti transaksi *
                </label>
                <input
                  id="inv-bukti-file"
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="w-full text-xs file:mr-2.5 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-bold file:bg-pine file:text-offwhite dark:file:bg-amber dark:file:text-pine cursor-pointer p-1.5 rounded bg-offwhite dark:bg-pine-dark border border-pine/30 dark:border-offwhite/30"
                />
              </div>

              <div className="sm:col-span-4">
                <label htmlFor="inv-catatan-bayar" className="block text-xs font-bold uppercase mb-1">
                  Catatan / nama rekening pengirim
                </label>
                <input
                  id="inv-catatan-bayar"
                  type="text"
                  value={catatanBayar}
                  onChange={(e) => setCatatanBayar(e.target.value)}
                  placeholder="Contoh: Transfer BCA a.n. Bima"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded bg-offwhite dark:bg-pine-dark border border-pine/30 dark:border-offwhite/30 text-xs"
                />
              </div>

              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={submittingProof || uploadingFile}
                  className="w-full min-h-[38px] px-4 py-2 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs uppercase tracking-wider disabled:opacity-50"
                >
                  {submittingProof ? 'Menyimpan...' : 'Kirim bukti transaksi'}
                </button>
              </div>
            </div>

            {buktiBayar && (
              <div className="flex items-center gap-3 p-2 rounded bg-offwhite dark:bg-pine-dark border border-pine/20">
                <img
                  src={buktiBayar}
                  alt="Pratinjau bukti transaksi"
                  className="w-12 h-12 object-cover rounded border border-pine/20"
                />
                <span className="text-xs font-semibold">
                  Gambar bukti transaksi siap dikirim ({canPayDp && opsiBayar === 'DP' ? formatRupiah(dpNominal) : formatRupiah(invoice.sisa_tagihan)})
                </span>
              </div>
            )}
          </form>
        </section>
      )}

      {/* Lembar Invoice A4 */}
      <article className="print-container max-w-[820px] mx-auto bg-[#faf8f3] text-[#1a3326] border border-[#1a3326]/15 rounded-2xl shadow-xl overflow-hidden">
        {/* Header Kop Hijau Hutan Gelap */}
        <header className="bg-[#1b3426] text-[#f7f5ef] px-6 sm:px-9 py-6 sm:py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src={settings.logo_image_url || '/logo-forest-adventure.png'}
              alt={`Logo ${settings.nama_usaha || 'Forest Adventure'}`}
              width={64}
              height={64}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover shrink-0 ring-2 ring-[#d4a44c] bg-[#f7f5ef]"
            />
            <div className="min-w-0">
              <p className="font-heading font-extrabold uppercase text-2xl sm:text-3xl tracking-wide leading-tight text-white">
                {settings.logo_teks || settings.nama_usaha}
              </p>
              {settings.alamat_usaha && (
                <p className="text-xs text-[#f7f5ef]/75 mt-1 leading-snug max-w-md">
                  {settings.alamat_usaha}
                </p>
              )}
              <p className="text-[11px] sm:text-xs text-[#f7f5ef]/70 mt-0.5 tabular-nums">
                {[
                  settings.kontak_wa ? `WhatsApp ${settings.kontak_wa}` : '',
                  settings.email_usaha || '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#f7f5ef]/70">
              INVOICE {invoice.jenis === 'TAMBAHAN' ? 'TAMBAHAN' : 'SEWA ALAT'}
            </p>
            <h1 className="font-heading font-extrabold text-2xl sm:text-3xl tracking-wide text-white tabular-nums mt-0.5">
              {invoice.nomor}
            </h1>
            {invoice.revisi_ke > 0 && (
              <p className="text-[11px] font-semibold text-[#f7f5ef]/75">
                Revisi ke-{invoice.revisi_ke}
              </p>
            )}
            <div className="mt-2.5 flex sm:justify-end">
              <span
                className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider ${
                  invoice.status_pembayaran === 'LUNAS'
                    ? 'bg-[#d8f3dc] text-[#1b4332]'
                    : invoice.status_pembayaran === 'DIBAYAR_SEBAGIAN'
                      ? 'bg-[#f2b01e] text-[#12291c]'
                      : 'bg-[#f8d7da] text-[#842029]'
                }`}
              >
                {invoice.status_pembayaran === 'LUNAS' && (
                  <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                )}
                <span>{getPaymentStatusLabel(invoice.status_pembayaran)}</span>
              </span>
            </div>
          </div>
        </header>

        {/* Isi Dokumen Invoice */}
        <div className="px-5 sm:px-9 py-6 sm:py-7 space-y-5">
          {/* 2 Kartu Info: Ditagihkan Kepada & Detail Invoice */}
          <section className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs sm:text-sm">
            <div className="md:col-span-7 p-4 sm:p-5 rounded-xl bg-[#f1ede2] space-y-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#5c665d] block">
                  Ditagihkan kepada
                </span>
                <p className="font-bold text-lg sm:text-xl text-[#1a3326] mt-0.5 leading-snug">
                  {order.customer?.nama}
                </p>
                <p className="text-xs text-[#5c665d] tabular-nums mt-0.5">
                  WhatsApp {order.customer?.whatsapp}
                </p>
              </div>

              <div className="space-y-1.5 pt-1 text-xs">
                <div className="flex justify-between gap-3">
                  <span className="text-[#5c665d]">Penerimaan</span>
                  <strong className="text-right text-[#1a3326]">
                    {order.metode_penerimaan === 'ANTAR_KE_LOKASI'
                      ? 'Antar ke lokasi'
                      : 'Ambil di toko (Basecamp)'}
                  </strong>
                </div>
                {order.metode_penerimaan === 'ANTAR_KE_LOKASI' && order.alamat_pengantaran && (
                  <div className="flex justify-between gap-3">
                    <span className="text-[#5c665d] shrink-0">Alamat antar</span>
                    <strong className="text-right text-[#1a3326] break-words">
                      {order.alamat_pengantaran}
                    </strong>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <span className="text-[#5c665d]">Pembayaran</span>
                  <strong className="text-right text-[#1a3326]">
                    {order.opsi_pembayaran === 'QRIS'
                      ? 'QRIS'
                      : order.opsi_pembayaran === 'LUNAS'
                        ? 'Bayar Lunas (100%)'
                        : 'Bayar DP (50%)'}
                  </strong>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#5c665d]">Dokumen jaminan</span>
                  <strong className="text-right text-[#1a3326]">
                    {order.jenis_jaminan || 'KTP Asli'}
                  </strong>
                </div>
              </div>
            </div>

            <div className="md:col-span-5 p-4 sm:p-5 rounded-xl bg-[#f1ede2] space-y-3 tabular-nums">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#5c665d] block">
                Detail invoice
              </span>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between gap-3">
                  <span className="text-[#5c665d]">Kode pesanan</span>
                  <strong className="text-[#1a3326]">{order.kode}</strong>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#5c665d]">Tanggal terbit</span>
                  <strong className="text-[#1a3326]">
                    {formatTanggalIndo(invoice.tanggal_terbit)}
                  </strong>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#5c665d]">Jatuh tempo</span>
                  <strong className="text-[#1a3326]">
                    {formatTanggalIndo(invoice.jatuh_tempo)}
                  </strong>
                </div>
              </div>
            </div>
          </section>

          {/* Strip Periode Sewa Hijau Sage */}
          <section className="px-4 sm:px-5 py-3.5 rounded-xl bg-[#e3ece5] flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#455a4c]">
              <Calendar className="w-4 h-4 text-[#1b3426] shrink-0" aria-hidden="true" />
              <span>Periode sewa</span>
            </div>
            <div className="inline-flex items-center gap-2.5 text-sm sm:text-base font-extrabold text-[#1a3326] tabular-nums">
              <span>{formatTanggalIndo(order.tanggal_ambil)}</span>
              <ArrowRight className="w-4 h-4 text-[#c87d2e] shrink-0" aria-hidden="true" />
              <span>{formatTanggalIndo(order.tanggal_kembali)}</span>
            </div>
            <span className="px-3.5 py-1 rounded-full bg-[#1b3426] text-[#f7f5ef] text-xs font-bold tabular-nums">
              {order.durasi_hari} hari
            </span>
          </section>

          {/* Tabel Daftar Alat */}
          <section>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border-collapse min-w-[400px]">
                <thead>
                  <tr className="border-b-2 border-[#1b3426] text-left text-[10px] sm:text-[11px] uppercase tracking-[0.12em] font-bold text-[#5c665d]">
                    <th className="py-2.5 pr-3">Nama alat</th>
                    <th className="py-2.5 px-2 text-center">Qty</th>
                    <th className="py-2.5 px-2 text-right">Harga / hr</th>
                    <th className="py-2.5 px-2 text-right">Durasi</th>
                    <th className="py-2.5 pl-3 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1b3426]/10 tabular-nums">
                  {invoice.invoice_items?.map((item: any) => (
                    <tr key={item.id}>
                      <td className="py-3.5 pr-3 font-bold text-[#1a3326]">{item.deskripsi}</td>
                      <td className="py-3.5 px-2 text-center text-[#3d4d42]">{item.qty}</td>
                      <td className="py-3.5 px-2 text-right text-[#3d4d42]">
                        {formatRupiah(item.harga_satuan)}
                      </td>
                      <td className="py-3.5 px-2 text-right text-[#3d4d42]">
                        {item.jumlah_hari} hari
                      </td>
                      <td className="py-3.5 pl-3 text-right font-extrabold text-[#1a3326]">
                        {formatRupiah(item.jumlah)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Informasi Pembayaran & Ringkasan Total */}
          <section className="pt-2 grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            <div className="md:col-span-5 p-4 sm:p-5 rounded-xl bg-[#f1ede2] space-y-2.5">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#5c665d] block">
                Informasi pembayaran
              </span>
              <p className="text-sm font-bold text-[#1a3326] leading-relaxed whitespace-pre-line break-words">
                {settings.info_rekening || 'Hubungi admin untuk informasi rekening pembayaran.'}
              </p>
              <div className="pt-2.5 border-t border-dashed border-[#1b3426]/20">
                <p className="text-[11px] text-[#5c665d]">
                  Atau bayar tunai di Basecamp saat pengambilan.
                </p>
              </div>
            </div>

            <div className="md:col-span-7 space-y-2.5 text-xs sm:text-sm tabular-nums">
              <div className="flex justify-between gap-2 px-1">
                <span className="text-[#5c665d]">Subtotal sewa</span>
                <span className="font-bold text-[#1a3326]">{formatRupiah(invoice.subtotal)}</span>
              </div>
              {invoice.biaya_antar > 0 && (
                <div className="flex justify-between gap-2 px-1">
                  <span className="text-[#5c665d]">Biaya pengantaran</span>
                  <span className="font-bold text-[#1a3326]">
                    {formatRupiah(invoice.biaya_antar)}
                  </span>
                </div>
              )}
              {invoice.diskon > 0 && (
                <div className="flex justify-between gap-2 px-1 text-[#25663b]">
                  <span>Potongan diskon</span>
                  <span className="font-bold">- {formatRupiah(invoice.diskon)}</span>
                </div>
              )}
              {invoice.denda > 0 && (
                <div className="flex justify-between gap-2 px-1 text-[#b3341f]">
                  <span>Denda keterlambatan</span>
                  <span className="font-bold">{formatRupiah(invoice.denda)}</span>
                </div>
              )}
              {invoice.biaya_kerusakan > 0 && (
                <div className="flex justify-between gap-2 px-1 text-[#b3341f]">
                  <span>Biaya kerusakan / penggantian unit</span>
                  <span className="font-bold">{formatRupiah(invoice.biaya_kerusakan)}</span>
                </div>
              )}

              {/* Highlight Box Total Tagihan */}
              <div className="px-5 py-3.5 rounded-xl bg-[#1b3426] text-white flex items-center justify-between gap-3">
                <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#f7f5ef]/85">
                  Total tagihan
                </span>
                <strong className="font-heading font-extrabold text-2xl sm:text-3xl tracking-wide">
                  {formatRupiah(invoice.total)}
                </strong>
              </div>

              <div className="flex justify-between gap-2 px-1 pt-0.5">
                <span className="text-[#5c665d]">Total sudah dibayar</span>
                <strong className="text-[#1a3326]">{formatRupiah(invoice.total_dibayar)}</strong>
              </div>

              <div className="flex justify-between items-baseline gap-2 px-1 pt-1.5 border-t border-[#1b3426]/10">
                <strong className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#1a3326]">
                  Sisa tagihan
                </strong>
                <strong
                  className={`font-heading font-extrabold text-xl sm:text-2xl ${
                    invoice.sisa_tagihan <= 0 ? 'text-[#25663b]' : 'text-[#b3341f]'
                  }`}
                >
                  {formatRupiah(invoice.sisa_tagihan)}
                </strong>
              </div>
            </div>
          </section>

          {/* Riwayat Pembayaran & Bukti Transaksi */}
          {invoice.payments && invoice.payments.length > 0 && (
            <section className="pt-4 border-t border-[#1b3426]/12">
              <h2 className="font-heading font-extrabold uppercase text-lg tracking-wide text-[#1a3326] mb-3">
                Riwayat pembayaran &amp; bukti transaksi
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse tabular-nums min-w-[420px]">
                  <thead>
                    <tr className="border-b border-[#1b3426]/15 text-left text-[10px] sm:text-[11px] uppercase tracking-[0.12em] font-bold text-[#5c665d]">
                      <th className="py-2 pr-2">Tanggal</th>
                      <th className="py-2 px-2">Metode</th>
                      <th className="py-2 px-2">Catatan</th>
                      <th className="py-2 px-2 text-center">Bukti</th>
                      <th className="py-2 pl-2 text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1b3426]/10">
                    {invoice.payments.map((p: any) => (
                      <tr key={p.id}>
                        <td className="py-3 pr-2 text-[#3d4d42] whitespace-nowrap">
                          {formatTanggalIndo(p.tanggal)}
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap">
                          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#f1ede2] text-[#1a3326] text-[11px] font-bold uppercase">
                            {p.metode}
                          </span>
                        </td>
                        <td className="py-3 px-2 text-[#455a4c] text-xs leading-snug">
                          {p.catatan || '-'}
                        </td>
                        <td className="py-3 px-2 text-center whitespace-nowrap">
                          {p.bukti_bayar ? (
                            <button
                              type="button"
                              onClick={() => setPreviewProofModal(p.bukti_bayar)}
                              className="no-print px-3.5 py-1.5 rounded-full bg-[#1b3426] text-[#f7f5ef] text-[11px] font-bold hover:opacity-90 transition-opacity"
                            >
                              Lihat bukti
                            </button>
                          ) : (
                            <span className="text-[#5c665d]">-</span>
                          )}
                        </td>
                        <td className="py-3 pl-2 text-right font-extrabold text-[#1a3326] whitespace-nowrap">
                          {formatRupiah(p.nominal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Syarat & Ketentuan Sewa */}
          <section className="pt-4 border-t border-[#1b3426]/12">
            <h2 className="font-heading font-extrabold uppercase text-lg tracking-wide text-[#1a3326] mb-2.5">
              Syarat dan ketentuan sewa
            </h2>
            <div
              className="rich-doc-content text-xs text-[#3d4d42] leading-relaxed"
              dangerouslySetInnerHTML={{
                __html: normalizeAndSanitizeRichText(settings.syarat_sewa),
              }}
            />
          </section>
        </div>

        {/* Footer Strip Hijau Hutan Gelap */}
        <footer className="bg-[#1b3426] text-[#f7f5ef]/85 px-6 sm:px-9 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span>
            Terima kasih sudah menyewa di {settings.nama_usaha || 'Forest Adventure'}.
          </span>
          <span className="font-bold tabular-nums text-[#f7f5ef]">{invoice.nomor}</span>
        </footer>
      </article>

      {/* Modal Pratinjau Bukti Transaksi */}
      {previewProofModal && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau bukti transaksi"
          onClick={() => setPreviewProofModal(null)}
        >
          <div
            className="max-w-lg w-full bg-offwhite text-pine rounded-lg overflow-hidden shadow-2xl border border-pine/30"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3.5 bg-pine text-offwhite flex items-center justify-between">
              <h3 className="font-heading font-bold uppercase text-xl">Bukti transaksi pembayaran</h3>
              <button
                type="button"
                onClick={() => setPreviewProofModal(null)}
                className="px-3 py-1 rounded border border-offwhite/30 text-xs font-bold"
              >
                Tutup
              </button>
            </div>
            <div className="p-4 flex justify-center bg-offwhite-muted max-h-[75vh] overflow-y-auto">
              <img
                src={previewProofModal}
                alt="Bukti transaksi penuh"
                className="max-w-full h-auto rounded border border-pine/20"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
