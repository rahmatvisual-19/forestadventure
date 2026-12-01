import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, TrendingUp, Wallet } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  downloadCsv,
  formatRupiah,
  formatTanggalIndo,
  getOrderStatusLabel,
} from '../../lib/format';
import { addDaysToDateString, getTodayDateString } from '../../../shared/businessRules';

type ReportTab = 'transaksi' | 'pendapatan' | 'inventaris' | 'pelanggan';

function getReportStatusPillClass(status: string): string {
  switch (status) {
    case 'MENUNGGU_KONFIRMASI':
      return 'bg-amber/20 text-pine dark:bg-amber/15 dark:text-amber border border-amber/35';
    case 'DIKONFIRMASI':
    case 'SELESAI':
      return 'bg-brandgreen/15 text-brandgreen dark:bg-emerald-500/15 dark:text-emerald-300 border border-brandgreen/30 dark:border-emerald-400/30';
    case 'SEDANG_DISEWA':
      return 'bg-sky-500/15 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300 border border-sky-400/30';
    case 'TERLAMBAT':
    case 'DITOLAK':
    case 'DIBATALKAN':
      return 'bg-brandred/15 text-brandred dark:bg-red-500/15 dark:text-red-300 border border-brandred/30 dark:border-red-400/30';
    default:
      return 'bg-pine/10 text-pine dark:bg-white/10 dark:text-offwhite border border-pine/20 dark:border-white/15';
  }
}

