import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, Search } from 'lucide-react';
import { apiFetch, getStoredUser } from '../../lib/api';
import {
  formatRupiah,
  getOrderStatusLabel,
  getPaymentStatusLabel,
} from '../../lib/format';

type TabKey =
  | 'SEMUA'
  | 'MENUNGGU_KONFIRMASI'
  | 'DIKONFIRMASI'
  | 'SEDANG_DISEWA'
  | 'TERLAMBAT'
  | 'SELESAI'
  | 'DITOLAK_DIBATALKAN';

const SHORT_MONTHS = [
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

function formatShortRange(startStr: string, endStr: string): string {
  const s = startStr.split('-');
  const e = endStr.split('-');
  if (s.length !== 3 || e.length !== 3) return `${startStr} - ${endStr}`;
  const sDay = Number(s[2]);
  const sMon = SHORT_MONTHS[Number(s[1]) - 1] || s[1];
  const eDay = Number(e[2]);
  const eMon = SHORT_MONTHS[Number(e[1]) - 1] || e[1];
  const eYear = e[0];
  if (s[0] === e[0] && s[1] === e[1]) {
    return `${sDay} ${sMon} - ${eDay} ${eMon} ${eYear}`;
  }
  if (s[0] === e[0]) {
    return `${sDay} ${sMon} - ${eDay} ${eMon} ${eYear}`;
  }
  return `${sDay} ${sMon} ${s[0]} - ${eDay} ${eMon} ${eYear}`;
}

function formatDateAndTime(isoStr: string): { date: string; time: string } {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return { date: isoStr, time: '' };
  const day = d.getDate();
  const mon = SHORT_MONTHS[d.getMonth()] || '';
  const year = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return {
    date: `${day} ${mon} ${year}`,
    time: `${hh}.${mm}`,
  };
}

function getCustomerInitials(name?: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'PL';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

const AVATAR_TONES = [
  'bg-indigo-500/20 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200',
  'bg-rose-500/20 text-rose-700 dark:bg-rose-500/25 dark:text-rose-200',
  'bg-emerald-500/20 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-200',
  'bg-amber/25 text-pine dark:bg-amber/20 dark:text-amber',
  'bg-sky-500/20 text-sky-700 dark:bg-sky-500/25 dark:text-sky-200',
];

function getOrderPillStyle(status: string): { pill: string; dot: string } {
  switch (status) {
    case 'MENUNGGU_KONFIRMASI':
      return {
        pill: 'bg-amber/20 text-pine dark:bg-amber/15 dark:text-amber border border-amber/35',
        dot: 'bg-amber',
      };
    case 'DIKONFIRMASI':
    case 'SELESAI':
      return {
        pill: 'bg-brandgreen/15 text-brandgreen dark:bg-emerald-500/15 dark:text-emerald-300 border border-brandgreen/30 dark:border-emerald-400/30',
        dot: 'bg-brandgreen dark:bg-emerald-400',
      };
    case 'SEDANG_DISEWA':
      return {
        pill: 'bg-sky-500/15 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300 border border-sky-400/30',
        dot: 'bg-sky-500 dark:bg-sky-400',
      };
    case 'TERLAMBAT':
    case 'DITOLAK':
    case 'DIBATALKAN':
      return {
        pill: 'bg-brandred/15 text-brandred dark:bg-red-500/15 dark:text-red-300 border border-brandred/30 dark:border-red-400/30',
        dot: 'bg-brandred dark:bg-red-400',
      };
    default:
      return {
        pill: 'bg-pine/10 text-pine dark:bg-white/10 dark:text-offwhite border border-pine/20 dark:border-white/15',
        dot: 'bg-pine/60 dark:bg-offwhite/60',
      };
  }
}

function getPaymentPillStyle(status: string): { pill: string; dot: string } {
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
        pill: 'bg-amber/15 text-pine dark:bg-amber/15 dark:text-amber border border-amber/30',
        dot: 'bg-amber',
      };
    default:
      return {
        pill: 'bg-pine/10 text-pine/75 dark:bg-white/[0.07] dark:text-offwhite/70 border border-pine/15 dark:border-white/10',
        dot: 'bg-pine/45 dark:bg-offwhite/45',
      };
  }
}

