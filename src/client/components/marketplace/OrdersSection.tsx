import React, { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, Package, Star, Truck, XCircle } from 'lucide-react';
import { formatRupiah } from '../../lib/format';
import {
  getOrderStatusBadgeClass,
  getOrderStatusLabel,
  mpFetch,
  MpOrder,
  MpUser,
} from './marketplaceApi';

interface OrdersSectionProps {
  currentUser: MpUser | null;
  onRequireAuth: () => void;
  onOrderMutated: () => void;
  showToast: (type: 'success' | 'error', message: string) => void;
}

export function OrdersSection({
  currentUser,
  onRequireAuth,
  onOrderMutated,
  showToast,
}: OrdersSectionProps) {
  const [roleTab, setRoleTab] = useState<'buyer' | 'seller'>('buyer');
  const [orders, setOrders] = useState<MpOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [resiMap, setResiMap] = useState<Record<number, string>>({});
  const [reviewForm, setReviewForm] = useState<{
    orderId: number;
    productId: number;
    productName: string;
    rating: number;
    komentar: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadOrders = async (role: 'buyer' | 'seller' = roleTab) => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const data = await mpFetch<MpOrder[]>(`/api/orders?role=${role}`);
      setOrders(data);
    } catch (err: any) {
      showToast('error', err.message || 'Gagal memuat daftar pesanan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) loadOrders(roleTab);
  }, [currentUser?.id, roleTab]);

  if (!currentUser) {
    return (
      <div className="p-8 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 text-center space-y-3">
        <Package className="w-10 h-10 mx-auto text-amber" />
        <h2 className="font-heading font-extrabold uppercase text-2xl">Riwayat Pesanan</h2>
        <p className="text-sm text-pine/75 dark:text-offwhite/75">
          Masuk untuk memantau status pembelian, pembayaran, pengiriman resi, dan ulasan.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="min-h-[44px] px-6 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-sm"
        >
          Masuk / Daftar
        </button>
      </div>
    );
  }

  const handlePayNow = async (order: MpOrder) => {
    setBusyId(order.id);
    try {
      const pay = await mpFetch<{
        provider: string;
        payment_url: string;
        snap_token: string;
      }>('/api/payments/create', {
        method: 'POST',
        body: JSON.stringify({ order_id: order.id }),
      });

      if (pay.provider === 'midtrans' && pay.payment_url) {
        window.open(pay.payment_url, '_blank', 'noopener,noreferrer');
        showToast('success', 'Halaman pembayaran Midtrans dibuka di tab baru.');
      } else {
        // Mode Mock Sandbox: langsung simulasikan callback webhook settlement
        await mpFetch('/api/payments/mock-pay', {
          method: 'POST',
          body: JSON.stringify({ order_id: order.id }),
        });
        showToast('success', `Pembayaran ${order.kode_order} berhasil diverifikasi (Mode Sandbox).`);
      }
      await loadOrders();
      onOrderMutated();
    } catch (err: any) {
      showToast('error', err.message || 'Gagal memproses pembayaran.');
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (
    order: MpOrder,
    status: MpOrder['status'],
    noResi?: string
  ) => {
    setBusyId(order.id);
    try {
      await mpFetch(`/api/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, ...(noResi ? { no_resi: noResi } : {}) }),
      });
      showToast('success', `Status pesanan ${order.kode_order} diperbarui ke ${getOrderStatusLabel(status)}.`);
      await loadOrders();
      onOrderMutated();
    } catch (err: any) {
      showToast('error', err.message || 'Gagal memperbarui status pesanan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (order: MpOrder) => {
    setBusyId(order.id);
    try {
      await mpFetch(`/api/orders/${order.id}/cancel`, { method: 'POST' });
      showToast('success', `Pesanan ${order.kode_order} dibatalkan dan stok dikembalikan.`);
      await loadOrders();
      onOrderMutated();
    } catch (err: any) {
      showToast('error', err.message || 'Gagal membatalkan pesanan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewForm) return;
    setBusyId(reviewForm.orderId);
    try {
      await mpFetch(`/api/products/${reviewForm.productId}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          order_id: reviewForm.orderId,
          rating: reviewForm.rating,
          komentar: reviewForm.komentar,
        }),
      });
      showToast('success', 'Terima kasih! Ulasan Anda berhasil disimpan.');
      setReviewForm(null);
      await loadOrders();
      onOrderMutated();
    } catch (err: any) {
      showToast('error', err.message || 'Gagal mengirim ulasan.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setRoleTab('buyer')}
          className={`min-h-[40px] px-4 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors ${
            roleTab === 'buyer'
              ? 'bg-pine text-offwhite dark:bg-amber dark:text-pine'
              : 'bg-offwhite-card dark:bg-pine-surface border border-pine/20 dark:border-offwhite/20'
          }`}
        >
          Pembelian Saya
        </button>
        <button
          type="button"
          onClick={() => setRoleTab('seller')}
          className={`min-h-[40px] px-4 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors ${
            roleTab === 'seller'
              ? 'bg-pine text-offwhite dark:bg-amber dark:text-pine'
              : 'bg-offwhite-card dark:bg-pine-surface border border-pine/20 dark:border-offwhite/20'
          }`}
        >
          Penjualan Saya
        </button>
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 rounded-xl bg-pine/10 dark:bg-white/10" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="p-8 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 text-center text-sm text-pine/70 dark:text-offwhite/70">
          {roleTab === 'buyer'
            ? 'Belum ada pesanan pembelian.'
            : 'Belum ada pesanan masuk untuk produk Anda.'}
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const reviewedSet = new Set((order.reviews || []).map((r) => r.product_id));
            return (
              <div
                key={order.id}
                className="p-4 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-pine/10 dark:border-offwhite/10">
                  <div>
                    <span className="font-heading font-extrabold text-lg tabular-nums">
                      {order.kode_order}
                    </span>
                    <p className="text-xs text-pine/70 dark:text-offwhite/70">
                      {roleTab === 'buyer'
                        ? `Penjual: ${order.seller?.nama}`
                        : `Pembeli: ${order.buyer?.nama}`}{' '}
                      · {order.kurir}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase ${getOrderStatusBadgeClass(
                        order.status
                      )}`}
                    >
                      {getOrderStatusLabel(order.status)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  {order.items.map((oi) => (
                    <div key={oi.id} className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                      <div className="min-w-0">
                        <p className="font-bold truncate">{oi.nama_snapshot}</p>
                        <p className="text-xs text-pine/70 dark:text-offwhite/70 tabular-nums">
                          {oi.qty} x {formatRupiah(oi.harga_snapshot)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <strong className="tabular-nums">
                          {formatRupiah(oi.harga_snapshot * oi.qty)}
                        </strong>
                        {roleTab === 'buyer' &&
                          order.status === 'SELESAI' &&
                          !reviewedSet.has(oi.product_id) && (
                            <button
                              type="button"
                              onClick={() =>
                                setReviewForm({
                                  orderId: order.id,
                                  productId: oi.product_id,
                                  productName: oi.nama_snapshot,
                                  rating: 5,
                                  komentar: '',
                                })
                              }
                              className="px-2.5 py-1 rounded bg-amber text-pine text-[11px] font-bold flex items-center gap-1"
                            >
                              <Star className="w-3 h-3 fill-pine" /> Beri Ulasan
                            </button>
                          )}
                        {roleTab === 'buyer' &&
                          order.status === 'SELESAI' &&
                          reviewedSet.has(oi.product_id) && (
                            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                              Sudah diulas
                            </span>
                          )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-2.5 rounded-lg bg-pine/5 dark:bg-white/[0.04] text-xs space-y-1">
                  <p>
                    <strong>Alamat:</strong> {order.alamat.penerima} ({order.alamat.no_hp}),{' '}
                    {order.alamat.alamat}, {order.alamat.kota}, {order.alamat.provinsi}{' '}
                    {order.alamat.kode_pos}
                  </p>
                  {order.no_resi && (
                    <p className="font-bold text-teal-700 dark:text-teal-300">
                      Nomor Resi: {order.no_resi}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-pine/10 dark:border-offwhite/10">
                  <div className="text-xs tabular-nums">
                    <span className="text-pine/70 dark:text-offwhite/70">
                      Subtotal {formatRupiah(order.subtotal)} + Ongkir {formatRupiah(order.ongkir)}
                    </span>
                    <p className="font-heading font-extrabold text-xl text-pine dark:text-amber">
                      Total: {formatRupiah(order.total)}
                    </p>
                  </div>

                  {/* Aksi Pembeli */}
                  {roleTab === 'buyer' && (
                    <div className="flex flex-wrap items-center gap-2">
                      {order.status === 'MENUNGGU_PEMBAYARAN' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handlePayNow(order)}
                            className="min-h-[38px] px-4 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            Bayar Sekarang (Sandbox)
                          </button>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleCancel(order)}
                            className="min-h-[38px] px-3 rounded-lg border border-brandred/50 text-brandred dark:text-red-300 text-xs font-bold flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Batalkan
                          </button>
                        </>
                      )}
                      {order.status === 'DIKIRIM' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleStatusChange(order, 'SELESAI')}
                          className="min-h-[38px] px-4 rounded-lg bg-brandgreen text-offwhite text-xs font-bold flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Konfirmasi Barang Diterima
                        </button>
                      )}
                    </div>
                  )}

                  {/* Aksi Penjual */}
                  {roleTab === 'seller' && (
                    <div className="flex flex-wrap items-center gap-2">
                      {order.status === 'DIBAYAR' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleStatusChange(order, 'DIPROSES')}
                          className="min-h-[38px] px-4 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold"
                        >
                          Proses Pesanan
                        </button>
                      )}
                      {order.status === 'DIPROSES' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            placeholder="Input nomor resi..."
                            aria-label={`Nomor resi untuk ${order.kode_order}`}
                            value={resiMap[order.id] || ''}
                            onChange={(e) =>
                              setResiMap((prev) => ({ ...prev, [order.id]: e.target.value }))
                            }
                            className="min-h-[38px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 text-xs"
                          />
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() =>
                              handleStatusChange(order, 'DIKIRIM', resiMap[order.id] || '')
                            }
                            className="min-h-[38px] px-4 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold flex items-center gap-1.5"
                          >
                            <Truck className="w-3.5 h-3.5" /> Kirim Barang
                          </button>
                        </div>
                      )}
                      {(order.status === 'MENUNGGU_PEMBAYARAN' ||
                        order.status === 'DIBAYAR' ||
                        order.status === 'DIPROSES') && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleCancel(order)}
                          className="min-h-[38px] px-3 rounded-lg border border-brandred/50 text-brandred dark:text-red-300 text-xs font-bold"
                        >
                          Batalkan
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Ulasan Pembeli */}
      {reviewForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mp-review-title"
        >
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md rounded-xl bg-offwhite dark:bg-pine-dark text-pine dark:text-offwhite border border-pine/20 shadow-2xl p-5 space-y-4"
          >
            <h3 id="mp-review-title" className="font-heading font-extrabold uppercase text-xl">
              Beri Ulasan: {reviewForm.productName}
            </h3>
            <div>
              <span className="block text-xs font-bold uppercase mb-1.5">Rating (1-5)</span>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewForm((prev) => (prev ? { ...prev, rating: star } : null))}
                    className={`w-10 h-10 rounded-lg border font-bold text-sm flex items-center justify-center ${
                      reviewForm.rating >= star
                        ? 'bg-amber text-pine border-amber'
                        : 'border-pine/25 dark:border-offwhite/25'
                    }`}
                  >
                    {star}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="mp-rev-komentar" className="block text-xs font-bold uppercase mb-1">
                Komentar Anda *
              </label>
              <textarea
                id="mp-rev-komentar"
                required
                minLength={3}
                rows={3}
                value={reviewForm.komentar}
                onChange={(e) =>
                  setReviewForm((prev) => (prev ? { ...prev, komentar: e.target.value } : null))
                }
                placeholder="Bagaimana kualitas barang dan kecepatan pengiriman?"
                className="w-full p-3 rounded-lg bg-white dark:bg-pine-surface border border-pine/25 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewForm(null)}
                className="min-h-[40px] px-4 rounded-lg border border-pine/25 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyId === reviewForm.orderId}
                className="min-h-[40px] px-5 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold"
              >
                Kirim Ulasan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
