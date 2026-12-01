import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import {
  formatRupiah,
  formatTanggalIndo,
  formatWaktuIndo,
  getOrderStatusBadgeClass,
  getOrderStatusLabel,
  getPaymentStatusBadgeClass,
  getPaymentStatusLabel,
} from '../lib/format';
import { CustomerShell } from '../components/CustomerShell';

export function OrderCheckPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [kode, setKode] = useState(searchParams.get('kode') || '');
  const [whatsapp, setWhatsapp] = useState(searchParams.get('whatsapp') || '');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [orderData, setOrderData] = useState<any | null>(null);

  const fetchOrder = async (kodeInput: string, waInput: string) => {
    setErrorMsg(null);
    if (!kodeInput.trim() || waInput.replace(/\D/g, '').length < 6) {
      setErrorMsg('Masukkan kode pesanan (contoh: ATC-10002) dan nomor WhatsApp minimal 6 digit.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ order: any }>(
        `/api/orders/check?kode=${encodeURIComponent(
          kodeInput.trim()
        )}&whatsapp=${encodeURIComponent(waInput.trim())}`
      );
      setOrderData(res.order);
    } catch (err: any) {
      setOrderData(null);
      setErrorMsg(err.message || 'Pesanan tidak ditemukan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const initialKode = searchParams.get('kode');
    const initialWa = searchParams.get('whatsapp');
    if (initialKode && initialWa) {
      fetchOrder(initialKode, initialWa);
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchParams({ kode: kode.trim().toUpperCase(), whatsapp: whatsapp.trim() });
    fetchOrder(kode, whatsapp);
  };

  const renderTimeline = (order: any) => {
    const effective = order.status_efektif || order.status;
    const isRejected = effective === 'DITOLAK' || effective === 'DIBATALKAN';

    const steps = [
      {
        key: 'MENUNGGU_KONFIRMASI',
        title: 'Menunggu konfirmasi',
        desc: 'Pesanan diterima sistem dan menunggu pemeriksaan stok oleh admin.',
        active: true,
        done: effective !== 'MENUNGGU_KONFIRMASI',
      },
      isRejected
        ? {
            key: effective,
            title: effective === 'DITOLAK' ? 'Ditolak' : 'Dibatalkan',
            desc:
              order.alasan_penolakan ||
              'Pesanan tidak dapat dilanjutkan. Silakan pilih tanggal atau unit lain.',
            active: true,
            done: true,
            isError: true,
          }
        : {
            key: 'DIKONFIRMASI',
            title: 'Dikonfirmasi',
            desc: 'Stok alat telah dikunci untuk jadwal sewa Anda. Siap diambil sesuai tanggal.',
            active: ['DIKONFIRMASI', 'SEDANG_DISEWA', 'TERLAMBAT', 'SELESAI'].includes(effective),
            done: ['SEDANG_DISEWA', 'TERLAMBAT', 'SELESAI'].includes(effective),
          },
      ...(!isRejected
        ? [
            {
              key: 'SEDANG_DISEWA',
              title: effective === 'TERLAMBAT' ? 'Terlambat dikembalikan' : 'Sedang disewa',
              desc:
                effective === 'TERLAMBAT'
                  ? `Jadwal kembali (${formatTanggalIndo(
                      order.tanggal_kembali
                    )}) telah lewat. Segera kembalikan alat ke toko.`
                  : 'Perlengkapan sedang digunakan oleh penyewa.',
              active: ['SEDANG_DISEWA', 'TERLAMBAT', 'SELESAI'].includes(effective),
              done: effective === 'SELESAI',
              isError: effective === 'TERLAMBAT',
            },
            {
              key: 'SELESAI',
              title: 'Selesai',
              desc: 'Seluruh perlengkapan telah dikembalikan dan diperiksa.',
              active: effective === 'SELESAI',
              done: effective === 'SELESAI',
            },
          ]
        : []),
    ];

    return (
      <ol className="space-y-3 sm:space-y-4 mt-4">
        {steps.map((st, idx) => (
          <li
            key={st.key}
            className={`p-3.5 sm:p-4 rounded border flex items-start gap-3 ${
              st.isError
                ? 'bg-brandred/10 border-brandred text-brandred dark:text-offwhite'
                : st.active
                ? 'bg-offwhite-card dark:bg-pine-surface border-pine dark:border-amber'
                : 'bg-offwhite-muted/50 dark:bg-pine-dark/40 border-pine/15 opacity-60'
            }`}
          >
            <span
              className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 mt-0.5 ${
                st.isError
                  ? 'bg-brandred text-offwhite'
                  : st.done
                  ? 'bg-brandgreen text-offwhite'
                  : st.active
                  ? 'bg-amber text-pine'
                  : 'bg-pine/20 text-pine dark:text-offwhite'
              }`}
            >
              {idx + 1}
            </span>
            <div className="flex-1 min-w-0">
              <h3 className="font-heading font-bold uppercase text-lg sm:text-xl">{st.title}</h3>
              <p className="text-xs sm:text-sm mt-0.5 leading-relaxed opacity-90">{st.desc}</p>
            </div>
          </li>
        ))}
      </ol>
    );
  };

  return (
    <CustomerShell>
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <h1 className="font-heading font-extrabold uppercase text-3xl sm:text-5xl tracking-tight">
          Cek status pesanan
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm text-pine/80 dark:text-offwhite/80">
          Masukkan kode pesanan (format ATC-XXXXX) dan nomor WhatsApp yang digunakan saat memesan.
        </p>

        {/* Pintasan Contoh Data Seed untuk Memudahkan Pengujian */}
        <div className="mt-4 p-3 rounded bg-offwhite-muted dark:bg-pine-surface border border-pine/15 text-xs flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="font-bold w-full sm:w-auto">Contoh pesanan siap uji:</span>
          <button
            type="button"
            onClick={() => {
              setKode('ATC-10001');
              setWhatsapp('081234560001');
              fetchOrder('ATC-10001', '081234560001');
            }}
            className="px-2.5 py-1.5 rounded bg-offwhite-card dark:bg-pine-dark border border-pine/25 font-semibold hover:border-pine"
          >
            ATC-10001 (Menunggu)
          </button>
          <button
            type="button"
            onClick={() => {
              setKode('ATC-10002');
              setWhatsapp('081234560002');
              fetchOrder('ATC-10002', '081234560002');
            }}
            className="px-2.5 py-1.5 rounded bg-offwhite-card dark:bg-pine-dark border border-pine/25 font-semibold hover:border-pine"
          >
            ATC-10002 (Invoice)
          </button>
          <button
            type="button"
            onClick={() => {
              setKode('ATC-10004');
              setWhatsapp('081234560004');
              fetchOrder('ATC-10004', '081234560004');
            }}
            className="px-2.5 py-1.5 rounded bg-offwhite-card dark:bg-pine-dark border border-pine/25 font-semibold hover:border-pine"
          >
            ATC-10004 (Terlambat)
          </button>
          <button
            type="button"
            onClick={() => {
              setKode('ATC-10006');
              setWhatsapp('081234560006');
              fetchOrder('ATC-10006', '081234560006');
            }}
            className="px-2.5 py-1.5 rounded bg-offwhite-card dark:bg-pine-dark border border-pine/25 font-semibold hover:border-pine"
          >
            ATC-10006 (Ditolak)
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-4 sm:mt-5 p-4 sm:p-5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 grid grid-cols-1 sm:grid-cols-12 gap-3.5 sm:gap-4 items-end"
        >
          <div className="sm:col-span-5">
            <label htmlFor="cek-kode" className="block text-xs font-bold uppercase mb-1">
              Kode pesanan *
            </label>
            <input
              id="cek-kode"
              type="text"
              value={kode}
              onChange={(e) => setKode(e.target.value.toUpperCase())}
              placeholder="Contoh: ATC-10002"
              className="w-full min-h-[44px] px-3 py-2 rounded bg-offwhite dark:bg-pine-dark border border-pine/30 dark:border-offwhite/30 text-sm font-bold uppercase tabular-nums"
            />
          </div>

          <div className="sm:col-span-5">
            <label htmlFor="cek-wa" className="block text-xs font-bold uppercase mb-1">
              Nomor WhatsApp *
            </label>
            <input
              id="cek-wa"
              type="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="Contoh: 081234560002"
              className="w-full min-h-[44px] px-3 py-2 rounded bg-offwhite dark:bg-pine-dark border border-pine/30 dark:border-offwhite/30 text-sm tabular-nums"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] px-4 py-2 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-heading font-extrabold uppercase text-lg tracking-wide"
            >
              {loading ? 'Mencari...' : 'Periksa'}
            </button>
          </div>
        </form>

        {errorMsg && (
          <div
            role="alert"
            className="mt-5 p-4 rounded bg-brandred text-offwhite text-xs sm:text-sm font-medium"
          >
            {errorMsg}
          </div>
        )}

        {orderData && (
          <div className="mt-6 sm:mt-8 space-y-5 sm:space-y-6">
            {/* Ringkasan Utama */}
            <section className="p-4 sm:p-6 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-pine/10 dark:border-offwhite/10">
                <div>
                  <span className="text-xs font-bold uppercase text-pine/70 dark:text-offwhite/70">
                    Kode pesanan
                  </span>
                  <h2 className="font-heading font-extrabold uppercase text-2xl sm:text-3xl tabular-nums">
                    {orderData.kode}
                  </h2>
                </div>
                <span
                  className={`px-3 py-1 rounded text-xs font-bold uppercase tracking-wider ${getOrderStatusBadgeClass(
                    orderData.status_efektif
                  )}`}
                >
                  {getOrderStatusLabel(orderData.status_efektif)}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-xs sm:text-sm">
                <div>
                  <span className="block text-xs text-pine/70 dark:text-offwhite/70">
                    Nama penyewa
                  </span>
                  <strong>{orderData.customer?.nama}</strong>
                </div>
                <div>
                  <span className="block text-xs text-pine/70 dark:text-offwhite/70">
                    Jadwal sewa ({orderData.durasi_hari} hari)
                  </span>
                  <strong className="tabular-nums">
                    {formatTanggalIndo(orderData.tanggal_ambil)} s/d{' '}
                    {formatTanggalIndo(orderData.tanggal_kembali)}
                  </strong>
                </div>
                <div>
                  <span className="block text-xs text-pine/70 dark:text-offwhite/70">
                    Cara penerimaan
                  </span>
                  <strong>
                    {orderData.metode_penerimaan === 'ANTAR_KE_LOKASI'
                      ? 'Antar ke lokasi'
                      : 'Ambil di toko (Basecamp)'}
                  </strong>
                  {orderData.metode_penerimaan === 'ANTAR_KE_LOKASI' &&
                    orderData.alamat_pengantaran && (
                      <p className="mt-0.5 text-xs text-pine/80 dark:text-offwhite/80 break-words">
                        Alamat: {orderData.alamat_pengantaran}
                      </p>
                    )}
                </div>
                <div>
                  <span className="block text-xs text-pine/70 dark:text-offwhite/70">
                    Dokumen jaminan
                  </span>
                  <strong>{orderData.jenis_jaminan || 'KTP Asli'}</strong>
                </div>
                <div>
                  <span className="block text-xs text-pine/70 dark:text-offwhite/70">
                    Metode pembayaran
                  </span>
                  <strong>
                    {orderData.opsi_pembayaran === 'QRIS'
                      ? 'QRIS'
                      : orderData.opsi_pembayaran === 'LUNAS'
                        ? 'Bayar Lunas (100%)'
                        : 'Bayar DP (50%)'}
                  </strong>
                </div>
                {orderData.setuju_sk && (
                  <div>
                    <span className="block text-xs text-pine/70 dark:text-offwhite/70">
                      Persetujuan S&amp;K
                    </span>
                    <strong className="text-brandgreen dark:text-amber">Disetujui</strong>
                  </div>
                )}
              </div>

              {orderData.bukti_pembayaran && (
                <div className="mt-4 p-3 rounded bg-offwhite dark:bg-pine-dark border border-pine/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold uppercase block">
                      Bukti transaksi yang dilampirkan pelanggan:
                    </span>
                    <span className="text-xs text-pine/70 dark:text-offwhite/70">
                      Tercatat otomatis pada dokumen invoice Anda
                    </span>
                  </div>
                  <img
                    src={orderData.bukti_pembayaran}
                    alt="Bukti transaksi pesanan"
                    className="max-h-24 rounded border border-pine/20 object-contain self-start sm:self-center"
                  />
                </div>
              )}

              {/* Timeline Status */}
              <div className="mt-6">
                <h3 className="font-heading font-bold uppercase text-xl sm:text-2xl">
                  Tahapan status pesanan
                </h3>
                {renderTimeline(orderData)}
              </div>
            </section>

            {/* Daftar Invoice (Jika sudah diterbitkan admin) */}
            {orderData.invoices && orderData.invoices.length > 0 && (
              <section className="p-4 sm:p-6 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
                <h3 className="font-heading font-bold uppercase text-xl sm:text-2xl">
                  Dokumen invoice & pembayaran
                </h3>
                <div className="mt-3 space-y-3">
                  {orderData.invoices.map((inv: any) => (
                    <div
                      key={inv.id}
                      className="p-3.5 sm:p-4 rounded bg-offwhite dark:bg-pine-dark border border-pine/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-heading font-extrabold text-lg sm:text-xl tabular-nums">
                            {inv.nomor}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-bold uppercase ${getPaymentStatusBadgeClass(
                              inv.status_pembayaran
                            )}`}
                          >
                            {getPaymentStatusLabel(inv.status_pembayaran)}
                          </span>
                        </div>
                        <p className="text-xs text-pine/75 dark:text-offwhite/75 mt-1 tabular-nums">
                          Total tagihan: <strong>{formatRupiah(inv.total)}</strong> | Sudah dibayar:{' '}
                          <strong>{formatRupiah(inv.total_dibayar)}</strong> | Sisa:{' '}
                          <strong>{formatRupiah(inv.sisa_tagihan)}</strong>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/invoice/${encodeURIComponent(inv.nomor)}?token=${encodeURIComponent(
                            inv.token_publik
                          )}`}
                          className="min-h-[40px] px-3.5 py-2 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs uppercase tracking-wider flex items-center"
                        >
                          {inv.sisa_tagihan > 0
                            ? 'Lihat invoice / unggah bukti'
                            : 'Lihat invoice'}
                        </Link>
                        <Link
                          to={`/invoice/${encodeURIComponent(inv.nomor)}?token=${encodeURIComponent(
                            inv.token_publik
                          )}&print=1`}
                          className="min-h-[40px] px-3.5 py-2 rounded border border-pine dark:border-offwhite font-bold text-xs uppercase tracking-wider flex items-center"
                        >
                          Unduh PDF
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Rincian Alat & Biaya */}
            <section className="p-4 sm:p-6 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
              <h3 className="font-heading font-bold uppercase text-xl sm:text-2xl mb-3">
                Rincian alat yang dipesan
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse min-w-[360px]">
                  <thead>
                    <tr className="border-b border-pine/15 text-left text-xs uppercase">
                      <th className="py-2 pr-3">Nama alat</th>
                      <th className="py-2 px-2 text-right">Harga/hr</th>
                      <th className="py-2 px-2 text-right">Qty</th>
                      <th className="py-2 pl-2 text-right">Subtotal ({orderData.durasi_hari} hr)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-pine/10">
                    {orderData.order_items?.map((oi: any) => (
                      <tr key={oi.id} className="tabular-nums">
                        <td className="py-2.5 pr-3 font-medium">{oi.item?.nama}</td>
                        <td className="py-2.5 px-2 text-right">{formatRupiah(oi.harga_satuan)}</td>
                        <td className="py-2.5 px-2 text-right">{oi.qty}</td>
                        <td className="py-2.5 pl-2 text-right font-semibold">
                          {formatRupiah(oi.harga_satuan * oi.qty * orderData.durasi_hari)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 pt-4 border-t border-pine/15 space-y-1.5 text-xs sm:text-sm">
                <div className="flex justify-between gap-2">
                  <span>Subtotal sewa ({orderData.durasi_hari} hari)</span>
                  <strong className="tabular-nums shrink-0">{formatRupiah(orderData.subtotal)}</strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Deposit jaminan (dikembalikan saat alat kembali baik)</span>
                  <strong className="tabular-nums shrink-0">{formatRupiah(orderData.deposit)}</strong>
                </div>
                <div className="flex justify-between items-baseline text-base pt-2 border-t border-pine/15 gap-2">
                  <strong className="font-heading uppercase text-lg sm:text-xl">
                    Total sewa + deposit
                  </strong>
                  <strong className="font-heading text-xl sm:text-2xl tabular-nums shrink-0">
                    {formatRupiah(orderData.subtotal + orderData.deposit)}
                  </strong>
                </div>
              </div>
            </section>

            {/* Riwayat Log Aktivitas */}
            <section className="p-4 sm:p-6 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
              <h3 className="font-heading font-bold uppercase text-xl sm:text-2xl mb-3">
                Catatan waktu pesanan
              </h3>
              <ul className="space-y-2.5 text-xs sm:text-sm">
                {orderData.order_logs?.map((log: any) => (
                  <li
                    key={log.id}
                    className="p-3 rounded bg-offwhite dark:bg-pine-dark border border-pine/10 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                  >
                    <div>
                      <strong>{log.aksi}</strong>
                      {log.catatan && (
                        <p className="text-pine/75 dark:text-offwhite/75 mt-0.5">{log.catatan}</p>
                      )}
                    </div>
                    <span className="text-xs text-pine/60 dark:text-offwhite/60 tabular-nums shrink-0">
                      {formatWaktuIndo(log.waktu)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </main>
    </CustomerShell>
  );
}
