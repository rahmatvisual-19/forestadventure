import React, { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MessageCircle, Package, Search, Tag } from 'lucide-react';
import { CustomerShell } from '../components/CustomerShell';
import { formatRupiah } from '../lib/format';
import { readFastCache, writeFastCache } from '../lib/fastCache';
import { MpCategory, mpFetch, MpProduct } from '../components/marketplace/marketplaceApi';
import {
  buildWhatsappBuyUrl,
  ProductDetailModal,
} from '../components/marketplace/ProductDetailModal';

export function MarketplacePage() {
  const [detailProductId, setDetailProductId] = useState<number | null>(null);

  const publicSettingsQuery = useQuery({
    queryKey: ['public-settings'],
    queryFn: async () => {
      const res = await fetch('/api/public/settings');
      if (!res.ok) throw new Error('Gagal memuat pengaturan.');
      return res.json() as Promise<{ nama_usaha?: string; kontak_wa?: string }>;
    },
    staleTime: 60_000,
  });

  const whatsappNumber = publicSettingsQuery.data?.kontak_wa || '';

  // Filter & pencarian katalog (dengan debounce)
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [conditionFilter, setConditionFilter] = useState<'' | 'BARU' | 'BEKAS'>('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState<
    'terbaru' | 'harga_terendah' | 'harga_tertinggi' | 'terpopuler'
  >('terbaru');
  const [page, setPage] = useState(1);

  // Data (inisialisasi dari fastCache agar tampilan langsung muncul instan)
  const [categories, setCategories] = useState<MpCategory[]>(
    () => readFastCache<MpCategory[]>('mp-categories') || []
  );
  const [products, setProducts] = useState<MpProduct[]>(
    () => readFastCache<MpProduct[]>('mp-products:default') || []
  );
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, total_pages: 1 });
  const [loadingProducts, setLoadingProducts] = useState(
    () => !(readFastCache<MpProduct[]>('mp-products:default')?.length)
  );
  const [productsError, setProductsError] = useState<string | null>(null);

  // Debounce pencarian 350ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    mpFetch<MpCategory[]>('/api/marketplace/categories')
      .then((data) => {
        setCategories(data);
        writeFastCache('mp-categories', data);
      })
      .catch(() => undefined);
  }, []);

  const loadProducts = useCallback(async () => {
    const params = new URLSearchParams();
    if (debouncedQuery) params.set('q', debouncedQuery);
    if (categoryFilter) params.set('category', categoryFilter);
    if (conditionFilter) params.set('condition', conditionFilter);
    if (minPrice.trim()) params.set('minPrice', minPrice.trim());
    if (maxPrice.trim()) params.set('maxPrice', maxPrice.trim());
    params.set('sort', sortBy);
    params.set('page', String(page));
    params.set('limit', '12');

    const queryStr = params.toString();
    const isDefaultView =
      !debouncedQuery &&
      !categoryFilter &&
      !conditionFilter &&
      !minPrice.trim() &&
      !maxPrice.trim() &&
      sortBy === 'terbaru' &&
      page === 1;
    const cacheKey = isDefaultView ? 'mp-products:default' : `mp-products:${queryStr}`;
    const cached = readFastCache<{
      items: MpProduct[];
      pagination: { page: number; limit: number; total: number; total_pages: number };
    }>(`mp-res:${queryStr}`);

    if (cached) {
      setProducts(cached.items);
      setPagination(cached.pagination);
      setLoadingProducts(false);
    } else if (!isDefaultView || products.length === 0) {
      setLoadingProducts(true);
    }

    setProductsError(null);
    try {
      const data = await mpFetch<{
        items: MpProduct[];
        pagination: { page: number; limit: number; total: number; total_pages: number };
      }>(`/api/products?${queryStr}`);

      setProducts(data.items);
      setPagination(data.pagination);
      writeFastCache(`mp-res:${queryStr}`, data, 120_000);
      if (isDefaultView) {
        writeFastCache(cacheKey, data.items, 120_000);
      }
    } catch (err: any) {
      if (!cached) {
        setProductsError(err.message || 'Gagal memuat katalog barang.');
      }
    } finally {
      setLoadingProducts(false);
    }
  }, [debouncedQuery, categoryFilter, conditionFilter, minPrice, maxPrice, sortBy, page]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setCategoryFilter('');
    setConditionFilter('');
    setMinPrice('');
    setMaxPrice('');
    setSortBy('terbaru');
    setPage(1);
  };

  return (
    <CustomerShell>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Header Jual Beli */}
        <section className="p-5 sm:p-6 rounded-2xl bg-pine text-offwhite border border-offwhite/15 space-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber">
            <Tag className="w-3.5 h-3.5" />
            Bursa Perlengkapan Outdoor Forest Adventure
          </span>
          <h1 className="font-heading font-extrabold uppercase text-3xl sm:text-4xl tracking-wide leading-none">
            Jual Beli Perlengkapan Outdoor
          </h1>
          <p className="text-xs sm:text-sm text-offwhite/80 max-w-2xl">
            Pilih perlengkapan baru atau preloved pilihan kami, lalu klik tombol Beli via WhatsApp
            untuk transaksi cepat tanpa perlu login atau keranjang.
          </p>
        </section>

        {/* Bar Pencarian & Filter */}
        <section className="space-y-5">
          <div className="p-4 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <label htmlFor="mp-search" className="sr-only">
                  Cari barang
                </label>
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-pine/50 dark:text-offwhite/50" />
                <input
                  id="mp-search"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Cari nama barang, merek, atau deskripsi..."
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 dark:border-offwhite/20 text-sm"
                />
              </div>

              <div className="md:col-span-3">
                <label htmlFor="mp-filter-cat" className="sr-only">
                  Filter kategori
                </label>
                <select
                  id="mp-filter-cat"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full min-h-[42px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 dark:border-offwhite/20 text-xs sm:text-sm font-semibold"
                >
                  <option value="">Semua Kategori</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.nama} ({c._count?.products ?? 0})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="mp-filter-cond" className="sr-only">
                  Filter kondisi
                </label>
                <select
                  id="mp-filter-cond"
                  value={conditionFilter}
                  onChange={(e) => {
                    setConditionFilter(e.target.value as '' | 'BARU' | 'BEKAS');
                    setPage(1);
                  }}
                  className="w-full min-h-[42px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 dark:border-offwhite/20 text-xs sm:text-sm font-semibold"
                >
                  <option value="">Semua Kondisi</option>
                  <option value="BARU">Baru</option>
                  <option value="BEKAS">Bekas</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="mp-sort" className="sr-only">
                  Urutkan produk
                </label>
                <select
                  id="mp-sort"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as any);
                    setPage(1);
                  }}
                  className="w-full min-h-[42px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 dark:border-offwhite/20 text-xs sm:text-sm font-semibold"
                >
                  <option value="terbaru">Terbaru</option>
                  <option value="harga_terendah">Harga Terendah</option>
                  <option value="harga_tertinggi">Harga Tertinggi</option>
                  <option value="terpopuler">Terpopuler</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
              <input
                type="number"
                min={0}
                step={10000}
                aria-label="Harga minimum"
                placeholder="Harga Min (Rp)"
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value);
                  setPage(1);
                }}
                className="min-h-[38px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/20 text-xs tabular-nums"
              />
              <input
                type="number"
                min={0}
                step={10000}
                aria-label="Harga maksimum"
                placeholder="Harga Maks (Rp)"
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  setPage(1);
                }}
                className="min-h-[38px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/20 text-xs tabular-nums"
              />
              <button
                type="button"
                onClick={resetFilters}
                className="col-span-2 sm:col-span-1 min-h-[38px] px-3 rounded-lg border border-pine/25 dark:border-offwhite/25 text-xs font-bold hover:bg-pine/5"
              >
                Reset Filter
              </button>
            </div>
          </div>

          {/* State Loading (Skeleton), Error, Kosong, atau Grid Produk */}
          {loadingProducts ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 animate-pulse">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div
                  key={n}
                  className="rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/10 overflow-hidden"
                >
                  <div className="aspect-[4/3] bg-pine/10 dark:bg-white/10" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-4 w-3/4 rounded bg-pine/10 dark:bg-white/10" />
                    <div className="h-6 w-1/2 rounded bg-pine/10 dark:bg-white/10" />
                    <div className="h-9 w-full rounded bg-pine/10 dark:bg-white/10" />
                  </div>
                </div>
              ))}
            </div>
          ) : productsError ? (
            <div
              role="alert"
              className="p-8 rounded-xl bg-brandred/10 border border-brandred/40 text-center space-y-3"
            >
              <p className="text-sm font-bold text-brandred dark:text-amber">{productsError}</p>
              <button
                type="button"
                onClick={loadProducts}
                className="min-h-[40px] px-4 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold"
              >
                Coba Muat Ulang
              </button>
            </div>
          ) : products.length === 0 ? (
            <div className="p-10 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 text-center space-y-3">
              <Package className="w-10 h-10 mx-auto text-pine/40 dark:text-offwhite/40" />
              <h2 className="font-heading font-extrabold uppercase text-xl">
                Barang Tidak Ditemukan
              </h2>
              <p className="text-xs sm:text-sm text-pine/70 dark:text-offwhite/70">
                Coba ubah kata kunci pencarian atau longgarkan filter harga.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[40px] px-4 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold"
              >
                Tampilkan Semua Barang
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
                {products.map((product) => (
                  <article
                    key={product.id}
                    className="rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 overflow-hidden flex flex-col hover:border-amber transition-colors"
                  >
                    <div className="relative aspect-[4/3] bg-pine/10 dark:bg-pine-dark overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setDetailProductId(product.id)}
                        className="w-full h-full block text-left"
                        aria-label={`Lihat detail ${product.nama}`}
                      >
                        {product.images?.[0]?.url ? (
                          <img
                            src={product.images[0].url}
                            alt={product.nama}
                            loading="lazy"
                            className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-pine/40 dark:text-offwhite/40 gap-1">
                            <Package className="w-9 h-9" />
                            <span className="text-[11px] font-semibold">
                              {product.category?.nama}
                            </span>
                          </div>
                        )}
                      </button>
                      <span
                        className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          product.kondisi === 'BARU'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber text-pine'
                        }`}
                      >
                        {product.kondisi === 'BARU' ? 'Baru' : 'Bekas'}
                      </span>
                      {product.images.length > 1 && (
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold">
                          {product.images.length} foto
                        </span>
                      )}
                    </div>

                    <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-2 sm:gap-2.5">
                      <div className="space-y-1">
                        <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-pine/60 dark:text-offwhite/60 block truncate">
                          {product.category?.nama}
                        </span>
                        <h2 className="font-bold text-xs sm:text-sm leading-snug line-clamp-2">
                          <button
                            type="button"
                            onClick={() => setDetailProductId(product.id)}
                            className="text-left hover:underline"
                          >
                            {product.nama}
                          </button>
                        </h2>
                        <p className="font-heading font-extrabold text-base sm:text-xl text-pine dark:text-amber tabular-nums">
                          {formatRupiah(product.harga)}
                        </p>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-pine/10 dark:border-offwhite/10 text-[10px] sm:text-[11px] text-pine/75 dark:text-offwhite/75">
                        <div className="flex items-center justify-between gap-1.5 tabular-nums">
                          <span>
                            Stok<span className="hidden sm:inline"> tersedia</span>: {product.stok}
                          </span>
                          <span>Terjual: {product.terjual}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailProductId(product.id)}
                            className="min-h-[34px] sm:min-h-[36px] rounded-lg border border-pine/25 dark:border-offwhite/25 font-bold text-[11px] sm:text-xs hover:bg-pine/5 dark:hover:bg-white/5"
                          >
                            Detail
                          </button>
                          <a
                            href={buildWhatsappBuyUrl(whatsappNumber, product, 1)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[34px] sm:min-h-[36px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                            Beli WA
                          </a>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              {/* Pagination */}
              {pagination.total_pages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="min-h-[38px] px-4 rounded-lg border border-pine/25 dark:border-offwhite/25 text-xs font-bold disabled:opacity-40"
                  >
                    Sebelumnya
                  </button>
                  <span className="text-xs font-bold tabular-nums">
                    Halaman {pagination.page} dari {pagination.total_pages} ({pagination.total}{' '}
                    produk)
                  </span>
                  <button
                    type="button"
                    disabled={page >= pagination.total_pages}
                    onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))}
                    className="min-h-[38px] px-4 rounded-lg border border-pine/25 dark:border-offwhite/25 text-xs font-bold disabled:opacity-40"
                  >
                    Berikutnya
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      <ProductDetailModal
        productId={detailProductId}
        whatsappNumber={whatsappNumber}
        onClose={() => setDetailProductId(null)}
      />
    </CustomerShell>
  );
}