export function AdminOrdersPage() {
  const navigate = useNavigate();
  const user = getStoredUser();
  const isPetugas = user?.role === 'petugas';

  const [activeTab, setActiveTab] = useState<TabKey>('SEMUA');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState<'terbaru' | 'ambil_terdekat'>('terbaru');
  const [onlyTodayForPetugas, setOnlyTodayForPetugas] = useState<boolean>(false);

  const ordersQuery = useQuery({
    queryKey: ['admin-orders'],
    queryFn: () =>
      apiFetch<{ today: string; counts: Record<string, number>; orders: any[] }>(
        '/api/admin/orders'
      ),
    refetchInterval: 10000,
  });

  const orders = ordersQuery.data?.orders || [];
  const counts = ordersQuery.data?.counts || {};
  const today = ordersQuery.data?.today || '';

  const filteredOrders = useMemo(() => {
    let list = [...orders];

    if (onlyTodayForPetugas && today) {
      list = list.filter(
        (o) =>
          o.tanggal_ambil === today ||
          o.tanggal_kembali === today ||
          o.status_efektif === 'TERLAMBAT' ||
          o.status_efektif === 'SEDANG_DISEWA'
      );
    }

    if (activeTab !== 'SEMUA') {
      if (activeTab === 'DITOLAK_DIBATALKAN') {
        list = list.filter((o) => o.status === 'DITOLAK' || o.status === 'DIBATALKAN');
      } else if (activeTab === 'TERLAMBAT') {
        list = list.filter((o) => o.status_efektif === 'TERLAMBAT');
      } else if (activeTab === 'SEDANG_DISEWA') {
        list = list.filter((o) => o.status_efektif === 'SEDANG_DISEWA');
      } else {
        list = list.filter((o) => o.status === activeTab);
      }
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (o) =>
          o.kode.toLowerCase().includes(q) ||
          o.customer?.nama?.toLowerCase().includes(q) ||
          o.customer?.whatsapp?.toLowerCase().includes(q)
      );
    }

    if (startDate) {
      list = list.filter((o) => o.tanggal_ambil >= startDate);
    }
    if (endDate) {
      list = list.filter((o) => o.tanggal_ambil <= endDate);
    }

    if (sortBy === 'ambil_terdekat') {
      list.sort((a, b) => a.tanggal_ambil.localeCompare(b.tanggal_ambil));
    } else {
      list.sort(
        (a, b) => new Date(b.dibuat_pada).getTime() - new Date(a.dibuat_pada).getTime()
      );
    }

    return list;
  }, [orders, activeTab, search, startDate, endDate, sortBy, onlyTodayForPetugas, today]);

  const tabs: Array<{ key: TabKey; label: string; count: number }> = [
    { key: 'SEMUA', label: 'Semua', count: counts.SEMUA || 0 },
    {
      key: 'MENUNGGU_KONFIRMASI',
      label: 'Menunggu konfirmasi',
      count: counts.MENUNGGU_KONFIRMASI || 0,
    },
    { key: 'DIKONFIRMASI', label: 'Dikonfirmasi', count: counts.DIKONFIRMASI || 0 },
    { key: 'SEDANG_DISEWA', label: 'Sedang disewa', count: counts.SEDANG_DISEWA || 0 },
    { key: 'TERLAMBAT', label: 'Terlambat', count: counts.TERLAMBAT || 0 },
    { key: 'SELESAI', label: 'Selesai', count: counts.SELESAI || 0 },
    {
      key: 'DITOLAK_DIBATALKAN',
      label: 'Ditolak / dibatalkan',
      count: counts.DITOLAK_DIBATALKAN || 0,
    },
  ];

  const pendingCount = counts.MENUNGGU_KONFIRMASI || 0;

  return (
    <div className="space-y-5">
      {/* Header Inbox Pesanan */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-heading font-extrabold uppercase text-4xl tracking-tight">
            Inbox pesanan
          </h1>
          <p className="text-xs sm:text-sm text-pine/75 dark:text-offwhite/70 mt-0.5">
            Pantau pesanan masuk, periksa bentrok stok, dan proses pengambilan atau pengembalian
            alat.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {isPetugas && (
            <label className="hidden sm:flex items-center gap-2 text-xs font-bold bg-offwhite-card dark:bg-[#12261b] px-3 py-2 rounded-xl border border-pine/20 dark:border-white/10 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyTodayForPetugas}
                onChange={(e) => setOnlyTodayForPetugas(e.target.checked)}
                className="w-4 h-4 accent-pine"
              />
              <span>Jadwal hari ini &amp; aktif</span>
            </label>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('MENUNGGU_KONFIRMASI')}
            title="Lihat pesanan menunggu konfirmasi"
            aria-label={`Pesanan menunggu konfirmasi: ${pendingCount}`}
            className="w-11 h-11 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 flex items-center justify-center relative hover:border-pine/40 dark:hover:border-white/30 transition-colors"
          >
            <Bell className="w-4 h-4" />
            {pendingCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-brandred text-offwhite text-[11px] font-extrabold tabular-nums flex items-center justify-center">
                {pendingCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {isPetugas && (
        <label className="flex sm:hidden items-center gap-2 text-xs font-bold bg-offwhite-card dark:bg-[#12261b] px-3 py-2 rounded-xl border border-pine/20 dark:border-white/10 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyTodayForPetugas}
            onChange={(e) => setOnlyTodayForPetugas(e.target.checked)}
            className="w-4 h-4 accent-pine"
          />
          <span>Hanya tampilkan jadwal hari ini &amp; aktif</span>
        </label>
      )}

      {/* Pill Filter Status */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1" role="tablist">
        {tabs.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.key)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 shrink-0 transition-colors ${
                active
                  ? 'bg-amber text-pine font-bold shadow-sm'
                  : 'bg-offwhite-card dark:bg-[#142b1e] text-pine/85 dark:text-offwhite/85 border border-pine/15 dark:border-white/10 hover:border-pine/35 dark:hover:border-white/25'
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums flex items-center justify-center ${
                  active
                    ? 'bg-pine text-offwhite'
                    : 'bg-pine/10 text-pine dark:bg-white/10 dark:text-offwhite/85'
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Kartu Filter Pencarian, Rentang Tanggal, dan Urutan */}
      <div className="p-4 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-5">
          <label
            htmlFor="order-search"
            className="block text-[11px] font-bold uppercase tracking-wider text-pine/70 dark:text-offwhite/65 mb-1.5"
          >
            Cari kode / nama / WhatsApp
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-pine/50 dark:text-offwhite/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="order-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ketik ATC-10001, Bima, atau 0812..."
              className="w-full min-h-[42px] pl-9 pr-3 py-1.5 rounded-lg bg-white dark:bg-[#0c1b12] border border-pine/20 dark:border-white/10 text-sm placeholder:text-pine/45 dark:placeholder:text-offwhite/40"
            />
          </div>
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="order-start"
            className="block text-[11px] font-bold uppercase tracking-wider text-pine/70 dark:text-offwhite/65 mb-1.5"
          >
            Dari tanggal ambil
          </label>
          <input
            id="order-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full min-h-[42px] px-3 py-1.5 rounded-lg bg-white dark:bg-[#0c1b12] border border-pine/20 dark:border-white/10 text-sm tabular-nums"
          />
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="order-end"
            className="block text-[11px] font-bold uppercase tracking-wider text-pine/70 dark:text-offwhite/65 mb-1.5"
          >
            Sampai tanggal ambil
          </label>
          <input
            id="order-end"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full min-h-[42px] px-3 py-1.5 rounded-lg bg-white dark:bg-[#0c1b12] border border-pine/20 dark:border-white/10 text-sm tabular-nums"
          />
        </div>

        <div className="lg:col-span-3">
          <label
            htmlFor="order-sort"
            className="block text-[11px] font-bold uppercase tracking-wider text-pine/70 dark:text-offwhite/65 mb-1.5"
          >
            Urutan
          </label>
          <select
            id="order-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="w-full min-h-[42px] px-3 py-1.5 rounded-lg bg-white dark:bg-[#0c1b12] border border-pine/20 dark:border-white/10 text-sm font-medium"
          >
            <option value="terbaru">Waktu masuk terbaru</option>
            <option value="ambil_terdekat">Tanggal ambil terdekat</option>
          </select>
        </div>
      </div>

      {/* Tabel Pesanan */}
      <div className="rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 overflow-hidden">
        {ordersQuery.isLoading ? (
          <div className="p-8 text-center">
            <p className="font-heading font-bold uppercase text-xl">Memuat daftar pesanan...</p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-heading font-bold uppercase text-2xl">
              Tidak ada pesanan pada filter ini
            </p>
            <p className="text-xs text-pine/70 dark:text-offwhite/70 mt-1">
              Ubah kata kunci pencarian atau pilih tab Semua untuk melihat seluruh pesanan.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveTab('SEMUA');
                setSearch('');
                setStartDate('');
                setEndDate('');
              }}
              className="mt-3 min-h-[40px] px-4 py-1.5 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold"
            >
              Reset filter pesanan
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border-collapse min-w-[880px]">
                <thead>
                  <tr className="bg-pine/[0.04] dark:bg-white/[0.03] border-b border-pine/10 dark:border-white/10 text-left text-[11px] uppercase font-bold tracking-wider text-pine/65 dark:text-offwhite/55">
                    <th className="py-3.5 px-4">Kode</th>
                    <th className="py-3.5 px-4">Pelanggan</th>
                    <th className="py-3.5 px-4">Jadwal sewa</th>
                    <th className="py-3.5 px-4">Item</th>
                    <th className="py-3.5 px-4 text-right">Total sewa</th>
                    <th className="py-3.5 px-4">Status &amp; pembayaran</th>
                    <th className="py-3.5 px-4">Waktu masuk</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine/10 dark:divide-white/[0.07]">
                  {filteredOrders.map((ord, idx) => {
                    const totalUnits =
                      ord.order_items?.reduce((s: number, i: any) => s + i.qty, 0) || 0;
                    const initials = getCustomerInitials(ord.customer?.nama);
                    const avatarTone = AVATAR_TONES[idx % AVATAR_TONES.length];
                    const orderPill = getOrderPillStyle(ord.status_efektif);
                    const paymentPill = getPaymentPillStyle(ord.ringkasan_pembayaran);
                    const masuk = formatDateAndTime(ord.dibuat_pada);

                    return (
                      <tr
                        key={ord.id}
                        onClick={() => navigate(`/admin/pesanan/${ord.id}`)}
                        className="hover:bg-pine/[0.03] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <Link
                              to={`/admin/pesanan/${ord.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="font-heading font-extrabold text-xl tracking-wide text-pine dark:text-amber hover:underline tabular-nums"
                            >
                              {ord.kode}
                            </Link>
                            {ord.pesanan_baru && (
                              <span className="px-1.5 py-0.5 rounded bg-amber text-pine text-[10px] font-extrabold uppercase tracking-wider">
                                Baru
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center shrink-0 ${avatarTone}`}
                            >
                              {initials}
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-sm leading-tight truncate max-w-[180px]">
                                {ord.customer?.nama}
                              </p>
                              <p className="text-xs text-pine/65 dark:text-offwhite/55 tabular-nums mt-0.5">
                                {ord.customer?.whatsapp}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                          <p className="font-semibold text-xs sm:text-sm">
                            {formatShortRange(ord.tanggal_ambil, ord.tanggal_kembali)}
                          </p>
                          <p className="text-xs text-pine/65 dark:text-offwhite/55 mt-0.5">
                            {ord.durasi_hari} hari ·{' '}
                            {ord.metode_penerimaan === 'ANTAR_KE_LOKASI'
                              ? 'Antar ke lokasi'
                              : 'Ambil di toko'}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap font-bold tabular-nums">
                          {totalUnits} unit
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap tabular-nums">
                          <p className="font-bold text-sm">{formatRupiah(ord.subtotal)}</p>
                          <p className="text-xs text-pine/65 dark:text-offwhite/55 mt-0.5">
                            + Deposit {formatRupiah(ord.deposit)}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${orderPill.pill}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${orderPill.dot}`} />
                              <span>{getOrderStatusLabel(ord.status_efektif)}</span>
                            </span>
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${paymentPill.pill}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${paymentPill.dot}`} />
                              <span>{getPaymentStatusLabel(ord.ringkasan_pembayaran)}</span>
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums text-xs">
                          <p className="font-medium">{masuk.date}</p>
                          {masuk.time && (
                            <p className="text-pine/65 dark:text-offwhite/55 mt-0.5">{masuk.time}</p>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <Link
                            to={`/admin/pesanan/${ord.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="min-h-[34px] px-3 py-1 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs inline-flex items-center hover:opacity-90"
                          >
                            Kelola
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-2.5 border-t border-pine/10 dark:border-white/10 text-xs text-pine/65 dark:text-offwhite/55 tabular-nums">
              Menampilkan {filteredOrders.length} dari {orders.length} pesanan · gulir untuk melihat
              sisanya
            </div>
          </>
        )}
      </div>
    </div>
  );
}
