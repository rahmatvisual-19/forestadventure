import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Compass, Sparkles, X } from 'lucide-react';

export interface TourStep {
  id: string;
  route: string;
  selector?: string;
  badge: string;
  title: string;
  description: string;
  tip?: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'nav-main',
    route: '/',
    selector: '[data-tour="nav-main"]',
    badge: 'Beranda & Navigasi',
    title: 'Selamat Datang! Kenali Menu Utama',
    description:
      'Dari bar navigasi atas ini Anda bisa berpindah cepat ke Beranda, Katalog Sewa, Bursa Jual Beli, Cara Sewa, Cek Pesanan, ganti Mode Tema (Gelap/Terang), hingga langsung Chat WhatsApp admin.',
    tip: 'Di HP, klik tombol "Menu" di kanan atas untuk membuka seluruh tautan navigasi.',
  },
  {
    id: 'catalog-filter',
    route: '/katalog',
    selector: '#katalog',
    badge: 'Katalog Sewa',
    title: 'Pilih Tanggal Sewa & Cari Alat',
    description:
      'Langkah pertama menyewa: tentukan Tanggal Ambil dan Tanggal Kembali agar sistem menghitung sisa stok unit secara real-time. Anda juga bisa mencari nama alat, memfilter kategori, atau mengurutkan harga.',
    tip: 'Di layar HP, klik tombol "Jadwal" di sebelah kolom pencarian untuk mengubah tanggal ambil & kembali.',
  },
  {
    id: 'catalog-card',
    route: '/katalog',
    selector: '[data-tour="catalog-card"]',
    badge: 'Kartu Produk',
    title: 'Cek Stok Live, Diskon Multi-Hari & Tambah',
    description:
      'Setiap kartu menampilkan status stok live sesuai tanggal pilihan Anda, tarif Hari ke-1, serta diskon otomatis untuk Hari ke-2 dan Hari ke-3 seterusnya. Klik tombol "Tambah" untuk memasukkan alat ke keranjang.',
    tip: 'Semakin lama durasi sewa, nominal hemat otomatis dihitung dan ditampilkan langsung di kartu.',
  },
  {
    id: 'nav-cart',
    route: '/katalog',
    selector: '[data-tour="nav-cart"]',
    badge: 'Keranjang Sewa',
    title: 'Atur Jumlah Unit & Durasi di Keranjang',
    description:
      'Klik tombol Keranjang di kanan atas kapan saja untuk meninjau daftar alat, menambah/mengurangi unit, mengubah Tanggal Ambil, atau memilih durasi cepat (1, 2, 3, 5, atau 7 hari).',
    tip: 'Jika semua item dan durasi sudah sesuai, klik "Lanjut ke Checkout" di bagian bawah keranjang.',
  },
  {
    id: 'checkout-flow',
    route: '/katalog',
    badge: 'Checkout & Pembayaran',
    title: 'Bayar Lunas 100% atau DP 50% Tanpa Deposit',
    description:
      'Saat Checkout, pilih Ambil di Toko (Gratis) atau Diantar ke Lokasi, lalu pilih Bayar Lunas (100%) atau Bayar DP (50%). Scan QRIS otomatis sesuai nominal atau Transfer Bank, unggah bukti bayar, lalu kirim pesanan.',
    tip: 'Tidak ada uang deposit! Cukup siapkan 1 identitas asli (KTP/SIM/Kartu Pelajar) saat pengambilan. Invoice resmi langsung terbit & WA konfirmasi terbuka otomatis.',
  },
  {
    id: 'marketplace',
    route: '/marketplace',
    selector: '[data-tour="marketplace-section"]',
    badge: 'Bursa Jual Beli',
    title: 'Belanja Perlengkapan Baru & Bekas',
    description:
      'Selain menyewa, Anda juga bisa membeli perlengkapan outdoor kondisi Baru maupun Bekas terawat. Gunakan filter kategori, kondisi, dan rentang harga, klik "Detail" untuk foto lengkap, lalu klik "Beli WA".',
    tip: 'Tombol "Beli WA" otomatis mengisi nama produk yang dipilih sehingga lebih cepat diproses admin.',
  },
  {
    id: 'order-check',
    route: '/cek-pesanan',
    selector: '[data-tour="order-check-form"]',
    badge: 'Lacak & Invoice',
    title: 'Cek Status Pesanan & Cetak Invoice PDF',
    description:
      'Masukkan Kode Pesanan (contoh: ATC-XXXXX) dan Nomor WhatsApp Anda untuk memantau status pesanan, melihat sisa pembayaran DP jika ada, serta membuka dan mencetak Invoice resmi dalam format PDF.',
    tip: 'Simpan Kode Pesanan Anda setelah checkout agar mudah dicek kapan saja.',
  },
  {
    id: 'assistant-finish',
    route: '/cek-pesanan',
    selector: '[data-tour="assistant-launcher"]',
    badge: 'Selesai!',
    title: 'Tutorial Selesai! Asisten Selalu Siap Membantu',
    description:
      'Anda sudah mengenal seluruh alur penggunaan website dari awal sampai akhir. Kapan saja ingin menanyakan harga alat spesifik, cek stok, atau mengulang tutorial ini, cukup klik ikon Asisten di kiri bawah.',
    tip: 'Selamat mempersiapkan petualangan Anda bersama kami!',
  },
];

