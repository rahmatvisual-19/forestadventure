import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

export type ViewportTier = 'mobile' | 'tablet' | 'desktop';

export interface ResponsivePageSizeConfig {
  mobile: number;
  tablet: number;
  desktop: number;
}

function getViewportTier(): ViewportTier {
  if (typeof window === 'undefined') return 'desktop';
  if (window.matchMedia('(min-width: 1024px)').matches) return 'desktop';
  if (window.matchMedia('(min-width: 768px)').matches) return 'tablet';
  return 'mobile';
}

/**
 * Mengembalikan tier viewport aktif (mobile < 768px, tablet 768-1023px, desktop >= 1024px)
 * menggunakan matchMedia agar tidak memicu reflow/resize berlebihan.
 */
export function useViewportTier(): ViewportTier {
  const [tier, setTier] = useState<ViewportTier>(() => getViewportTier());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mqDesktop = window.matchMedia('(min-width: 1024px)');
    const mqTablet = window.matchMedia('(min-width: 768px)');

    const update = () => {
      setTier(mqDesktop.matches ? 'desktop' : mqTablet.matches ? 'tablet' : 'mobile');
    };

    update();
    mqDesktop.addEventListener('change', update);
    mqTablet.addEventListener('change', update);
    return () => {
      mqDesktop.removeEventListener('change', update);
      mqTablet.removeEventListener('change', update);
    };
  }, []);

  return tier;
}

/**
 * Mengembalikan jumlah item per halaman yang berbeda sesuai ukuran layar
 * agar baris grid (2 kolom mobile, 3 kolom tablet, 4 kolom desktop) selalu penuh.
 */
export function useResponsivePageSize(
  config: ResponsivePageSizeConfig = { mobile: 6, tablet: 9, desktop: 12 }
): { pageSize: number; tier: ViewportTier } {
  const tier = useViewportTier();
  const pageSize =
    tier === 'desktop' ? config.desktop : tier === 'tablet' ? config.tablet : config.mobile;
  return { pageSize, tier };
}

function buildPageRange(current: number, total: number, maxButtons: number): Array<number | 'dots'> {
  if (total <= maxButtons) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const pages: Array<number | 'dots'> = [1];
  const siblingCount = maxButtons >= 7 ? 1 : 0;
  const left = Math.max(2, current - siblingCount);
  const right = Math.min(total - 1, current + siblingCount);

  if (left > 2) pages.push('dots');
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < total - 1) pages.push('dots');
  pages.push(total);

  return pages;
}

export interface ResponsivePaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  itemLabel?: string;
  onPageChange: (nextPage: number) => void;
}

