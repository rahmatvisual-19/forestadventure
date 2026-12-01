import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Download, Search } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import {
  downloadCsv,
  formatRupiah,
  formatTanggalIndo,
  getPaymentStatusLabel,
} from '../../lib/format';

function getInvoicePillStyle(status: string): { pill: string; dot: string } {
  switch (status) {
    case 'LUNAS':
      return {
        pill: 'bg-brandgreen/15 text-brandgreen dark:bg-emerald-500/15 dark:text-emerald-300 border border-brandgreen/30 dark:border-emerald-400/30',
        dot: 'bg-brandgreen dark:bg-emerald-400',
      };
    case 'DIBAYAR_SEBAGIAN':
      return {
        pill: 'bg-sky-500/15 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300 border border-sky-400/30',
        dot: 'bg-sky-500 dark:bg-sky-400',
      };
    case 'BELUM_DIBAYAR':
      return {
        pill: 'bg-brandred/15 text-brandred dark:bg-red-500/15 dark:text-red-300 border border-brandred/30 dark:border-red-400/30',
        dot: 'bg-brandred dark:bg-red-400',
      };
    default:
      return {
        pill: 'bg-pine/10 text-pine/75 dark:bg-white/10 dark:text-offwhite/75 border border-pine/15 dark:border-white/15',
        dot: 'bg-pine/50 dark:bg-offwhite/50',
      };
  }
}

