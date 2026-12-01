import React, { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { readFastCache, writeFastCache } from '../lib/fastCache';
import { ResponsivePagination, SkeletonCard, useResponsivePageSize } from '../components/ui';
import { formatRupiah, formatTanggalIndo } from '../lib/format';
import {
  addDaysToDateString,
  calculateTieredItemRentalCost,
  calculateTieredItemSavings,
} from '../../shared/businessRules';
import { CatalogItemDTO } from '../../shared/types';
import { EquipmentIllustration } from '../components/EquipmentIllustration';
import { CustomerShell } from '../components/CustomerShell';
import { useCart } from '../lib/cart';

const DEFAULT_CATEGORIES = ['Tenda', 'Tas', 'Tidur', 'Masak', 'Cahaya', 'Aksesori'];

export function CatalogPage() {
  const {
    today,
    tanggalAmbil,
    tanggalKembali,
    durasiHari,
    handleTanggalAmbilChange,
    handleTanggalKembaliChange,
    cart,
    addToCart,
    syncCartStock,
    setPersentaseDeposit,
  } = useCart();

  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'rekomendasi' | 'termurah' | 'termahal'>('rekomendasi');
  const [isMobileDateOpen, setIsMobileDateOpen] = useState(false);
  const { pageSize } = useResponsivePageSize({ mobile: 6, tablet: 9, desktop: 12 });
  const [currentPage, setCurrentPage] = useState(1);

  const catalogCacheKey = `catalog:${tanggalAmbil}:${tanggalKembali}`;
  const catalogQuery = useQuery({
    queryKey: ['catalog', tanggalAmbil, tanggalKembali],
    queryFn: async () => {
      const data = await apiFetch<{
        tanggal_ambil: string;
        tanggal_kembali: string;
        durasi_hari: number;
        persentase_deposit: number;
        categories?: string[];
        items: CatalogItemDTO[];
      }>(`/api/catalog?tanggal_ambil=${tanggalAmbil}&tanggal_kembali=${tanggalKembali}`);
      writeFastCache(catalogCacheKey, data, 120_000);
      return data;
    },
    initialData: () => readFastCache(catalogCacheKey),
    staleTime: 60_000,
  });

  const catalogItems = catalogQuery.data?.items || [];

  const categories = useMemo(() => {
    const base = catalogQuery.data?.categories?.length
      ? catalogQuery.data.categories
      : DEFAULT_CATEGORIES;
    const set = new Set<string>(base);
    for (const it of catalogItems) {
      if (it.kategori && it.kategori.trim()) set.add(it.kategori.trim());
    }
    return ['Semua', ...Array.from(set)];
  }, [catalogQuery.data?.categories, catalogItems]);

  useEffect(() => {
    if (catalogQuery.data?.items) {
      syncCartStock(catalogQuery.data.items);
      if (catalogQuery.data.persentase_deposit) {
        setPersentaseDeposit(catalogQuery.data.persentase_deposit);
      }
    }
  }, [catalogQuery.data]);

  const filteredItems = useMemo(() => {
    let list = [...catalogItems];
    if (selectedCategory !== 'Semua') {
      list = list.filter((it) => it.kategori === selectedCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (it) =>
          it.nama.toLowerCase().includes(q) ||
          it.deskripsi.toLowerCase().includes(q) ||
          it.kategori.toLowerCase().includes(q)
      );
    }
    if (sortBy === 'termurah') {
      list.sort((a, b) => a.harga_per_hari - b.harga_per_hari);
    } else if (sortBy === 'termahal') {
      list.sort((a, b) => b.harga_per_hari - a.harga_per_hari);
    }
    return list;
  }, [catalogItems, selectedCategory, searchQuery, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, searchQuery, sortBy, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, safePage, pageSize]);

  const handlePageChange = (nextPage: number) => {
    setCurrentPage(nextPage);
    const el = document.getElementById('katalog');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <CustomerShell>
      {/* Judul Halaman Katalog */}
      <section className="bg-pine text-offwhite py-6 sm:py-8 border-b border-offwhite/15">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <h1 className="font-heading font-extrabold uppercase text-3xl sm:text-6xl tracking-tight">
            Katalog perlengkapan kemah
          </h1>
          <p className="mt-1.5 text-xs sm:text-base text-offwhite/85 max-w-2xl leading-relaxed">
            Pilih tanggal ambil dan kembali di bawah ini untuk memantau stok unit yang tersedia
            secara langsung dan menambahkannya ke keranjang sewa Anda.
          </p>
        </div>
      </section>

      {/* Bar Filter Sticky (Kompak di Mobile, Lengkap di Desktop) */}
      <div
        id="katalog"
        className="sticky top-14 sm:top-16 z-20 bg-offwhite/95 dark:bg-pine-dark/95 backdrop-blur-sm border-b border-pine/15 dark:border-offwhite/15 py-2.5 sm:py-3.5"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-2.5 sm:space-y-3">
          {/* Tampilan Mobile (< lg): Baris Ringkas Cari + Tombol Jadwal & Urutan */}
          <div className="flex lg:hidden items-center gap-2">
            <div className="flex-1 min-w-0">
              <label htmlFor="input-cari-mobile" className="sr-only">
                Cari alat
              </label>
              <input
                id="input-cari-mobile"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari tenda, tas, kompor..."
                className="w-full min-h-[40px] px-3 py-1.5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/25 dark:border-offwhite/25 text-xs sm:text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => setIsMobileDateOpen((prev) => !prev)}
              aria-expanded={isMobileDateOpen}
              className="min-h-[40px] px-3 py-1.5 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs shrink-0 flex items-center gap-1.5 tabular-nums"
            >
              <span>Jadwal ({durasiHari} hr)</span>
              <span>{isMobileDateOpen ? '▲' : '▼'}</span>
            </button>
          </div>

          {/* Panel Tanggal & Urutan Mobile yang Bisa Dibuka/Tutup */}
          {isMobileDateOpen && (
            <div className="lg:hidden p-3 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/20 dark:border-offwhite/20 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label
                  htmlFor="mobile-tanggal-ambil"
                  className="block text-[11px] font-bold uppercase tracking-wider mb-1"
                >
                  Tanggal ambil
                </label>
                <input
                  id="mobile-tanggal-ambil"
                  type="date"
                  min={today}
                  value={tanggalAmbil}
                  onChange={(e) => handleTanggalAmbilChange(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 py-1.5 rounded bg-offwhite dark:bg-pine-dark border border-pine/25 dark:border-offwhite/25 text-xs font-medium tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="mobile-tanggal-kembali"
                  className="block text-[11px] font-bold uppercase tracking-wider mb-1"
                >
                  Tanggal kembali ({durasiHari} hari)
                </label>
                <input
                  id="mobile-tanggal-kembali"
                  type="date"
                  min={addDaysToDateString(tanggalAmbil, 1)}
                  value={tanggalKembali}
                  onChange={(e) => handleTanggalKembaliChange(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 py-1.5 rounded bg-offwhite dark:bg-pine-dark border border-pine/25 dark:border-offwhite/25 text-xs font-medium tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="mobile-select-urutan"
                  className="block text-[11px] font-bold uppercase tracking-wider mb-1"
                >
                  Urutkan harga
                </label>
                <select
                  id="mobile-select-urutan"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="w-full min-h-[40px] px-2.5 py-1.5 rounded bg-offwhite dark:bg-pine-dark border border-pine/25 dark:border-offwhite/25 text-xs font-medium"
                >
                  <option value="rekomendasi">Rekomendasi</option>
                  <option value="termurah">Harga terendah</option>
                  <option value="termahal">Harga tertinggi</option>
                </select>
              </div>
            </div>
          )}

          {/* Tampilan Desktop (lg+): Baris Lengkap */}
          <div className="hidden lg:grid lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-3">
              <label
                htmlFor="input-tanggal-ambil"
                className="block text-xs font-bold uppercase tracking-wider mb-1"
              >
                Tanggal ambil
              </label>
              <input
                id="input-tanggal-ambil"
                type="date"
                min={today}
                value={tanggalAmbil}
                onChange={(e) => handleTanggalAmbilChange(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/25 dark:border-offwhite/25 text-sm font-medium tabular-nums"
              />
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="input-tanggal-kembali"
                className="block text-xs font-bold uppercase tracking-wider mb-1"
              >
                Tanggal kembali
              </label>
              <input
                id="input-tanggal-kembali"
                type="date"
                min={addDaysToDateString(tanggalAmbil, 1)}
                value={tanggalKembali}
                onChange={(e) => handleTanggalKembaliChange(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/25 dark:border-offwhite/25 text-sm font-medium tabular-nums"
              />
            </div>

            <div className="lg:col-span-1 flex items-center">
              <div
                aria-label="Durasi sewa"
                className="w-full min-h-[44px] px-3 py-2 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-heading font-extrabold uppercase text-lg flex items-center justify-center tabular-nums"
              >
                {durasiHari} hari
              </div>
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="input-cari-alat"
                className="block text-xs font-bold uppercase tracking-wider mb-1"
              >
                Cari alat
              </label>
              <input
                id="input-cari-alat"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ketik nama tenda, tas, kompor..."
                className="w-full min-h-[44px] px-3 py-2 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/25 dark:border-offwhite/25 text-sm"
              />
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="select-urutan"
                className="block text-xs font-bold uppercase tracking-wider mb-1"
              >
                Urutkan
              </label>
              <select
                id="select-urutan"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="w-full min-h-[44px] px-3 py-2 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/25 dark:border-offwhite/25 text-sm font-medium"
              >
                <option value="rekomendasi">Rekomendasi</option>
                <option value="termurah">Harga terendah</option>
                <option value="termahal">Harga tertinggi</option>
              </select>
            </div>
          </div>

          {/* Baris 2: Pill Kategori */}
          <div
            className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-0.5"
            role="tablist"
            aria-label="Filter kategori alat"
          >
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[36px] sm:min-h-[40px] px-3.5 sm:px-4 py-1 sm:py-1.5 rounded-full text-xs font-bold uppercase tracking-wider shrink-0 transition-colors ${
                    active
                      ? 'bg-pine text-offwhite dark:bg-amber dark:text-pine'
                      : 'bg-offwhite-card dark:bg-pine-surface text-pine dark:text-offwhite border border-pine/20 dark:border-offwhite/20 hover:border-pine'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Katalog Grid */}
      <section className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5 sm:mb-6">
          <p className="text-xs sm:text-sm text-pine/75 dark:text-offwhite/75">
            Menampilkan ketersediaan unit untuk tanggal{' '}
            <strong className="tabular-nums">{formatTanggalIndo(tanggalAmbil)}</strong> sampai{' '}
            <strong className="tabular-nums">{formatTanggalIndo(tanggalKembali)}</strong> (
            {durasiHari} hari).
          </p>
          <p className="text-xs font-semibold uppercase tracking-wider text-pine/70 dark:text-offwhite/70 tabular-nums">
            {filteredItems.length} alat ditemukan
          </p>
        </div>

        {/* Loading State */}
        {catalogQuery.isLoading && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-6">
            {Array.from({ length: pageSize }).map((_, idx) => (
              <SkeletonCard key={idx} />
            ))}
          </div>
        )}

        {/* Error State */}
        {catalogQuery.isError && (
          <div className="p-6 sm:p-8 rounded bg-brandred/10 border border-brandred text-brandred dark:text-offwhite">
            <h2 className="font-heading font-bold uppercase text-xl sm:text-2xl">
              Gagal memuat data katalog
            </h2>
            <p className="text-xs sm:text-sm mt-1">
              {(catalogQuery.error as Error)?.message ||
                'Koneksi ke server terputus. Silakan muat ulang daftar alat.'}
            </p>
            <button
              type="button"
              onClick={() => catalogQuery.refetch()}
              className="mt-4 min-h-[42px] px-4 py-2 rounded bg-brandred text-offwhite text-xs sm:text-sm font-bold"
            >
              Muat ulang katalog
            </button>
          </div>
        )}

        {/* Empty State */}
        {!catalogQuery.isLoading && !catalogQuery.isError && filteredItems.length === 0 && (
          <div className="p-8 sm:p-10 text-center rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
            <h2 className="font-heading font-bold uppercase text-2xl sm:text-3xl">
              Tidak ada alat yang cocok dengan pencarian Anda
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-pine/75 dark:text-offwhite/75 max-w-md mx-auto">
              Kata kunci &ldquo;{searchQuery}&rdquo; pada kategori {selectedCategory} tidak
              menemukan hasil. Coba gunakan kata kunci yang lebih umum atau tampilkan semua
              kategori.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('Semua');
                setSortBy('rekomendasi');
              }}
              className="mt-5 min-h-[44px] px-5 py-2.5 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs sm:text-sm"
            >
              Reset pencarian & filter
            </button>
          </div>
        )}

        {/* Product Grid: Mobile 2 kolom, Tablet 3 kolom, Desktop 4 kolom */}
        {!catalogQuery.isLoading && !catalogQuery.isError && filteredItems.length > 0 && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-6">
              {paginatedItems.map((item, idx) => {
              const inCartQty = cart.find((c) => c.item_id === item.id)?.qty || 0;
              const isOut = item.stok_tersedia <= 0;
              const isLowStock = item.stok_tersedia > 0 && item.stok_tersedia <= 3;
              const isMaxReached = inCartQty >= item.stok_tersedia;

              return (
                <article
                  key={item.id}
                  data-tour={idx === 0 ? 'catalog-card' : undefined}
                  className="flex flex-col rounded-lg bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 overflow-hidden min-w-0"
                >
                  <div className="relative">
                    <EquipmentIllustration
                      fotoUrl={item.foto_url}
                      kategori={item.kategori}
                      nama={item.nama}
                      priority={idx < 4}
                      className="w-full h-32 sm:h-44 lg:h-48"
                    />
                    <div className="absolute top-2 left-2 sm:top-3 sm:left-3">
                      {isOut ? (
                        <span className="inline-block px-2 sm:px-2.5 py-0.5 sm:py-1 rounded bg-brandred text-offwhite text-[10px] sm:text-xs font-bold uppercase tracking-wider">
                          Habis
                        </span>
                      ) : isLowStock ? (
                        <span className="inline-block px-2 sm:px-2.5 py-0.5 sm:py-1 rounded bg-amber text-pine text-[10px] sm:text-xs font-extrabold uppercase tracking-wider tabular-nums">
                          Sisa {item.stok_tersedia}
                        </span>
                      ) : (
                        <span className="inline-block px-2 sm:px-2.5 py-0.5 sm:py-1 rounded bg-brandgreen text-offwhite text-[10px] sm:text-xs font-bold uppercase tracking-wider tabular-nums">
                          Tersedia ({item.stok_tersedia})
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between gap-2 sm:gap-3.5 min-w-0">
                    <div className="min-w-0">
                      <h3 className="font-heading font-bold uppercase text-base sm:text-xl lg:text-2xl leading-tight line-clamp-2">
                        {item.nama}
                      </h3>
                      <p className="hidden sm:line-clamp-2 mt-1.5 text-xs sm:text-sm text-pine/75 dark:text-offwhite/75">
                        {item.deskripsi}
                      </p>
                    </div>

                    <div className="pt-2 sm:pt-3 border-t border-pine/10 dark:border-offwhite/10 space-y-2">
                      {(item.harga_hari_2 != null || item.harga_hari_3_dst != null) && (
                        <div className="hidden sm:block p-2 rounded bg-pine/[0.04] dark:bg-pine-dark/70 border border-pine/10 dark:border-offwhite/10 text-[11px] space-y-0.5 tabular-nums">
                          <div className="flex justify-between gap-1 text-pine/80 dark:text-offwhite/80">
                            <span>Hari ke-2:</span>
                            <strong className="text-pine dark:text-amber">
                              +{formatRupiah(item.harga_hari_2 ?? item.harga_per_hari)} (2 hr:{' '}
                              {formatRupiah(calculateTieredItemRentalCost(item, 2))})
                            </strong>
                          </div>
                          <div className="flex justify-between gap-1 text-pine/80 dark:text-offwhite/80">
                            <span>Hari ke-3 dst.:</span>
                            <strong className="text-pine dark:text-amber">
                              +{formatRupiah(
                                item.harga_hari_3_dst ?? item.harga_hari_2 ?? item.harga_per_hari
                              )}
                              /hr
                            </strong>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                        <div className="min-w-0">
                          <span className="block font-heading font-extrabold text-lg sm:text-2xl tabular-nums leading-none">
                            {formatRupiah(item.harga_per_hari)}
                            <span className="font-sans text-[10px] sm:text-xs font-medium text-pine/70 dark:text-offwhite/70 ml-0.5 sm:ml-1">
                              /hr
                            </span>
                          </span>
                          {durasiHari >= 2 && (
                            <div className="mt-1 text-[10px] sm:text-[11px] tabular-nums flex flex-wrap items-center gap-1">
                              <span className="font-bold text-pine dark:text-amber">
                                {durasiHari} hr:{' '}
                                {formatRupiah(calculateTieredItemRentalCost(item, durasiHari))}
                              </span>
                              {calculateTieredItemSavings(item, durasiHari) > 0 && (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-brandgreen/15 text-brandgreen dark:bg-emerald-500/20 dark:text-emerald-300 font-bold text-[9px] sm:text-[10px]">
                                  Hemat {formatRupiah(calculateTieredItemSavings(item, durasiHari))}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={isOut || isMaxReached}
                          onClick={() => addToCart(item)}
                          className={`w-full sm:w-auto min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-4 py-1.5 sm:py-2 rounded font-bold text-xs sm:text-sm transition-colors shrink-0 ${
                            isOut || isMaxReached
                              ? 'bg-offwhite-muted text-pine/50 dark:bg-pine-dark dark:text-offwhite/40 cursor-not-allowed'
                              : 'bg-pine text-offwhite hover:bg-pine-light dark:bg-amber dark:text-pine dark:hover:bg-amber/90'
                          }`}
                        >
                          {isOut
                            ? 'Habis'
                            : isMaxReached
                            ? `Maks (${inCartQty})`
                            : inCartQty > 0
                            ? `Tambah (${inCartQty})`
                            : 'Tambah'}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
            </div>
            <ResponsivePagination
              page={safePage}
              totalPages={totalPages}
              totalItems={filteredItems.length}
              pageSize={pageSize}
              itemLabel="alat"
              onPageChange={handlePageChange}
            />
          </>
        )}
      </section>
    </CustomerShell>
  );
}
