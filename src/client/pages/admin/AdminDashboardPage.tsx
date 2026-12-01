import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, getStoredUser } from '../../lib/api';
import {
  formatRupiah,
  formatTanggalIndo,
  formatWaktuIndo,
  getOrderStatusBadgeClass,
  getOrderStatusLabel,
} from '../../lib/format';

export function AdminDashboardPage() {
  const user = getStoredUser();
  const isAdmin = user?.role === 'admin';

  const dashQuery = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => apiFetch<any>('/api/admin/dashboard'),
    refetchInterval: 10000,
  });

  if (dashQuery.isLoading) {
    return (
      <div className="p-8 text-center rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15">
        <p className="font-heading font-bold uppercase text-2xl">Memuat ringkasan operasional...</p>
      </div>
    );
  }

  if (dashQuery.isError || !dashQuery.data) {
    return (
      <div className="p-6 rounded bg-brandred text-offwhite">
        <p className="font-bold">Gagal memuat dashboard: {(dashQuery.error as Error)?.message}</p>
        <button
          type="button"
          onClick={() => dashQuery.refetch()}
          className="mt-3 px-4 py-2 rounded bg-offwhite text-pine font-bold text-xs"
        >
          Muat ulang
        </button>
      </div>
    );
  }

  const { stats, perlu_tindakan, alat_terpopuler, today } = dashQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="font-heading font-extrabold uppercase text-4xl tracking-tight">
            Dashboard operasional
          </h1>
          <p className="text-xs sm:text-sm text-pine/75 dark:text-offwhite/75">
            Tanggal operasional hari ini: <strong>{formatTanggalIndo(today)}</strong> | Masuk
            sebagai: <strong>{user?.nama}</strong>
          </p>
        </div>
        <Link
          to="/admin/pesanan"
          className="min-h-[42px] px-4 py-2 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs uppercase tracking-wider inline-flex items-center self-start sm:self-auto"
        >
          Buka semua pesanan
        </Link>
      </div>

      {/* Kartu Ringkas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="p-4 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase text-pine/70 dark:text-offwhite/70">
              Menunggu konfirmasi
            </span>
            {stats.menunggu_lebih_2jam > 0 && (
              <span className="px-2 py-0.5 rounded bg-brandred text-offwhite text-[11px] font-bold">
                {stats.menunggu_lebih_2jam} &gt; 2 jam belum direspons
              </span>
            )}
          </div>
          <p className="font-heading font-extrabold text-4xl mt-2 tabular-nums">
            {stats.menunggu_konfirmasi}
          </p>
          <p className="text-xs text-pine/70 dark:text-offwhite/70 mt-1">
            Pesanan baru yang memerlukan pengecekan stok
          </p>
        </div>

        <div className="p-4 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
          <span className="text-xs font-bold uppercase text-pine/70 dark:text-offwhite/70 block">
            Pengambilan hari ini
          </span>
          <p className="font-heading font-extrabold text-4xl mt-2 tabular-nums">
            {stats.pengambilan_hari_ini}
          </p>
          <p className="text-xs text-pine/70 dark:text-offwhite/70 mt-1">
            Jadwal ambil {formatTanggalIndo(today)}
          </p>
        </div>

        <div className="p-4 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
          <span className="text-xs font-bold uppercase text-pine/70 dark:text-offwhite/70 block">
            Pengembalian hari ini & terlambat
          </span>
          <p className="font-heading font-extrabold text-4xl mt-2 tabular-nums">
            {stats.pengembalian_hari_ini}
          </p>
          <p className="text-xs text-pine/70 dark:text-offwhite/70 mt-1">
            Perlu pemeriksaan kondisi alat saat kembali
          </p>
        </div>

        <div className="p-4 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
          <span className="text-xs font-bold uppercase text-pine/70 dark:text-offwhite/70 block">
            Alat sedang disewa
          </span>
          <p className="font-heading font-extrabold text-4xl mt-2 tabular-nums">
            {stats.unit_sedang_disewa} unit
          </p>
          <p className="text-xs text-pine/70 dark:text-offwhite/70 mt-1 tabular-nums">
            Dari {stats.pesanan_sedang_disewa} pesanan aktif di lapangan
          </p>
        </div>

        {isAdmin && (
          <>
            <div className="p-4 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
              <span className="text-xs font-bold uppercase text-pine/70 dark:text-offwhite/70 block">
                Pendapatan bulan ini
              </span>
              <p className="font-heading font-extrabold text-4xl mt-2 tabular-nums text-brandgreen dark:text-amber">
                {formatRupiah(stats.pendapatan_bulan_ini)}
              </p>
              <p className="text-xs text-pine/70 dark:text-offwhite/70 mt-1">
                Total pembayaran masuk bulan berjalan
              </p>
            </div>

            <div className="p-4 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
              <span className="text-xs font-bold uppercase text-pine/70 dark:text-offwhite/70 block">
                Invoice belum lunas
              </span>
              <p className="font-heading font-extrabold text-4xl mt-2 tabular-nums text-brandred dark:text-amber">
                {stats.invoice_belum_lunas}
              </p>
              <p className="text-xs text-pine/70 dark:text-offwhite/70 mt-1 tabular-nums">
                Total sisa tagihan: {formatRupiah(stats.total_piutang_belum_lunas)}
              </p>
            </div>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daftar Singkat "Perlu Tindakan" */}
        <section className="lg:col-span-8 p-5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-heading font-bold uppercase text-2xl">
              Pesanan perlu tindakan segera
            </h2>
            <span className="text-xs font-bold tabular-nums opacity-75">
              {perlu_tindakan.length} pesanan
            </span>
          </div>

          {perlu_tindakan.length === 0 ? (
            <p className="text-sm text-pine/70 dark:text-offwhite/70 py-6 text-center">
              Seluruh pesanan hari ini telah ditangani.
            </p>
          ) : (
            <div className="space-y-2.5">
              {perlu_tindakan.map((ord: any) => (
                <div
                  key={ord.id}
                  className="p-3.5 rounded bg-offwhite dark:bg-pine-dark border border-pine/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-heading font-extrabold text-xl tabular-nums">
                        {ord.kode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${getOrderStatusBadgeClass(
                          ord.status_efektif
                        )}`}
                      >
                        {getOrderStatusLabel(ord.status_efektif)}
                      </span>
                      {ord.belum_direspons_2jam && (
                        <span className="px-2 py-0.5 rounded bg-brandred text-offwhite text-[11px] font-bold">
                          &gt; 2 jam belum direspons
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm font-medium mt-1">
                      {ord.customer?.nama} ({ord.customer?.whatsapp})
                    </p>
                    <p className="text-xs text-pine/70 dark:text-offwhite/70 tabular-nums">
                      Jadwal: {formatTanggalIndo(ord.tanggal_ambil)} s/d{' '}
                      {formatTanggalIndo(ord.tanggal_kembali)} | Total sewa:{' '}
                      {formatRupiah(ord.subtotal)} | Masuk: {formatWaktuIndo(ord.dibuat_pada)}
                    </p>
                  </div>

                  <Link
                    to={`/admin/pesanan/${ord.id}`}
                    className="min-h-[40px] px-4 py-2 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs uppercase tracking-wider inline-flex items-center justify-center shrink-0"
                  >
                    Buka detail
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 5 Alat Paling Sering Disewa */}
        <section className="lg:col-span-4 p-5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
          <h2 className="font-heading font-bold uppercase text-2xl mb-4">
            Alat paling sering disewa (5 teratas)
          </h2>
          {alat_terpopuler.length === 0 ? (
            <p className="text-sm text-pine/70 dark:text-offwhite/70">
              Belum ada data penyewaan alat.
            </p>
          ) : (
            <ul className="space-y-3">
              {alat_terpopuler.map((it: any) => (
                <li
                  key={it.id}
                  className="p-3 rounded bg-offwhite dark:bg-pine-dark border border-pine/10 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-bold text-sm">{it.nama}</p>
                    <p className="text-xs text-pine/70 dark:text-offwhite/70">{it.kategori}</p>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="font-heading font-extrabold text-xl block">
                      {it.total_qty} unit
                    </span>
                    <span className="text-[11px] text-pine/70 dark:text-offwhite/70">
                      {it.total_pesanan} pesanan
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
