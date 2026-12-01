import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CustomerShell } from '../components/CustomerShell';
import { EquipmentIllustration } from '../components/EquipmentIllustration';
import { SkeletonCard, useResponsivePageSize } from '../components/ui';
import { apiFetch } from '../lib/api';
import { readFastCache, writeFastCache } from '../lib/fastCache';
import { useCart } from '../lib/cart';
import { formatRupiah, formatTanggalIndo } from '../lib/format';
import {
  calculateTieredItemRentalCost,
  calculateTieredItemSavings,
} from '../../shared/businessRules';
import {
  DEFAULT_HOW_TO_RENT_TITLE,
  parseHowToRentSteps,
} from '../../shared/howToRent';
import { CatalogItemDTO } from '../../shared/types';

export function LandingPage() {
  const {
    tanggalAmbil,
    tanggalKembali,
    durasiHari,
    cart,
    addToCart,
    syncCartStock,
    setPersentaseDeposit,
  } = useCart();

  const catalogCacheKey = `catalog:${tanggalAmbil}:${tanggalKembali}`;
  const catalogQuery = useQuery({
    queryKey: ['catalog', tanggalAmbil, tanggalKembali],
    queryFn: async () => {
      const data = await apiFetch<{
        tanggal_ambil: string;
        tanggal_kembali: string;
        durasi_hari: number;
        persentase_deposit: number;
        items: CatalogItemDTO[];
      }>(`/api/catalog?tanggal_ambil=${tanggalAmbil}&tanggal_kembali=${tanggalKembali}`);
      writeFastCache(catalogCacheKey, data, 120_000);
      return data;
    },
    initialData: () => readFastCache(catalogCacheKey),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (catalogQuery.data?.items) {
      syncCartStock(catalogQuery.data.items);
      if (catalogQuery.data.persentase_deposit) {
        setPersentaseDeposit(catalogQuery.data.persentase_deposit);
      }
    }
  }, [catalogQuery.data]);

  const publicSettingsQuery = useQuery({
    queryKey: ['public-settings'],
    queryFn: () =>
      apiFetch<{
        nama_usaha?: string;
        cara_sewa_judul?: string;
        cara_sewa_steps?: string;
      }>('/api/public/settings'),
    staleTime: 60_000,
  });

  const howToRentTitle =
    (publicSettingsQuery.data?.cara_sewa_judul || '').trim() || DEFAULT_HOW_TO_RENT_TITLE;
  const howToRentSteps = parseHowToRentSteps(publicSettingsQuery.data?.cara_sewa_steps);

  const { pageSize: previewCount } = useResponsivePageSize({
    mobile: 4,
    tablet: 6,
    desktop: 4,
  });
  const allItems = catalogQuery.data?.items || [];
  // Jumlah preview menyesuaikan kolom grid agar baris selalu penuh (mobile 2x2, tablet 3x2, desktop 4x1)
  const previewItems = allItems.slice(0, previewCount);

  return (
    <CustomerShell>
      {/* Hero Section */}
      <section className="relative bg-pine text-offwhite overflow-hidden pt-8 pb-20 sm:pt-16 sm:pb-32">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
          <div className="max-w-3xl">
            <h1 className="font-heading font-extrabold uppercase text-4xl sm:text-6xl lg:text-8xl leading-[0.95] tracking-tight text-offwhite">
              Bawa pulang cerita, bukan beban
            </h1>
            <p className="mt-4 sm:mt-5 text-sm sm:text-lg text-offwhite/85 max-w-xl leading-relaxed">
              Sewa perlengkapan kemah terawat di Kota Batu dan Malang. Pilih tanggal keberangkatan
              Anda, pantau sisa stok langsung per tanggal, dan pesan tanpa antre.
            </p>
            <div className="mt-6 sm:mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/katalog"
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center px-6 sm:px-7 py-3 sm:py-3.5 rounded bg-amber text-pine font-heading font-extrabold uppercase text-lg sm:text-xl tracking-wide hover:bg-amber/90 transition-colors"
              >
                Pesan alat sekarang
              </Link>
            </div>
          </div>
        </div>

        {/* Siluet Pegunungan Berlapis (SVG) */}
        <svg
          className="absolute bottom-0 left-0 w-full h-14 sm:h-28 pointer-events-none"
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            fill="#1c3d2a"
            d="M0,128 L180,52 L340,110 L540,28 L760,115 L980,38 L1210,104 L1360,48 L1440,86 L1440,160 L0,160 Z"
          />
          <path
            fill="#153020"
            d="M0,142 L140,88 L310,132 L520,64 L730,134 L940,72 L1150,130 L1320,82 L1440,118 L1440,160 L0,160 Z"
          />
          <path
            className="fill-offwhite dark:fill-pine-dark"
            d="M0,152 L220,112 L430,148 L670,96 L890,148 L1120,104 L1310,144 L1440,124 L1440,160 L0,160 Z"
          />
        </svg>
      </section>

      {/* 3 Keunggulan Singkat di bawah Hero */}
      <section
        aria-label="Keunggulan Layanan"
        className="py-8 sm:py-10 border-b border-pine/10 dark:border-offwhite/10"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            <div className="p-4 sm:p-5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/10 dark:border-offwhite/10">
              <h2 className="font-heading font-bold uppercase text-xl sm:text-2xl tracking-wide">
                Stok jelas
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-pine/80 dark:text-offwhite/80 leading-relaxed">
                Jumlah unit tersedia dihitung langsung berdasarkan tanggal ambil dan tanggal kembali
                yang Anda pilih.
              </p>
            </div>
            <div className="p-4 sm:p-5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/10 dark:border-offwhite/10">
              <h2 className="font-heading font-bold uppercase text-xl sm:text-2xl tracking-wide">
                Jadwal tidak bentrok
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-pine/80 dark:text-offwhite/80 leading-relaxed">
                Unit yang sudah dikonfirmasi otomatis terkunci untuk rentang tanggal tersebut agar
                tidak terjadi pemesanan ganda.
              </p>
            </div>
            <div className="p-4 sm:p-5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/10 dark:border-offwhite/10">
              <h2 className="font-heading font-bold uppercase text-xl sm:text-2xl tracking-wide">
                Harga dihitung otomatis
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-pine/80 dark:text-offwhite/80 leading-relaxed">
                Biaya sewa harian dikalikan durasi hari terhitung otomatis dan transparan sejak di
                keranjang hingga invoice, tanpa biaya deposit tambahan.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Preview Beberapa Produk Pilihan */}
      <section className="py-8 sm:py-12 max-w-7xl w-full mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-5 sm:mb-6">
          <div>
            <h2 className="font-heading font-extrabold uppercase text-3xl sm:text-5xl tracking-tight">
              Perlengkapan populer
            </h2>
            <p className="text-xs sm:text-sm text-pine/75 dark:text-offwhite/75 mt-1 leading-relaxed">
              Ketersediaan untuk jadwal default{' '}
              <strong className="tabular-nums">{formatTanggalIndo(tanggalAmbil)}</strong> s/d{' '}
              <strong className="tabular-nums">{formatTanggalIndo(tanggalKembali)}</strong> (
              {durasiHari} hari). Ingin memilih tanggal atau kategori lain? Buka halaman katalog.
            </p>
          </div>

          <Link
            to="/katalog"
            className="hidden sm:inline-flex min-h-[44px] px-5 py-2.5 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-heading font-extrabold uppercase text-lg tracking-wide items-center shrink-0"
          >
            Lihat semua alat ({allItems.length})
          </Link>
        </div>

        {catalogQuery.isLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-6">
            {Array.from({ length: previewCount }).map((_, idx) => (
              <SkeletonCard key={idx} />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-6">
            {previewItems.map((item, idx) => {
              const inCartQty = cart.find((c) => c.item_id === item.id)?.qty || 0;
              const isOut = item.stok_tersedia <= 0;
              const isLowStock = item.stok_tersedia > 0 && item.stok_tersedia <= 3;
              const isMaxReached = inCartQty >= item.stok_tersedia;

              return (
                <article
                  key={item.id}
                  className="flex flex-col rounded-lg bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 overflow-hidden min-w-0"
                >
                  <div className="relative">
                    <EquipmentIllustration
                      fotoUrl={item.foto_url}
                      kategori={item.kategori}
                      nama={item.nama}
                      priority={idx < 4}
                      className="w-full h-32 sm:h-40 lg:h-44"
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
                        <p className="hidden sm:block text-[11px] text-pine/75 dark:text-offwhite/75 tabular-nums">
                          Diskon multi-hari: Hari ke-2 +{formatRupiah(item.harga_hari_2 ?? item.harga_per_hari)} | Hari ke-3+ +{formatRupiah(item.harga_hari_3_dst ?? item.harga_hari_2 ?? item.harga_per_hari)}/hr
                        </p>
                      )}
                      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                        <div className="min-w-0">
                          <span className="block font-heading font-extrabold text-lg sm:text-2xl tabular-nums leading-none">
                            {formatRupiah(item.harga_per_hari)}
                            <span className="font-sans text-[10px] sm:text-xs font-medium text-pine/70 dark:text-offwhite/70 ml-0.5 sm:ml-1">
                              /hr
                            </span>
                          </span>
                          {durasiHari >= 2 && calculateTieredItemSavings(item, durasiHari) > 0 && (
                            <span className="mt-1 inline-block text-[10px] sm:text-[11px] font-bold text-brandgreen dark:text-amber tabular-nums">
                              {durasiHari} hr: {formatRupiah(calculateTieredItemRentalCost(item, durasiHari))}
                            </span>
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
                            ? 'Stok habis'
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
        )}

        <div className="mt-6 text-center sm:hidden">
          <Link
            to="/katalog"
            className="w-full min-h-[48px] px-5 py-3 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-heading font-extrabold uppercase text-lg inline-flex items-center justify-center"
          >
            Buka katalog lengkap ({allItems.length} alat)
          </Link>
        </div>
      </section>

      {/* Bagian Cara Sewa (Dinamis dari Pengaturan Admin) */}
      <section
        id="cara-sewa"
        className="py-8 sm:py-12 bg-offwhite-muted dark:bg-pine-surface border-t border-pine/10 dark:border-offwhite/10"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <h2 className="font-heading font-extrabold uppercase text-3xl sm:text-4xl tracking-tight">
            {howToRentTitle}
          </h2>
          <div className="mt-5 sm:mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {howToRentSteps.map((step, idx) => (
              <div
                key={idx}
                className="p-4 rounded bg-offwhite-card dark:bg-pine-dark border border-pine/10 dark:border-offwhite/10"
              >
                <h3 className="font-heading font-bold uppercase text-lg sm:text-xl">
                  {step.judul}
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-pine/80 dark:text-offwhite/80 leading-relaxed whitespace-pre-line">
                  {step.deskripsi}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </CustomerShell>
  );
}
