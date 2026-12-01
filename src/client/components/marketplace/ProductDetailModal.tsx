import React, { useEffect, useState } from 'react';
import { MessageCircle, Package, Star, X } from 'lucide-react';
import { formatRupiah, normalizeWhatsAppNumber } from '../../lib/format';
import { mpFetch, MpProduct } from './marketplaceApi';

interface ProductDetailModalProps {
  productId: number | null;
  whatsappNumber: string;
  onClose: () => void;
}

export function buildWhatsappBuyUrl(
  whatsappNumber: string,
  product: Pick<MpProduct, 'nama' | 'harga' | 'kondisi'>,
  qty: number
): string {
  const phone = normalizeWhatsAppNumber(whatsappNumber || '');
  const total = product.harga * qty;
  const message = [
    'Halo Forest Adventure, saya ingin membeli barang berikut:',
    `- Barang: ${product.nama}`,
    `- Kondisi: ${product.kondisi === 'BARU' ? 'Baru' : 'Bekas'}`,
    `- Jumlah: ${qty} unit`,
    `- Harga: ${formatRupiah(product.harga)} / unit`,
    `- Estimasi Total: ${formatRupiah(total)}`,
    '',
    'Apakah stoknya masih tersedia?',
  ].join('\n');
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function ProductDetailModal({
  productId,
  whatsappNumber,
  onClose,
}: ProductDetailModalProps) {
  const [product, setProduct] = useState<MpProduct | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (!productId) {
      setProduct(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setActiveImageIdx(0);
    setQty(1);

    mpFetch<MpProduct>(`/api/products/${productId}`)
      .then((data) => {
        if (!cancelled) setProduct(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Gagal memuat detail produk.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [productId]);

  if (!productId) return null;

  const isOut = !product || product.stok <= 0 || product.status !== 'AKTIF';
  const activeImg = product?.images?.[activeImageIdx]?.url || null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mp-detail-title"
    >
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-xl bg-offwhite dark:bg-pine-dark text-pine dark:text-offwhite border border-pine/20 dark:border-offwhite/15 shadow-2xl overflow-hidden">
        <div className="shrink-0 px-5 py-3.5 bg-pine text-offwhite flex items-center justify-between gap-2">
          <h2 id="mp-detail-title" className="font-heading font-extrabold uppercase text-xl truncate">
            {product?.nama || 'Detail Produk'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail produk"
            className="p-1.5 rounded hover:bg-white/10 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-pulse">
              <div className="aspect-square rounded-xl bg-pine/10 dark:bg-white/10" />
              <div className="space-y-3">
                <div className="h-7 w-3/4 rounded bg-pine/10 dark:bg-white/10" />
                <div className="h-9 w-1/2 rounded bg-pine/10 dark:bg-white/10" />
                <div className="h-24 w-full rounded bg-pine/10 dark:bg-white/10" />
              </div>
            </div>
          ) : error || !product ? (
            <div role="alert" className="p-6 text-center text-sm text-brandred dark:text-amber">
              {error || 'Produk tidak ditemukan.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Galeri Foto (maks 5) */}
              <div className="space-y-3">
                <div className="aspect-square rounded-xl overflow-hidden bg-pine/10 dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 flex items-center justify-center">
                  {activeImg ? (
                    <img
                      src={activeImg}
                      alt={product.nama}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-pine/50 dark:text-offwhite/50">
                      <Package className="w-14 h-14" />
                      <span className="text-xs font-semibold">Belum ada foto produk</span>
                    </div>
                  )}
                </div>
                {product.images.length > 1 && (
                  <div className="grid grid-cols-5 gap-2">
                    {product.images.slice(0, 5).map((img, idx) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setActiveImageIdx(idx)}
                        aria-label={`Lihat foto ${idx + 1}`}
                        className={`aspect-square rounded-lg overflow-hidden border-2 transition-all ${
                          idx === activeImageIdx
                            ? 'border-amber ring-2 ring-amber/40'
                            : 'border-pine/15 dark:border-offwhite/15 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={img.url}
                          alt={`${product.nama} ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Info Produk & Beli via WhatsApp */}
              <div className="flex flex-col justify-between gap-4">
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-pine/10 dark:bg-white/10 text-[11px] font-bold uppercase">
                      {product.category?.nama}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                        product.kondisi === 'BARU'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber/20 text-pine dark:text-amber'
                      }`}
                    >
                      {product.kondisi === 'BARU' ? 'Baru' : 'Bekas'}
                    </span>
                    {product.rating_avg > 0 && (
                      <span className="flex items-center gap-1 text-xs font-bold text-amber">
                        <Star className="w-3.5 h-3.5 fill-amber" />
                        {product.rating_avg.toFixed(1)}
                      </span>
                    )}
                  </div>

                  <p className="font-heading font-extrabold text-3xl text-pine dark:text-amber tabular-nums">
                    {formatRupiah(product.harga)}
                  </p>

                  <div className="grid grid-cols-2 gap-2 text-xs p-3 rounded-lg bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
                    <div>
                      <span className="text-pine/65 dark:text-offwhite/65 block">Stok tersedia</span>
                      <strong className="text-sm tabular-nums">
                        {isOut ? 'Habis / Terjual' : `${product.stok} unit`}
                      </strong>
                    </div>
                    <div>
                      <span className="text-pine/65 dark:text-offwhite/65 block">Terjual</span>
                      <strong className="text-sm tabular-nums">{product.terjual} unit</strong>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-pine/70 dark:text-offwhite/70 mb-1">
                      Deskripsi Barang
                    </h3>
                    <p className="text-sm leading-relaxed whitespace-pre-line text-pine/90 dark:text-offwhite/90">
                      {product.deskripsi}
                    </p>
                  </div>
                </div>

                {/* Jumlah & Tombol Beli via WhatsApp */}
                <div className="pt-3 pb-16 sm:pb-0 border-t border-pine/15 dark:border-offwhite/15 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="mp-detail-qty" className="text-xs font-bold uppercase">
                      Jumlah Beli
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isOut || qty <= 1}
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        className="w-9 h-9 rounded-lg border border-pine/25 dark:border-offwhite/25 font-bold disabled:opacity-40"
                      >
                        -
                      </button>
                      <input
                        id="mp-detail-qty"
                        type="number"
                        min={1}
                        max={Math.max(1, product.stok)}
                        disabled={isOut}
                        value={qty}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (!Number.isNaN(v)) {
                            setQty(Math.min(Math.max(1, v), Math.max(1, product.stok)));
                          }
                        }}
                        className="w-16 h-9 text-center rounded-lg border border-pine/25 dark:border-offwhite/25 bg-white dark:bg-pine-surface font-bold text-sm tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={isOut || qty >= product.stok}
                        onClick={() => setQty((q) => Math.min(product.stok, q + 1))}
                        className="w-9 h-9 rounded-lg border border-pine/25 dark:border-offwhite/25 font-bold disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-pine/75 dark:text-offwhite/75">Estimasi total</span>
                    <strong className="font-heading text-xl text-pine dark:text-amber">
                      {formatRupiah(product.harga * qty)}
                    </strong>
                  </div>

                  {isOut ? (
                    <button
                      type="button"
                      disabled
                      className="w-full min-h-[46px] px-4 rounded-lg bg-pine/15 dark:bg-white/10 text-pine/50 dark:text-offwhite/40 font-bold text-sm cursor-not-allowed"
                    >
                      Barang Sudah Terjual / Habis
                    </button>
                  ) : (
                    <a
                      href={buildWhatsappBuyUrl(whatsappNumber, product, qty)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[46px] px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-heading font-extrabold uppercase text-lg tracking-wide flex items-center justify-center gap-2 transition-colors shadow-sm"
                    >
                      <MessageCircle className="w-5 h-5" />
                      Beli via WhatsApp
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