interface GuidedTourContextValue {
  isActive: boolean;
  stepIndex: number;
  startTour: (fromIndex?: number) => void;
  stopTour: () => void;
}

const GuidedTourContext = createContext<GuidedTourContextValue>({
  isActive: false,
  stepIndex: 0,
  startTour: () => {},
  stopTour: () => {},
});

export function useGuidedTour() {
  return useContext(GuidedTourContext);
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function GuidedTourProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();

  const [isActive, setIsActive] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);

  const currentStep = TOUR_STEPS[stepIndex];

  const startTour = useCallback(
    (fromIndex = 0) => {
      const clamped = Math.min(Math.max(0, fromIndex), TOUR_STEPS.length - 1);
      setStepIndex(clamped);
      setIsActive(true);
      const targetRoute = TOUR_STEPS[clamped].route;
      if (location.pathname !== targetRoute) {
        navigate(targetRoute);
      }
    },
    [location.pathname, navigate]
  );

  const stopTour = useCallback(() => {
    setIsActive(false);
    setRect(null);
  }, []);

  const goToStep = useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0) return;
      if (nextIndex >= TOUR_STEPS.length) {
        stopTour();
        return;
      }
      setRect(null);
      setStepIndex(nextIndex);
      const targetRoute = TOUR_STEPS[nextIndex].route;
      if (location.pathname !== targetRoute) {
        navigate(targetRoute);
      }
    },
    [location.pathname, navigate, stopTour]
  );

  // Cari dan sorot elemen target setiap langkah/route berubah
  useLayoutEffect(() => {
    if (!isActive || !currentStep) {
      setRect(null);
      return;
    }

    if (!currentStep.selector) {
      setRect(null);
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let timerId: number | undefined;
    let scrolledOnce = false;

    const measure = () => {
      if (cancelled || !currentStep.selector) return;
      const el = document.querySelector<HTMLElement>(currentStep.selector);
      if (!el) {
        attempts += 1;
        if (attempts < 25) {
          timerId = window.setTimeout(measure, 120);
        } else {
          setRect(null);
        }
        return;
      }

      if (!scrolledOnce) {
        scrolledOnce = true;
        const r = el.getBoundingClientRect();
        const isInView = r.top >= 72 && r.bottom <= window.innerHeight - 160;
        if (!isInView) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          timerId = window.setTimeout(measure, 360);
          return;
        }
      }

      const box = el.getBoundingClientRect();
      const pad = 6;
      setRect({
        top: Math.max(4, box.top - pad),
        left: Math.max(4, box.left - pad),
        width: Math.min(window.innerWidth - 8, box.width + pad * 2),
        height: Math.min(window.innerHeight - 8, box.height + pad * 2),
      });
    };

    // Beri jeda singkat agar route/lazy page sempat render
    timerId = window.setTimeout(measure, 120);

    const handleReposition = () => {
      if (!currentStep.selector) return;
      const el = document.querySelector<HTMLElement>(currentStep.selector);
      if (!el) return;
      const box = el.getBoundingClientRect();
      const pad = 6;
      setRect({
        top: Math.max(4, box.top - pad),
        left: Math.max(4, box.left - pad),
        width: Math.min(window.innerWidth - 8, box.width + pad * 2),
        height: Math.min(window.innerHeight - 8, box.height + pad * 2),
      });
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      cancelled = true;
      if (timerId) window.clearTimeout(timerId);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isActive, stepIndex, location.pathname, currentStep]);

  // Navigasi keyboard (Panah Kanan/Kiri & Escape)
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopTour();
      } else if (e.key === 'ArrowRight') {
        goToStep(stepIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        goToStep(stepIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, stepIndex, goToStep, stopTour]);

  const progressPct = Math.round(((stepIndex + 1) / TOUR_STEPS.length) * 100);
  const isLastStep = stepIndex === TOUR_STEPS.length - 1;

  // Hitung posisi kartu panduan di desktop agar tidak menutupi elemen spotlight
  const desktopCardStyle = (): React.CSSProperties | undefined => {
    if (typeof window === 'undefined' || window.innerWidth < 640 || !rect) return undefined;
    const cardWidth = 390;
    const estimatedHeight = 270;
    const spaceBelow = window.innerHeight - (rect.top + rect.height);
    const spaceAbove = rect.top;

    let top: number;
    if (spaceBelow >= estimatedHeight + 16) {
      top = rect.top + rect.height + 14;
    } else if (spaceAbove >= estimatedHeight + 16) {
      top = rect.top - estimatedHeight - 14;
    } else {
      top = Math.max(20, (window.innerHeight - estimatedHeight) / 2);
    }

    const left = Math.min(
      Math.max(16, rect.left + rect.width / 2 - cardWidth / 2),
      window.innerWidth - cardWidth - 16
    );

    return { top, left, width: cardWidth };
  };

  const positionedStyle = desktopCardStyle();

  return (
    <GuidedTourContext.Provider value={{ isActive, stepIndex, startTour, stopTour }}>
      {children}

      {isActive && currentStep && (
        <div
          className="no-print fixed inset-0 z-[80]"
          role="dialog"
          aria-modal="true"
          aria-label={`Tutorial Interaktif: ${currentStep.title}`}
        >
          {/* Backdrop gelap (penuh jika tanpa spotlight, atau lubang spotlight di sekitar elemen target) */}
          {rect ? (
            <>
              <div className="fixed inset-0 bg-transparent" onClick={stopTour} />
              <div
                aria-hidden="true"
                className="fixed rounded-xl border-2 border-amber pointer-events-none transition-all duration-300 ease-out"
                style={{
                  top: rect.top,
                  left: rect.left,
                  width: rect.width,
                  height: rect.height,
                  boxShadow:
                    '0 0 0 9999px rgba(8, 22, 15, 0.76), 0 0 0 4px rgba(242, 169, 29, 0.35)',
                }}
              />
            </>
          ) : (
            <div
              className="fixed inset-0 bg-black/75 backdrop-blur-[1px]"
              onClick={stopTour}
            />
          )}

          {/* Kartu Panduan Langkah */}
          <div
            style={positionedStyle}
            className={
              positionedStyle
                ? 'fixed z-[85] rounded-2xl bg-offwhite dark:bg-pine-dark text-pine dark:text-offwhite border-2 border-amber shadow-2xl overflow-hidden transition-all duration-300'
                : 'fixed z-[85] inset-x-3 bottom-4 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-[420px] max-w-[95vw] rounded-2xl bg-offwhite dark:bg-pine-dark text-pine dark:text-offwhite border-2 border-amber shadow-2xl overflow-hidden'
            }
          >
            {/* Progress bar */}
            <div className="h-1.5 w-full bg-pine/15 dark:bg-offwhite/15">
              <div
                className="h-full bg-amber transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="p-4 sm:p-5 space-y-3">
              {/* Header Langkah */}
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-pine text-amber dark:bg-amber dark:text-pine text-[10px] font-extrabold uppercase tracking-wider">
                    <Compass className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>
                      Langkah {stepIndex + 1} / {TOUR_STEPS.length} · {currentStep.badge}
                    </span>
                  </div>
                  <h3 className="font-heading font-extrabold uppercase text-xl sm:text-2xl leading-tight">
                    {currentStep.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={stopTour}
                  aria-label="Tutup tutorial"
                  title="Tutup tutorial (Esc)"
                  className="w-8 h-8 rounded-lg hover:bg-pine/10 dark:hover:bg-offwhite/10 inline-flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Deskripsi */}
              <p className="text-xs sm:text-sm leading-relaxed text-pine/90 dark:text-offwhite/90">
                {currentStep.description}
              </p>

              {/* Tip Tambahan */}
              {currentStep.tip && (
                <div className="p-2.5 rounded-xl bg-amber/15 dark:bg-amber/10 border border-amber/40 text-[11px] sm:text-xs text-pine dark:text-amber flex items-start gap-2 leading-relaxed">
                  <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-pine dark:text-amber" />
                  <span>{currentStep.tip}</span>
                </div>
              )}

              {/* Kontrol Navigasi Klik-per-Klik */}
              <div className="pt-2 border-t border-pine/15 dark:border-offwhite/15 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={stopTour}
                  className="text-xs font-semibold text-pine/65 dark:text-offwhite/65 hover:underline px-1 py-1"
                >
                  Lewati
                </button>

                <div className="flex items-center gap-2">
                  {stepIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => goToStep(stepIndex - 1)}
                      className="min-h-[38px] px-3 rounded-lg border border-pine/25 dark:border-offwhite/25 text-xs font-bold inline-flex items-center gap-1 hover:bg-pine/5 dark:hover:bg-white/5 transition-colors"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Kembali</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => goToStep(stepIndex + 1)}
                    className="min-h-[38px] px-4 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-extrabold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
                  >
                    {isLastStep ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Selesai</span>
                      </>
                    ) : (
                      <>
                        <span>Lanjut</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </GuidedTourContext.Provider>
  );
}