export function AdminReportsPage() {
  const today = getTodayDateString();
  const [startDate, setStartDate] = useState(addDaysToDateString(today, -30));
  const [endDate, setEndDate] = useState(addDaysToDateString(today, 30));
  const [activeTab, setActiveTab] = useState<ReportTab>('transaksi');

  const reportQuery = useQuery({
    queryKey: ['admin-reports', startDate, endDate],
    queryFn: () =>
      apiFetch<any>(
        `/api/admin/reports?start_date=${encodeURIComponent(
          startDate
        )}&end_date=${encodeURIComponent(endDate)}`
      ),
  });

  const data = reportQuery.data;

  const handleExportActiveTab = () => {
    if (!data) return;
    if (activeTab === 'transaksi') {
      downloadCsv(
        `laporan-transaksi-${startDate}-sd-${endDate}.csv`,
        [
          'Kode Pesanan',
          'Pelanggan',
          'Tanggal Ambil',
          'Tanggal Kembali',
          'Durasi (Hari)',
          'Subtotal (Rp)',
          'Deposit (Rp)',
          'Status',
        ],
        (data.transaksi || []).map((t: any) => [
          t.kode,
          t.customer?.nama || '',
          t.tanggal_ambil,
          t.tanggal_kembali,
          t.durasi_hari,
          t.subtotal,
          t.deposit,
          t.status_efektif,
        ])
      );
    } else if (activeTab === 'pendapatan') {
      downloadCsv(
        `laporan-pendapatan-${startDate}-sd-${endDate}.csv`,
        ['Tanggal Bayar', 'Nomor Invoice', 'Kode Pesanan', 'Pelanggan', 'Metode', 'Nominal (Rp)', 'Catatan'],
        (data.pendapatan || []).map((p: any) => [
          p.tanggal,
          p.invoice?.nomor || '',
          p.invoice?.order?.kode || '',
          p.invoice?.order?.customer?.nama || '',
          p.metode,
          p.nominal,
          p.catatan || '',
        ])
      );
    } else if (activeTab === 'inventaris') {
      downloadCsv(
        `laporan-inventaris-${startDate}-sd-${endDate}.csv`,
        [
          'Nama Alat',
          'Kategori',
          'Harga/Hari (Rp)',
          'Stok Total',
          'Kondisi',
          'Total Unit Disewa',
          'Total Nilai Sewa (Rp)',
        ],
        (data.inventaris || []).map((it: any) => [
          it.nama,
          it.kategori,
          it.harga_per_hari,
          it.stok_total,
          it.kondisi,
          it.total_unit_disewa,
          it.total_pendapatan_alat,
        ])
      );
    } else {
      downloadCsv(
        `laporan-pelanggan-${startDate}-sd-${endDate}.csv`,
        ['Nama Pelanggan', 'Nomor WhatsApp', 'Jumlah Pesanan', 'Total Nilai Transaksi (Rp)'],
        (data.pelanggan || []).map((c: any) => [
          c.nama,
          c.whatsapp,
          c.jumlah_pesanan,
          c.total_nilai,
        ])
      );
    }
  };

  const totalNilaiSewa = Number(data?.ringkasan?.total_nilai_sewa || 0);
  const totalPembayaranMasuk = Number(data?.ringkasan?.total_pendapatan_masuk || 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-heading font-extrabold uppercase text-4xl tracking-tight">
            Laporan &amp; ekspor data
          </h1>
          <p className="text-xs sm:text-sm text-pine/75 dark:text-offwhite/70 mt-0.5">
            Rekapitulasi transaksi, arus pembayaran masuk, utilisasi inventaris alat, dan pelanggan.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportActiveTab}
          disabled={!data}
          className="min-h-[40px] px-4 py-2 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 self-start sm:self-auto disabled:opacity-40 hover:opacity-95"
        >
          <Download className="w-4 h-4" />
          <span>Ekspor CSV ({activeTab})</span>
        </button>
      </div>

      {/* Filter Tanggal & Ringkasan Periode */}
      <div className="p-4 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-stretch">
        <div className="lg:col-span-3 flex flex-col justify-end">
          <label
            htmlFor="rep-start"
            className="block text-[11px] font-bold uppercase tracking-wider text-pine/70 dark:text-offwhite/65 mb-1.5"
          >
            Dari tanggal
          </label>
          <input
            id="rep-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full min-h-[42px] px-3 py-1.5 rounded-lg bg-white dark:bg-[#0c1b12] border border-pine/20 dark:border-white/10 text-sm tabular-nums"
          />
        </div>

        <div className="lg:col-span-3 flex flex-col justify-end">
          <label
            htmlFor="rep-end"
            className="block text-[11px] font-bold uppercase tracking-wider text-pine/70 dark:text-offwhite/65 mb-1.5"
          >
            Sampai tanggal
          </label>
          <input
            id="rep-end"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full min-h-[42px] px-3 py-1.5 rounded-lg bg-white dark:bg-[#0c1b12] border border-pine/20 dark:border-white/10 text-sm tabular-nums"
          />
        </div>

        <div className="lg:col-span-3 p-3.5 rounded-xl bg-white dark:bg-[#0c1b12] border border-pine/15 dark:border-white/15 flex items-center justify-between gap-2 tabular-nums">
          <div className="min-w-0">
            <span className="text-[11px] uppercase font-bold tracking-wider text-pine/65 dark:text-offwhite/60 block">
              Total nilai sewa periode ini
            </span>
            <div className="flex flex-wrap items-baseline gap-2 mt-1">
              <strong className="font-heading font-extrabold text-2xl sm:text-3xl">
                {formatRupiah(totalNilaiSewa)}
              </strong>
              {totalNilaiSewa > 0 && (
                <span className="text-[11px] font-bold text-brandgreen dark:text-emerald-400">
                  positif ↗
                </span>
              )}
            </div>
          </div>
          <TrendingUp className="w-6 h-6 text-pine/45 dark:text-offwhite/55 shrink-0" />
        </div>

        <div className="lg:col-span-3 p-3.5 rounded-xl bg-amber/10 dark:bg-[#1c2313] border border-amber/35 dark:border-amber/45 flex items-center justify-between gap-2 tabular-nums">
          <div className="min-w-0">
            <span className="text-[11px] uppercase font-bold tracking-wider text-pine/75 dark:text-amber/80 block">
              Total pembayaran masuk
            </span>
            <strong className="font-heading font-extrabold text-2xl sm:text-3xl text-pine dark:text-amber block mt-1">
              {formatRupiah(totalPembayaranMasuk)}
            </strong>
          </div>
          <Wallet className="w-6 h-6 text-pine/60 dark:text-amber/80 shrink-0" />
        </div>
      </div>

      {/* Tab Jenis Laporan */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1" role="tablist">
        {(
          [
            { key: 'transaksi', label: '1. Transaksi pesanan' },
            { key: 'pendapatan', label: '2. Pendapatan per periode' },
            { key: 'inventaris', label: '3. Utilisasi inventaris' },
            { key: 'pelanggan', label: '4. Rekap pelanggan' },
          ] as Array<{ key: ReportTab; label: string }>
        ).map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.key)}
              className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider shrink-0 transition-colors ${
                active
                  ? 'bg-amber text-pine shadow-sm'
                  : 'bg-offwhite-card dark:bg-[#142b1e] text-pine/80 dark:text-offwhite/85 border border-pine/15 dark:border-white/10 hover:border-pine/35 dark:hover:border-white/25'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tabel Laporan */}
      <div className="rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 overflow-hidden">
        {reportQuery.isLoading ? (
          <div className="p-8 text-center">
            <p className="font-heading font-bold uppercase text-xl">Menyusun laporan...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {activeTab === 'transaksi' && (
              <table className="w-full text-xs sm:text-sm border-collapse min-w-[740px] tabular-nums">
                <thead>
                  <tr className="bg-pine/[0.04] dark:bg-white/[0.03] border-b border-pine/10 dark:border-white/10 text-left text-[11px] uppercase font-bold tracking-wider text-pine/65 dark:text-offwhite/55">
                    <th className="py-3.5 px-4">Kode</th>
                    <th className="py-3.5 px-4">Pelanggan</th>
                    <th className="py-3.5 px-4">Jadwal sewa</th>
                    <th className="py-3.5 px-4 text-right">Subtotal</th>
                    <th className="py-3.5 px-4 text-right">Deposit</th>
                    <th className="py-3.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine/10 dark:divide-white/[0.07]">
                  {(data?.transaksi || []).map((t: any) => (
                    <tr
                      key={t.id}
                      className="hover:bg-pine/[0.03] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3 px-4 font-bold">{t.kode}</td>
                      <td className="py-3 px-4">{t.customer?.nama}</td>
                      <td className="py-3 px-4">
                        {formatTanggalIndo(t.tanggal_ambil)} s/d{' '}
                        {formatTanggalIndo(t.tanggal_kembali)} ({t.durasi_hari} hr)
                      </td>
                      <td className="py-3 px-4 text-right font-bold">
                        {formatRupiah(t.subtotal)}
                      </td>
                      <td className="py-3 px-4 text-right">{formatRupiah(t.deposit)}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide ${getReportStatusPillClass(
                            t.status_efektif
                          )}`}
                        >
                          {getOrderStatusLabel(t.status_efektif)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'pendapatan' && (
              <table className="w-full text-xs sm:text-sm border-collapse min-w-[740px] tabular-nums">
                <thead>
                  <tr className="bg-pine/[0.04] dark:bg-white/[0.03] border-b border-pine/10 dark:border-white/10 text-left text-[11px] uppercase font-bold tracking-wider text-pine/65 dark:text-offwhite/55">
                    <th className="py-3.5 px-4">Tanggal</th>
                    <th className="py-3.5 px-4">Invoice / pesanan</th>
                    <th className="py-3.5 px-4">Pelanggan</th>
                    <th className="py-3.5 px-4">Metode</th>
                    <th className="py-3.5 px-4">Catatan</th>
                    <th className="py-3.5 px-4 text-right">Nominal masuk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine/10 dark:divide-white/[0.07]">
                  {(data?.pendapatan || []).map((p: any) => (
                    <tr
                      key={p.id}
                      className="hover:bg-pine/[0.03] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3 px-4">{formatTanggalIndo(p.tanggal)}</td>
                      <td className="py-3 px-4 font-bold">
                        {p.invoice?.nomor} ({p.invoice?.order?.kode})
                      </td>
                      <td className="py-3 px-4">{p.invoice?.order?.customer?.nama}</td>
                      <td className="py-3 px-4">
                        <span className="inline-block px-2.5 py-0.5 rounded-full bg-pine/10 dark:bg-white/10 text-[11px] font-bold uppercase">
                          {p.metode}
                        </span>
                      </td>
                      <td className="py-3 px-4">{p.catatan || '-'}</td>
                      <td className="py-3 px-4 text-right font-bold text-brandgreen dark:text-amber">
                        {formatRupiah(p.nominal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'inventaris' && (
              <table className="w-full text-xs sm:text-sm border-collapse min-w-[740px] tabular-nums">
                <thead>
                  <tr className="bg-pine/[0.04] dark:bg-white/[0.03] border-b border-pine/10 dark:border-white/10 text-left text-[11px] uppercase font-bold tracking-wider text-pine/65 dark:text-offwhite/55">
                    <th className="py-3.5 px-4">Nama alat</th>
                    <th className="py-3.5 px-4">Kategori</th>
                    <th className="py-3.5 px-4 text-right">Stok total</th>
                    <th className="py-3.5 px-4 text-right">Total unit disewa</th>
                    <th className="py-3.5 px-4 text-right">Kontribusi sewa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine/10 dark:divide-white/[0.07]">
                  {(data?.inventaris || []).map((it: any) => (
                    <tr
                      key={it.id}
                      className="hover:bg-pine/[0.03] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3 px-4 font-bold">{it.nama}</td>
                      <td className="py-3 px-4">{it.kategori}</td>
                      <td className="py-3 px-4 text-right">{it.stok_total} unit</td>
                      <td className="py-3 px-4 text-right font-bold">
                        {it.total_unit_disewa} unit
                      </td>
                      <td className="py-3 px-4 text-right font-bold">
                        {formatRupiah(it.total_pendapatan_alat)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'pelanggan' && (
              <table className="w-full text-xs sm:text-sm border-collapse min-w-[680px] tabular-nums">
                <thead>
                  <tr className="bg-pine/[0.04] dark:bg-white/[0.03] border-b border-pine/10 dark:border-white/10 text-left text-[11px] uppercase font-bold tracking-wider text-pine/65 dark:text-offwhite/55">
                    <th className="py-3.5 px-4">Nama pelanggan</th>
                    <th className="py-3.5 px-4">Nomor WhatsApp</th>
                    <th className="py-3.5 px-4 text-right">Jumlah pesanan</th>
                    <th className="py-3.5 px-4 text-right">Total nilai sewa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine/10 dark:divide-white/[0.07]">
                  {(data?.pelanggan || []).map((c: any) => (
                    <tr
                      key={c.id}
                      className="hover:bg-pine/[0.03] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3 px-4 font-bold">{c.nama}</td>
                      <td className="py-3 px-4">{c.whatsapp}</td>
                      <td className="py-3 px-4 text-right">{c.jumlah_pesanan} pesanan</td>
                      <td className="py-3 px-4 text-right font-bold">
                        {formatRupiah(c.total_nilai)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
