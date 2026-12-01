import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Pencil, Search } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatRupiah, formatTanggalIndo } from '../../lib/format';

function getInitials(name?: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'PL';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function AdminCustomersPage() {
  const [search, setSearch] = useState('');
  const [editingCustomer, setEditingCustomer] = useState<any | null>(null);
  const [catatanInternal, setCatatanInternal] = useState('');
  const [saving, setSaving] = useState(false);

  const custQuery = useQuery({
    queryKey: ['admin-customers'],
    queryFn: () => apiFetch<{ customers: any[] }>('/api/admin/customers'),
  });

  const allCustomers = custQuery.data?.customers || [];

  const summary = useMemo(() => {
    const totalPelanggan = allCustomers.length;
    const totalTransaksi = allCustomers.reduce(
      (sum, c) => sum + Number(c.total_transaksi || 0),
      0
    );
    const totalNilaiSewa = allCustomers.reduce((sum, c) => sum + Number(c.total_belanja || 0), 0);
    const pernahTerlambat = allCustomers.filter(
      (c) => Number(c.riwayat_keterlambatan || 0) > 0
    ).length;
    return { totalPelanggan, totalTransaksi, totalNilaiSewa, pernahTerlambat };
  }, [allCustomers]);

  const customers = useMemo(() => {
    if (!search.trim()) return allCustomers;
    const q = search.trim().toLowerCase();
    return allCustomers.filter(
      (c) =>
        c.nama.toLowerCase().includes(q) ||
        c.whatsapp.toLowerCase().includes(q) ||
        (c.catatan_internal || '').toLowerCase().includes(q)
    );
  }, [allCustomers, search]);

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;
    setSaving(true);
    try {
      await apiFetch(`/api/admin/customers/${editingCustomer.id}`, {
        method: 'PUT',
        body: JSON.stringify({ catatan_internal: catatanInternal }),
      });
      setEditingCustomer(null);
      custQuery.refetch();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Searchbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-heading font-extrabold uppercase text-4xl tracking-tight">
            Database pelanggan &amp; riwayat sewa
          </h1>
          <p className="text-xs sm:text-sm text-pine/75 dark:text-offwhite/70 mt-0.5">
            Pantau total transaksi pelanggan, catatan keterlambatan, dan catatan internal staf.
          </p>
        </div>

        <div className="w-full sm:w-80 relative shrink-0">
          <Search className="w-4 h-4 text-pine/50 dark:text-offwhite/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau WhatsApp..."
            className="w-full min-h-[42px] pl-10 pr-3 py-1.5 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/20 dark:border-white/10 text-sm placeholder:text-pine/45 dark:placeholder:text-offwhite/40"
          />
        </div>
      </div>

      {/* 4 Kartu Ringkasan KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10">
          <span className="text-[11px] font-bold uppercase tracking-wider text-pine/65 dark:text-offwhite/60 block">
            Total pelanggan
          </span>
          <p className="font-heading font-extrabold text-3xl sm:text-4xl mt-1.5 tabular-nums">
            {summary.totalPelanggan}
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10">
          <span className="text-[11px] font-bold uppercase tracking-wider text-pine/65 dark:text-offwhite/60 block">
            Total transaksi
          </span>
          <p className="font-heading font-extrabold text-3xl sm:text-4xl mt-1.5 tabular-nums">
            {summary.totalTransaksi} kali
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10">
          <span className="text-[11px] font-bold uppercase tracking-wider text-pine/65 dark:text-offwhite/60 block">
            Total nilai sewa
          </span>
          <p className="font-heading font-extrabold text-3xl sm:text-4xl text-pine dark:text-amber mt-1.5 tabular-nums">
            {formatRupiah(summary.totalNilaiSewa)}
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10">
          <span className="text-[11px] font-bold uppercase tracking-wider text-pine/65 dark:text-offwhite/60 block">
            Pernah terlambat
          </span>
          <p className="font-heading font-extrabold text-3xl sm:text-4xl text-brandred dark:text-red-400 mt-1.5 tabular-nums">
            {summary.pernahTerlambat} pelanggan
          </p>
        </div>
      </div>

      {/* Tabel Database Pelanggan */}
      <div className="rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 overflow-hidden">
        {custQuery.isLoading ? (
          <div className="p-8 text-center">
            <p className="font-heading font-bold uppercase text-xl">Memuat data pelanggan...</p>
          </div>
        ) : customers.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-heading font-bold uppercase text-2xl">
              Tidak ada pelanggan yang cocok
            </p>
            <p className="text-xs text-pine/70 dark:text-offwhite/70 mt-1">
              Ubah kata kunci pencarian nama atau nomor WhatsApp.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border-collapse min-w-[880px] tabular-nums">
                <thead>
                  <tr className="bg-pine/[0.04] dark:bg-white/[0.03] border-b border-pine/10 dark:border-white/10 text-left text-[11px] uppercase font-bold tracking-wider text-pine/65 dark:text-offwhite/55">
                    <th className="py-3.5 px-4">Nama &amp; WhatsApp</th>
                    <th className="py-3.5 px-4">Total transaksi</th>
                    <th className="py-3.5 px-4">Total nilai sewa</th>
                    <th className="py-3.5 px-4">Riwayat terlambat</th>
                    <th className="py-3.5 px-4">Riwayat pesanan</th>
                    <th className="py-3.5 px-4">Catatan internal</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine/10 dark:divide-white/[0.07]">
                  {customers.map((c) => {
                    const initials = getInitials(c.nama);
                    const hasLate = Number(c.riwayat_keterlambatan || 0) > 0;
                    return (
                      <tr
                        key={c.id}
                        className="hover:bg-pine/[0.03] dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <span className="w-9 h-9 rounded-full bg-brandgreen/15 text-brandgreen dark:bg-emerald-500/20 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0">
                              {initials}
                            </span>
                            <div className="min-w-0">
                              <p className="font-bold text-sm leading-tight">{c.nama}</p>
                              <p className="text-xs text-pine/65 dark:text-offwhite/55 mt-0.5">
                                {c.whatsapp}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-bold whitespace-nowrap">
                          {c.total_transaksi} kali
                        </td>
                        <td className="py-3.5 px-4 font-bold whitespace-nowrap">
                          {formatRupiah(c.total_belanja)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {hasLate ? (
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-brandred/15 text-brandred dark:bg-red-500/15 dark:text-red-300 border border-brandred/30 dark:border-red-400/30 text-[11px] font-semibold">
                              {c.riwayat_keterlambatan}x terlambat
                            </span>
                          ) : (
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-brandgreen/15 text-brandgreen dark:bg-emerald-500/15 dark:text-emerald-300 border border-brandgreen/30 dark:border-emerald-400/30 text-[11px] font-semibold">
                              Tepat waktu
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1.5">
                            {c.orders?.slice(0, 3).map((ord: any) => (
                              <Link
                                key={ord.id}
                                to={`/admin/pesanan/${ord.id}`}
                                className="px-2.5 py-1 rounded-lg bg-pine/10 dark:bg-[#0c1b12] border border-pine/20 dark:border-white/15 text-xs font-bold hover:border-pine/50 dark:hover:border-amber/60 whitespace-nowrap"
                                title={`${formatTanggalIndo(ord.tanggal_ambil)} (${ord.status})`}
                              >
                                {ord.kode}
                              </Link>
                            ))}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 max-w-xs">
                          {c.catatan_internal ? (
                            <p className="text-xs text-pine/85 dark:text-offwhite/85 leading-relaxed">
                              {c.catatan_internal}
                            </p>
                          ) : (
                            <p className="text-xs italic text-pine/45 dark:text-offwhite/45">
                              Belum ada catatan
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCustomer(c);
                              setCatatanInternal(c.catatan_internal || '');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-pine/30 dark:border-amber/45 text-pine dark:text-amber bg-offwhite dark:bg-amber/[0.06] font-bold text-xs inline-flex items-center gap-1.5 hover:bg-amber/15"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Ubah catatan</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-2.5 border-t border-pine/10 dark:border-white/10 text-xs text-pine/65 dark:text-offwhite/55 tabular-nums">
              Menampilkan {customers.length} pelanggan
            </div>
          </>
        )}
      </div>

      {editingCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveNote}
            className="w-full max-w-md rounded-xl bg-offwhite dark:bg-pine-dark p-6 border border-pine/25 shadow-2xl space-y-4"
          >
            <h2 className="font-heading font-extrabold uppercase text-2xl">
              Catatan internal: {editingCustomer.nama}
            </h2>
            <textarea
              rows={3}
              value={catatanInternal}
              onChange={(e) => setCatatanInternal(e.target.value)}
              placeholder="Catatan kondisi pengembalian, ketepatan waktu, atau preferensi pelanggan..."
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-pine-surface border border-pine/30 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCustomer(null)}
                className="min-h-[40px] px-4 py-1.5 rounded-lg border border-pine/30 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-5 py-1.5 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold uppercase"
              >
                Simpan catatan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