export function ResponsivePagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  itemLabel = 'item',
  onPageChange,
}: ResponsivePaginationProps) {
  if (totalItems === 0 || totalPages <= 1) return null;

  const safePage = Math.min(Math.max(1, page), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalItems);

  const tabletPages = buildPageRange(safePage, totalPages, 5);
  const desktopPages = buildPageRange(safePage, totalPages, 7);

  const goTo = (target: number) => {
    const clamped = Math.min(Math.max(1, target), totalPages);
    if (clamped !== safePage) {
      onPageChange(clamped);
    }
  };

  return (
    <nav
      aria-label="Navigasi halaman"
      className="mt-6 sm:mt-8 pt-4 border-t border-pine/15 dark:border-offwhite/15"
    >
      {/* Tampilan Mobile (< md): Kompak 1 baris dengan tombol Sebelumnya/Berikutnya + indikator Hal X / Y */}
      <div className="flex md:hidden flex-col items-center gap-2">
        <div className="w-full flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => goTo(safePage - 1)}
            aria-label="Halaman sebelumnya"
            className="min-h-[40px] px-3 rounded-lg border border-pine/25 dark:border-offwhite/25 bg-offwhite-card dark:bg-pine-surface text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-pine/5 dark:hover:bg-white/5 transition-colors"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span>Prev</span>
          </button>

          <span className="px-3 py-1.5 rounded-full bg-pine/10 dark:bg-offwhite/10 text-xs font-extrabold text-pine dark:text-amber tabular-nums">
            Hal {safePage} / {totalPages}
          </span>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => goTo(safePage + 1)}
            aria-label="Halaman berikutnya"
            className="min-h-[40px] px-3 rounded-lg border border-pine/25 dark:border-offwhite/25 bg-offwhite-card dark:bg-pine-surface text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-pine/5 dark:hover:bg-white/5 transition-colors"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
        <p className="text-[11px] text-pine/70 dark:text-offwhite/70 tabular-nums">
          Menampilkan {startItem}-{endItem} dari {totalItems} {itemLabel}
        </p>
      </div>

      {/* Tampilan Tablet (md sampai lg): Nomor halaman ringkas terpusat + ringkasan di bawah */}
      <div className="hidden md:flex lg:hidden flex-col items-center gap-2.5">
        <div className="flex items-center justify-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => goTo(safePage - 1)}
            aria-label="Halaman sebelumnya"
            className="min-h-[40px] px-3 rounded-lg border border-pine/25 dark:border-offwhite/25 bg-offwhite-card dark:bg-pine-surface text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-pine/5 dark:hover:bg-white/5 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Sebelumnya</span>
          </button>

          {tabletPages.map((entry, idx) =>
            entry === 'dots' ? (
              <span
                key={`t-dots-${idx}`}
                className="w-8 text-center text-xs font-bold text-pine/50 dark:text-offwhite/50 select-none"
              >
                ...
              </span>
            ) : (
              <button
                key={`t-page-${entry}`}
                type="button"
                onClick={() => goTo(entry)}
                aria-current={entry === safePage ? 'page' : undefined}
                className={`min-w-[40px] min-h-[40px] px-2.5 rounded-lg text-xs font-extrabold tabular-nums transition-colors ${
                  entry === safePage
                    ? 'bg-pine text-offwhite dark:bg-amber dark:text-pine'
                    : 'border border-pine/20 dark:border-offwhite/20 bg-offwhite-card dark:bg-pine-surface hover:bg-pine/5 dark:hover:bg-white/5'
                }`}
              >
                {entry}
              </button>
            )
          )}

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => goTo(safePage + 1)}
            aria-label="Halaman berikutnya"
            className="min-h-[40px] px-3 rounded-lg border border-pine/25 dark:border-offwhite/25 bg-offwhite-card dark:bg-pine-surface text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-pine/5 dark:hover:bg-white/5 transition-colors"
          >
            <span>Berikutnya</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-pine/75 dark:text-offwhite/75 tabular-nums">
          Menampilkan {startItem}-{endItem} dari {totalItems} {itemLabel} ({pageSize} per halaman)
        </p>
      </div>

      {/* Tampilan Desktop (>= lg): Info kiri + kontrol lengkap kanan (First, Prev, Nomor, Next, Last) */}
      <div className="hidden lg:flex items-center justify-between gap-4">
        <p className="text-sm text-pine/75 dark:text-offwhite/75 tabular-nums">
          Menampilkan <strong className="text-pine dark:text-offwhite">{startItem}-{endItem}</strong>{' '}
          dari <strong className="text-pine dark:text-offwhite">{totalItems}</strong> {itemLabel}{' '}
          <span className="text-xs text-pine/60 dark:text-offwhite/60">
            ({pageSize} per halaman)
          </span>
        </p>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => goTo(1)}
            aria-label="Halaman pertama"
            title="Halaman pertama"
            className="min-w-[38px] min-h-[38px] rounded-lg border border-pine/20 dark:border-offwhite/20 bg-offwhite-card dark:bg-pine-surface inline-flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed hover:bg-pine/5 dark:hover:bg-white/5 transition-colors"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => goTo(safePage - 1)}
            className="min-h-[38px] px-3 rounded-lg border border-pine/20 dark:border-offwhite/20 bg-offwhite-card dark:bg-pine-surface text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-pine/5 dark:hover:bg-white/5 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Sebelumnya</span>
          </button>

          {desktopPages.map((entry, idx) =>
            entry === 'dots' ? (
              <span
                key={`d-dots-${idx}`}
                className="w-8 text-center text-xs font-bold text-pine/50 dark:text-offwhite/50 select-none"
              >
                ...
              </span>
            ) : (
              <button
                key={`d-page-${entry}`}
                type="button"
                onClick={() => goTo(entry)}
                aria-current={entry === safePage ? 'page' : undefined}
                className={`min-w-[38px] min-h-[38px] px-2.5 rounded-lg text-xs font-extrabold tabular-nums transition-colors ${
                  entry === safePage
                    ? 'bg-pine text-offwhite dark:bg-amber dark:text-pine'
                    : 'border border-pine/20 dark:border-offwhite/20 bg-offwhite-card dark:bg-pine-surface hover:bg-pine/5 dark:hover:bg-white/5'
                }`}
              >
                {entry}
              </button>
            )
          )}

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => goTo(safePage + 1)}
            className="min-h-[38px] px-3 rounded-lg border border-pine/20 dark:border-offwhite/20 bg-offwhite-card dark:bg-pine-surface text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-pine/5 dark:hover:bg-white/5 transition-colors"
          >
            <span>Berikutnya</span>
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => goTo(totalPages)}
            aria-label="Halaman terakhir"
            title="Halaman terakhir"
            className="min-w-[38px] min-h-[38px] rounded-lg border border-pine/20 dark:border-offwhite/20 bg-offwhite-card dark:bg-pine-surface inline-flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed hover:bg-pine/5 dark:hover:bg-white/5 transition-colors"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </nav>
  );
}
