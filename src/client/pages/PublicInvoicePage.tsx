import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import {
  formatRupiah,
  formatTanggalIndo,
  getPaymentStatusBadgeClass,
  getPaymentStatusLabel,
} from '../lib/format';
import { readAndCompressImageFile } from '../lib/image';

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
      <div className="min-h-screen flex items-center justify-center bg-offwhite text-pine p-6">
        <p className="font-heading font-bold uppercase text-2xl">Memuat dokumen invoice...</p>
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
                    <span className="opacity-75">Melunasi seluruh tagihan sewa + deposit</span>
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
      <article className="print-container max-w-4xl mx-auto bg-white text-pine border border-pine/20 rounded shadow-lg p-4 sm:p-10">
        {/* Kop Usaha */}
        <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 sm:pb-6 border-b-2 border-pine">
          <div className="flex items-start gap-3.5">
            <img
              src="/logo-forest-adventure.png"
              alt="Logo Forest Adventure"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover shrink-0 border border-pine/20"
            />
            <div>
              <p className="font-heading font-extrabold uppercase text-2xl sm:text-4xl tracking-tight text-pine">
                {settings.logo_teks || settings.nama_usaha}
              </p>
              <p className="text-xs sm:text-sm text-pine/80 mt-1 max-w-md">{settings.alamat_usaha}</p>
              <p className="text-xs text-pine/80 mt-0.5 tabular-nums">
                WhatsApp: {settings.kontak_wa} | Email: {settings.email_usaha}
              </p>
            </div>
          </div>

          <div className="sm:text-right">
            <h1 className="font-heading font-extrabold uppercase text-2xl sm:text-3xl tracking-wide text-pine">
              INVOICE {invoice.jenis === 'TAMBAHAN' ? 'TAMBAHAN' : 'SEWA ALAT'}
            </h1>
            <p className="font-bold text-sm tabular-nums mt-0.5">{invoice.nomor}</p>
            {invoice.revisi_ke > 0 && (
              <p className="text-xs font-semibold text-pine/75">Revisi ke-{invoice.revisi_ke}</p>
            )}
            <div className="mt-2">
              <span
                className={`inline-block px-3 py-1 rounded text-xs font-bold uppercase tracking-wider ${getPaymentStatusBadgeClass(
                  invoice.status_pembayaran
                )}`}
              >
                {getPaymentStatusLabel(invoice.status_pembayaran)}
              </span>
            </div>
          </div>
        </header>

        {/* Data Pelanggan & Metadata Invoice */}
        <section className="py-4 sm:py-5 grid grid-cols-1 sm:grid-cols-2 gap-4 border-b border-pine/15 text-xs sm:text-sm">
          <div>
            <span className="text-xs font-bold uppercase text-pine/70 block">Ditagihkan kepada</span>
            <p className="font-bold text-base mt-0.5">{order.customer?.nama}</p>
            <p className="tabular-nums text-pine/80">WhatsApp: {order.customer?.whatsapp}</p>
            <p className="text-xs text-pine/75 mt-1">
              Metode penerimaan:{' '}
              {order.metode_penerimaan === 'ANTAR_KE_LOKASI'
                ? 'Antar ke lokasi'
                : 'Ambil di toko (Basecamp)'}
            </p>
            {order.metode_penerimaan === 'ANTAR_KE_LOKASI' && order.alamat_pengantaran && (
              <p className="text-xs text-pine/75 mt-0.5 break-words">
                Alamat pengantaran: <strong>{order.alamat_pengantaran}</strong>
              </p>
            )}
            <p className="text-xs text-pine/75 mt-0.5">
              Metode pembayaran:{' '}
              <strong>
                {order.opsi_pembayaran === 'QRIS'
                  ? 'QRIS'
                  : order.opsi_pembayaran === 'LUNAS'
                    ? 'Bayar Lunas (100%)'
                    : 'Bayar DP (50%)'}
              </strong>
            </p>
            <p className="text-xs text-pine/75 mt-0.5">
              Dokumen jaminan: <strong>{order.jenis_jaminan || 'KTP Asli'}</strong>
            </p>
          </div>

          <div className="sm:text-right space-y-1 tabular-nums">
            <div>
              <span className="text-xs text-pine/70">Kode pesanan: </span>
              <strong>{order.kode}</strong>
            </div>
            <div>
              <span className="text-xs text-pine/70">Tanggal terbit: </span>
              <strong>{formatTanggalIndo(invoice.tanggal_terbit)}</strong>
            </div>
            <div>
              <span className="text-xs text-pine/70">Jatuh tempo: </span>
              <strong>{formatTanggalIndo(invoice.jatuh_tempo)}</strong>
            </div>
            <div>
              <span className="text-xs text-pine/70">Periode sewa: </span>
              <strong>
                {formatTanggalIndo(order.tanggal_ambil)} s/d{' '}
                {formatTanggalIndo(order.tanggal_kembali)} ({order.durasi_hari} hari)
              </strong>
            </div>
          </div>
        </section>

        {/* Tabel Item */}
        <section className="py-4 sm:py-5">
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border-collapse min-w-[380px]">
              <thead>
                <tr className="border-b-2 border-pine text-left text-xs uppercase font-bold">
                  <th className="py-2.5 pr-2">Nama alat / deskripsi</th>
                  <th className="py-2.5 px-2 text-right">Qty</th>
                  <th className="py-2.5 px-2 text-right">Harga / hr</th>
                  <th className="py-2.5 px-2 text-right">Durasi</th>
                  <th className="py-2.5 pl-2 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-pine/15 tabular-nums">
                {invoice.invoice_items?.map((item: any) => (
                  <tr key={item.id}>
                    <td className="py-3 pr-2 font-medium">{item.deskripsi}</td>
                    <td className="py-3 px-2 text-right">{item.qty}</td>
                    <td className="py-3 px-2 text-right">{formatRupiah(item.harga_satuan)}</td>
                    <td className="py-3 px-2 text-right">{item.jumlah_hari} hari</td>
                    <td className="py-3 pl-2 text-right font-semibold">
                      {formatRupiah(item.jumlah)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Ringkasan Biaya & Status Deposit */}
        <section className="py-4 sm:py-5 border-t-2 border-pine grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6">
          <div className="md:col-span-6 space-y-3 text-xs sm:text-sm">
            <div className="p-3.5 rounded bg-offwhite border border-pine/15">
              <span className="block font-bold uppercase text-xs">Status uang deposit</span>
              <p className="font-semibold mt-0.5">{getDepositLabel(invoice.status_deposit)}</p>
              {invoice.alasan_potongan_deposit && (
                <p className="text-xs text-pine/80 mt-1">{invoice.alasan_potongan_deposit}</p>
              )}
            </div>

            <div className="p-3.5 rounded bg-offwhite border border-pine/15">
              <span className="block font-bold uppercase text-xs">Informasi pembayaran</span>
              <p className="mt-1 leading-relaxed break-words">{settings.info_rekening}</p>
            </div>
          </div>

          <div className="md:col-span-6 space-y-2 text-xs sm:text-sm tabular-nums">
            <div className="flex justify-between gap-2">
              <span>Subtotal sewa</span>
              <span className="font-semibold">{formatRupiah(invoice.subtotal)}</span>
            </div>
            {invoice.biaya_antar > 0 && (
              <div className="flex justify-between gap-2">
                <span>Biaya pengantaran</span>
                <span className="font-semibold">{formatRupiah(invoice.biaya_antar)}</span>
              </div>
            )}
            {invoice.diskon > 0 && (
              <div className="flex justify-between gap-2 text-brandgreen">
                <span>Potongan diskon</span>
                <span className="font-semibold">- {formatRupiah(invoice.diskon)}</span>
              </div>
            )}
            {invoice.deposit > 0 && (
              <div className="flex justify-between gap-2">
                <span>Deposit jaminan (dikembalikan saat selesai)</span>
                <span className="font-semibold">{formatRupiah(invoice.deposit)}</span>
              </div>
            )}
            {invoice.denda > 0 && (
              <div className="flex justify-between gap-2 text-brandred">
                <span>Denda keterlambatan</span>
                <span className="font-semibold">{formatRupiah(invoice.denda)}</span>
              </div>
            )}
            {invoice.biaya_kerusakan > 0 && (
              <div className="flex justify-between gap-2 text-brandred">
                <span>Biaya kerusakan / penggantian unit</span>
                <span className="font-semibold">{formatRupiah(invoice.biaya_kerusakan)}</span>
              </div>
            )}

            <div className="pt-2 border-t border-pine flex justify-between items-baseline text-base gap-2">
              <strong className="font-heading uppercase text-lg sm:text-xl">Total tagihan</strong>
              <strong className="font-heading text-xl sm:text-2xl">
                {formatRupiah(invoice.total)}
              </strong>
            </div>
            <div className="flex justify-between text-brandgreen gap-2">
              <span>Total sudah dibayar</span>
              <strong>{formatRupiah(invoice.total_dibayar)}</strong>
            </div>
            <div className="pt-2 border-t border-pine/20 flex justify-between items-baseline text-base gap-2">
              <strong className="font-heading uppercase text-lg sm:text-xl">Sisa tagihan</strong>
              <strong className="font-heading text-xl sm:text-2xl text-brandred">
                {formatRupiah(invoice.sisa_tagihan)}
              </strong>
            </div>
          </div>
        </section>

        {/* Riwayat Pembayaran & Bukti Transaksi */}
        {invoice.payments && invoice.payments.length > 0 && (
          <section className="py-4 border-t border-pine/15">
            <h2 className="font-heading font-bold uppercase text-lg mb-2">
              Riwayat pembayaran & bukti transaksi
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border-collapse tabular-nums min-w-[360px]">
                <thead>
                  <tr className="border-b border-pine/15 text-left">
                    <th className="py-1.5 pr-2">Tanggal</th>
                    <th className="py-1.5 px-2">Metode</th>
                    <th className="py-1.5 px-2">Catatan</th>
                    <th className="py-1.5 px-2">Bukti</th>
                    <th className="py-1.5 pl-2 text-right">Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine/10">
                  {invoice.payments.map((p: any) => (
                    <tr key={p.id}>
                      <td className="py-2 pr-2">{formatTanggalIndo(p.tanggal)}</td>
                      <td className="py-2 px-2 font-semibold">{p.metode}</td>
                      <td className="py-2 px-2 text-pine/80">{p.catatan || '-'}</td>
                      <td className="py-2 px-2">
                        {p.bukti_bayar ? (
                          <button
                            type="button"
                            onClick={() => setPreviewProofModal(p.bukti_bayar)}
                            className="no-print px-2.5 py-1 rounded bg-pine text-offwhite text-[11px] font-bold hover:opacity-90"
                          >
                            Lihat bukti
                          </button>
                        ) : (
                          <span className="text-pine/50">-</span>
                        )}
                      </td>
                      <td className="py-2 pl-2 text-right font-bold">{formatRupiah(p.nominal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Syarat & Ketentuan Sewa */}
        <footer className="mt-6 pt-4 border-t border-pine/20 text-xs text-pine/80">
          <p className="font-bold uppercase mb-1">Syarat dan ketentuan sewa:</p>
          <p className="whitespace-pre-line leading-relaxed">{settings.syarat_sewa}</p>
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