export function AdminInvoicesPage() {
  const [statusFilter, setStatusFilter] = useState<string>('SEMUA');
  const [search, setSearch] = useState<string>('');

  const invQuery = useQuery({
    queryKey: ['admin-invoices'],
    queryFn: () =>
      apiFetch<{ invoices: any[]; total_belum_lunas: number }>('/api/admin/invoices'),
  });

  const invoices = invQuery.data?.invoices || [];
  const totalBelumLunas = invQuery.data?.total_belum_lunas || 0;

  const summary = useMemo(() => {
    const totalDitagihkan = invoices.reduce((sum, inv) => sum + Number(inv.total || 0), 0);
    const totalSudahDibayar = invoices.reduce(
      (sum, inv) => sum + Number(inv.total_dibayar || 0),
      0
    );
    const unpaidCount = invoices.filter((inv) => Number(inv.sisa_tagihan || 0) > 0).length;
    const paidPercent =
      totalDitagihkan > 0
        ? Math.min(100, Math.round((totalSudahDibayar / totalDitagihkan) * 100))
        : 0;
    return { totalDitagihkan, totalSudahDibayar, unpaidCount, paidPercent };
  }, [invoices]);

  const filtered = useMemo(() => {
    let list = [...invoices];
    if (statusFilter !== 'SEMUA') {
      list = list.filter((i) => i.status_pembayaran === statusFilter);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (i) =>
          i.nomor.toLowerCase().includes(q) ||
          i.order?.kode?.toLowerCase().includes(q) ||
          i.order?.customer?.nama?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [invoices, statusFilter, search]);

  const handleExportCsv = () => {
    downloadCsv(
      `daftar-invoice-atc-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Nomor Invoice',
        'Kode Pesanan',
        'Nama Pelanggan',
        'Jenis',
        'Tanggal Terbit',
        'Jatuh Tempo',
        'Total Tagihan (Rp)',
        'Sudah Dibayar (Rp)',
        'Sisa Tagihan (Rp)',
        'Status Pembayaran',
        'Status Deposit',
      ],
      filtered.map((inv) => [
        inv.nomor,
        inv.order?.kode || '',
        inv.order?.customer?.nama || '',
        inv.jenis,
        inv.tanggal_terbit,
        inv.jatuh_tempo,
        inv.total,
        inv.total_dibayar,
        inv.sisa_tagihan,
        inv.status_pembayaran,
        inv.status_deposit,
      ])
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-heading font-extrabold uppercase text-4xl tracking-tight">
            Daftar invoice pelanggan
          </h1>
          <p className="text-xs sm:text-sm text-pine/75 dark:text-offwhite/70 mt-0.5">
            Pantau tagihan sewa, sisa piutang belum lunas, dan ekspor data ke CSV.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="min-h-[40px] px-4 py-2 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs tracking-wide inline-flex items-center gap-2 self-start sm:self-auto disabled:opacity-40 hover:opacity-95"
        >
          <Download className="w-4 h-4" />
          <span>Ekspor CSV</span>
        </button>
      </div>

      {/* 3 Kartu Ringkasan KPI */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10">
          <span className="text-[11px] font-bold uppercase tracking-wider text-pine/65 dark:text-offwhite/60 block">
            Total ditagihkan
          </span>
          <p className="font-heading font-extrabold text-3xl sm:text-4xl mt-1.5 tabular-nums">
            {formatRupiah(summary.totalDitagihkan)}
          </p>
          <p className="text-xs text-pine/65 dark:text-offwhite/55 mt-1.5 tabular-nums">
            {invoices.length} invoice
          </p>
        </div>

        <div className="p-5 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10">
          <span className="text-[11px] font-bold uppercase tracking-wider text-pine/65 dark:text-offwhite/60 block">
            Sudah dibayar
          </span>
          <p className="font-heading font-extrabold text-3xl sm:text-4xl text-brandgreen dark:text-emerald-400 mt-1.5 tabular-nums">
            {formatRupiah(summary.totalSudahDibayar)}
          </p>
          <div className="h-1.5 rounded-full bg-pine/10 dark:bg-white/10 mt-3 overflow-hidden">
            <div
              className="h-full rounded-full bg-brandgreen dark:bg-emerald-400 transition-all"
              style={{ width: `${summary.paidPercent}%` }}
            />
          </div>
          <p className="text-xs text-pine/65 dark:text-offwhite/55 mt-1.5 tabular-nums">
            {summary.paidPercent}% dari total tagihan
          </p>
        </div>

        <div className="p-5 rounded-xl bg-amber/10 dark:bg-[#242312] border border-amber/35 dark:border-amber/40">
          <span className="text-[11px] font-bold uppercase tracking-wider text-pine/80 dark:text-amber/80 block">
            Tagihan belum lunas
          </span>
          <p className="font-heading font-extrabold text-3xl sm:text-4xl text-brandred dark:text-amber mt-1.5 tabular-nums">
            {formatRupiah(totalBelumLunas)}
          </p>
          <p className="text-xs text-pine/70 dark:text-offwhite/65 mt-1.5 tabular-nums">
            {summary.unpaidCount} invoice masih ada sisa
          </p>
        </div>
      </div>

      {/* Kartu Filter Pencarian & Status */}
      <div className="p-4 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-8">
          <label
            htmlFor="inv-search"
            className="block text-[11px] font-bold uppercase tracking-wider text-pine/70 dark:text-offwhite/65 mb-1.5"
          >
            Cari nomor invoice / pesanan / pelanggan
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-pine/50 dark:text-offwhite/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="inv-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ketik INV-202611, ATC-10002, atau Nadia..."
              className="w-full min-h-[42px] pl-9 pr-3 py-1.5 rounded-lg bg-white dark:bg-[#0c1b12] border border-pine/20 dark:border-white/10 text-sm placeholder:text-pine/45 dark:placeholder:text-offwhite/40"
            />
          </div>
        </div>

        <div className="md:col-span-4">
          <label
            htmlFor="inv-status"
            className="block text-[11px] font-bold uppercase tracking-wider text-pine/70 dark:text-offwhite/65 mb-1.5"
          >
            Status pembayaran
          </label>
          <select
            id="inv-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full min-h-[42px] px-3 py-1.5 rounded-lg bg-white dark:bg-[#0c1b12] border border-pine/20 dark:border-white/10 text-sm font-medium"
          >
            <option value="SEMUA">Semua status</option>
            <option value="BELUM_DIBAYAR">Belum dibayar</option>
            <option value="DIBAYAR_SEBAGIAN">Dibayar sebagian</option>
            <option value="LUNAS">Lunas</option>
          </select>
        </div>
      </div>

      {/* Tabel Invoice */}
      <div className="rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 overflow-hidden">
        {invQuery.isLoading ? (
          <div className="p-8 text-center">
            <p className="font-heading font-bold uppercase text-xl">Memuat daftar invoice...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-heading font-bold uppercase text-2xl">
              Tidak ada invoice ditemukan
            </p>
            <p className="text-xs text-pine/70 dark:text-offwhite/70 mt-1">
              Ubah filter status pembayaran atau kata kunci pencarian.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border-collapse min-w-[860px] tabular-nums">
                <thead>
                  <tr className="bg-pine/[0.04] dark:bg-white/[0.03] border-b border-pine/10 dark:border-white/10 text-left text-[11px] uppercase font-bold tracking-wider text-pine/65 dark:text-offwhite/55">
                    <th className="py-3.5 px-4">Nomor invoice</th>
                    <th className="py-3.5 px-4">Pesanan &amp; pelanggan</th>
                    <th className="py-3.5 px-4">Terbit / jatuh tempo</th>
                    <th className="py-3.5 px-4 text-right">Total</th>
                    <th className="py-3.5 px-4 text-right">Dibayar</th>
                    <th className="py-3.5 px-4 text-right">Sisa</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine/10 dark:divide-white/[0.07]">
                  {filtered.map((inv) => {
                    const pillStyle = getInvoicePillStyle(inv.status_pembayaran);
                    const hasRemaining = Number(inv.sisa_tagihan || 0) > 0;
                    const hasPaid = Number(inv.total_dibayar || 0) > 0;
                    return (
                      <tr
                        key={inv.id}
                        className="hover:bg-pine/[0.03] dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-heading font-extrabold text-xl tracking-wide text-pine dark:text-amber block">
                            {inv.nomor}
                          </span>
                          {inv.jenis === 'TAMBAHAN' && (
                            <span className="mt-0.5 inline-block px-1.5 py-0.5 rounded bg-amber/20 text-pine dark:text-amber text-[10px] font-bold uppercase">
                              Tambahan
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <Link
                            to={`/admin/pesanan/${inv.order_id}`}
                            className="font-bold text-sm hover:underline block"
                          >
                            {inv.order?.kode}
                          </Link>
                          <p className="text-xs text-pine/65 dark:text-offwhite/60 mt-0.5">
                            {inv.order?.customer?.nama}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                          <p className="font-medium">
                            Terbit {formatTanggalIndo(inv.tanggal_terbit)}
                          </p>
                          <p className="text-pine/65 dark:text-offwhite/55 mt-0.5">
                            Tempo {formatTanggalIndo(inv.jatuh_tempo)}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold whitespace-nowrap">
                          {formatRupiah(inv.total)}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right font-bold whitespace-nowrap ${
                            hasPaid
                              ? 'text-brandgreen dark:text-emerald-400'
                              : 'text-pine/65 dark:text-offwhite/60 font-medium'
                          }`}
                        >
                          {formatRupiah(inv.total_dibayar)}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right font-bold whitespace-nowrap ${
                            hasRemaining
                              ? 'text-brandred dark:text-red-400'
                              : 'text-pine/65 dark:text-offwhite/60 font-medium'
                          }`}
                        >
                          {formatRupiah(inv.sisa_tagihan)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${pillStyle.pill}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${pillStyle.dot}`} />
                            <span>{getPaymentStatusLabel(inv.status_pembayaran)}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex flex-col items-end gap-1.5">
                            <Link
                              to={`/invoice/${encodeURIComponent(
                                inv.nomor
                              )}?token=${encodeURIComponent(inv.token_publik)}`}
                              className="min-w-[96px] text-center px-3 py-1.5 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs hover:opacity-95"
                            >
                              Cetak / PDF
                            </Link>
                            <Link
                              to={`/admin/pesanan/${inv.order_id}`}
                              className="min-w-[96px] text-center px-3 py-1.5 rounded-lg border border-pine/25 dark:border-white/15 bg-offwhite dark:bg-white/[0.04] font-bold text-xs hover:border-pine/50 dark:hover:border-white/30"
                            >
                              Pesanan
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-2.5 border-t border-pine/10 dark:border-white/10 text-xs text-pine/65 dark:text-offwhite/55 tabular-nums">
              Menampilkan {filtered.length} invoice
            </div>
          </>
        )}
      </div>
    </div>
  );
}
