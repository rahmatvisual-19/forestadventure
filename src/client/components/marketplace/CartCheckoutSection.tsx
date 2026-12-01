import React, { useEffect, useState } from 'react';
import { CreditCard, MapPin, Package, ShoppingBag, Store, Trash2, Truck } from 'lucide-react';
import { formatRupiah } from '../../lib/format';
import {
  MpAddress,
  MpCartData,
  mpFetch,
  MpOrder,
  MpProduct,
  MpUser,
} from './marketplaceApi';

interface CartCheckoutSectionProps {
  currentUser: MpUser | null;
  cart: MpCartData | null;
  loading: boolean;
  directBuy: { product: MpProduct; qty: number } | null;
  onClearDirectBuy: () => void;
  onRequireAuth: () => void;
  onRefreshCart: () => Promise<void>;
  onCheckoutSuccess: (orders: MpOrder[]) => void;
  showToast: (type: 'success' | 'error', message: string) => void;
}

export function CartCheckoutSection({
  currentUser,
  cart,
  loading,
  directBuy,
  onClearDirectBuy,
  onRequireAuth,
  onRefreshCart,
  onCheckoutSuccess,
  showToast,
}: CartCheckoutSectionProps) {
  const [addresses, setAddresses] = useState<MpAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | 'new'>('new');
  const [penerima, setPenerima] = useState('');
  const [noHp, setNoHp] = useState('');
  const [alamat, setAlamat] = useState('');
  const [kota, setKota] = useState('');
  const [provinsi, setProvinsi] = useState('');
  const [kodePos, setKodePos] = useState('');

  const [kurir, setKurir] = useState('JNE_REG');
  const [metodePembayaran, setMetodePembayaran] = useState<
    'VIRTUAL_ACCOUNT' | 'QRIS' | 'EWALLET' | 'TRANSFER_BANK'
  >('VIRTUAL_ACCOUNT');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    mpFetch<MpAddress[]>('/api/marketplace/addresses')
      .then((list) => {
        setAddresses(list);
        if (list.length > 0) {
          setSelectedAddressId(list[0].id);
        } else {
          setSelectedAddressId('new');
          setPenerima(currentUser.nama || '');
          setNoHp(currentUser.no_hp || '');
        }
      })
      .catch(() => undefined);
  }, [currentUser?.id]);

  if (!currentUser) {
    return (
      <div className="p-8 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 text-center space-y-3">
        <ShoppingBag className="w-10 h-10 mx-auto text-amber" />
        <h2 className="font-heading font-extrabold uppercase text-2xl">Keranjang Belanja</h2>
        <p className="text-sm text-pine/75 dark:text-offwhite/75">
          Masuk terlebih dahulu untuk melihat keranjang dan melanjutkan checkout.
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

  const couriers = cart?.couriers || [
    { kode: 'JNE_REG', nama: 'JNE Reguler', estimasi: '2-3 hari', ongkir: 18000 },
    { kode: 'JNT_EXP', nama: 'J&T Express', estimasi: '2-3 hari', ongkir: 16000 },
    { kode: 'SICEPAT', nama: 'SiCepat Reguler', estimasi: '1-3 hari', ongkir: 15000 },
    { kode: 'INSTAN_LOKAL', nama: 'Kurir Instan Lokal', estimasi: 'Hari yang sama', ongkir: 25000 },
  ];

  const selectedCourier = couriers.find((c) => c.kode === kurir) || couriers[0];

  const groupsCount = directBuy ? 1 : cart?.groups.length || 0;
  const subtotalProduk = directBuy
    ? directBuy.product.harga * directBuy.qty
    : cart?.subtotal_all || 0;
  const totalOngkir = groupsCount * selectedCourier.ongkir;
  const grandTotal = subtotalProduk + totalOngkir;

  const handleUpdateQty = async (cartItemId: number, nextQty: number) => {
    if (nextQty < 1) return;
    try {
      await mpFetch(`/api/cart/items/${cartItemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ qty: nextQty }),
      });
      await onRefreshCart();
    } catch (err: any) {
      showToast('error', err.message || 'Gagal memperbarui jumlah.');
    }
  };

  const handleRemove = async (cartItemId: number) => {
    try {
      await mpFetch(`/api/cart/items/${cartItemId}`, { method: 'DELETE' });
      showToast('success', 'Item dihapus dari keranjang.');
      await onRefreshCart();
    } catch (err: any) {
      showToast('error', err.message || 'Gagal menghapus item.');
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (groupsCount === 0) {
      showToast('error', 'Keranjang belanja masih kosong.');
      return;
    }

    const body: any = {
      kurir,
      metode_pembayaran: metodePembayaran,
    };

    if (selectedAddressId !== 'new') {
      body.alamat_id = selectedAddressId;
    } else {
      if (alamat.trim().length < 8 || kota.trim().length < 2 || provinsi.trim().length < 2) {
        showToast('error', 'Lengkapi alamat pengiriman (alamat, kota, provinsi, kode pos).');
        return;
      }
      body.alamat = {
        penerima: penerima.trim(),
        no_hp: noHp.trim(),
        alamat: alamat.trim(),
        kota: kota.trim(),
        provinsi: provinsi.trim(),
        kode_pos: kodePos.trim(),
        is_default: addresses.length === 0,
      };
    }

    if (directBuy) {
      body.direct_item = {
        product_id: directBuy.product.id,
        qty: directBuy.qty,
      };
    }

    setSubmitting(true);
    try {
      const orders = await mpFetch<MpOrder[]>('/api/orders', {
        method: 'POST',
        headers: { 'X-Marketplace': '1' },
        body: JSON.stringify(body),
      });
      // Buat transaksi pembayaran otomatis untuk pesanan pertama
      for (const ord of orders) {
        await mpFetch('/api/payments/create', {
          method: 'POST',
          body: JSON.stringify({ order_id: ord.id, metode_pembayaran: metodePembayaran }),
        }).catch(() => undefined);
      }
      showToast(
        'success',
        `Checkout berhasil! ${orders.length} pesanan dibuat. Silakan selesaikan pembayaran.`
      );
      onClearDirectBuy();
      await onRefreshCart();
      onCheckoutSuccess(orders);
    } catch (err: any) {
      showToast('error', err.message || 'Checkout gagal diproses.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !directBuy) {
    return (
      <div className="space-y-3 animate-pulse">
        <div className="h-32 rounded-xl bg-pine/10 dark:bg-white/10" />
        <div className="h-48 rounded-xl bg-pine/10 dark:bg-white/10" />
      </div>
    );
  }

  if (!directBuy && (!cart || cart.groups.length === 0)) {
    return (
      <div className="p-8 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 text-center space-y-2">
        <ShoppingBag className="w-10 h-10 mx-auto text-pine/40 dark:text-offwhite/40" />
        <h2 className="font-heading font-extrabold uppercase text-xl">Keranjang Masih Kosong</h2>
        <p className="text-sm text-pine/70 dark:text-offwhite/70">
          Pilih barang dari tab Katalog lalu klik Tambah ke Keranjang atau Beli Sekarang.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleCheckout} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Daftar Item per Penjual */}
      <div className="lg:col-span-7 space-y-4">
        {directBuy ? (
          <div className="p-4 rounded-xl bg-amber/10 border-2 border-amber space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-pine dark:text-amber">
                Mode Beli Sekarang (Langsung Checkout)
              </span>
              <button
                type="button"
                onClick={onClearDirectBuy}
                className="text-xs font-bold underline"
              >
                Kembali ke Keranjang
              </button>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-16 h-16 rounded-lg overflow-hidden bg-pine/10 shrink-0 flex items-center justify-center">
                {directBuy.product.images?.[0]?.url ? (
                  <img
                    src={directBuy.product.images[0].url}
                    alt={directBuy.product.nama}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Package className="w-6 h-6 opacity-40" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm truncate">{directBuy.product.nama}</p>
                <p className="text-xs text-pine/70 dark:text-offwhite/70">
                  Penjual: {directBuy.product.seller?.nama} · {directBuy.qty} x{' '}
                  {formatRupiah(directBuy.product.harga)}
                </p>
              </div>
              <strong className="font-heading font-extrabold text-lg tabular-nums">
                {formatRupiah(directBuy.product.harga * directBuy.qty)}
              </strong>
            </div>
          </div>
        ) : (
          cart?.groups.map((group) => (
            <div
              key={group.seller.id}
              className="rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-pine/5 dark:bg-white/[0.04] border-b border-pine/10 dark:border-offwhite/10 flex items-center justify-between gap-2">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-amber" />
                  {group.seller.nama}
                </span>
                <span className="text-xs font-bold tabular-nums">
                  Subtotal Penjual: {formatRupiah(group.subtotal)}
                </span>
              </div>
              <div className="divide-y divide-pine/10 dark:divide-offwhite/10">
                {group.items.map((item) => (
                  <div key={item.id} className="p-3.5 flex items-center gap-3">
                    <div className="w-14 h-14 rounded-lg overflow-hidden bg-pine/10 dark:bg-pine-dark shrink-0 flex items-center justify-center">
                      {item.product.image_url ? (
                        <img
                          src={item.product.image_url}
                          alt={item.product.nama}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package className="w-5 h-5 opacity-40" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm truncate">{item.product.nama}</p>
                      <p className="text-xs text-pine/70 dark:text-offwhite/70 tabular-nums">
                        {formatRupiah(item.product.harga)} · Stok {item.product.stok}
                      </p>
                      <p className="text-xs font-bold text-pine dark:text-amber tabular-nums mt-0.5">
                        {formatRupiah(item.subtotal)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Kurangi ${item.product.nama}`}
                        onClick={() => handleUpdateQty(item.id, item.qty - 1)}
                        disabled={item.qty <= 1}
                        className="w-8 h-8 rounded border border-pine/25 dark:border-offwhite/25 font-bold disabled:opacity-40"
                      >
                        -
                      </button>
                      <span className="w-8 text-center text-xs font-bold tabular-nums">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        aria-label={`Tambah ${item.product.nama}`}
                        onClick={() => handleUpdateQty(item.id, item.qty + 1)}
                        disabled={item.qty >= item.product.stok}
                        className="w-8 h-8 rounded border border-pine/25 dark:border-offwhite/25 font-bold disabled:opacity-40"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus ${item.product.nama}`}
                        onClick={() => handleRemove(item.id)}
                        className="ml-1 p-2 rounded text-brandred dark:text-red-300 hover:bg-brandred/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}

        {/* Alamat Pengiriman */}
        <div className="p-4 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 space-y-3">
          <h3 className="font-heading font-bold uppercase text-lg flex items-center gap-2">
            <MapPin className="w-4 h-4 text-amber" />
            Alamat Pengiriman
          </h3>

          {addresses.length > 0 && (
            <div className="space-y-2">
              {addresses.map((addr) => (
                <label
                  key={addr.id}
                  className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer text-xs ${
                    selectedAddressId === addr.id
                      ? 'border-amber bg-amber/10'
                      : 'border-pine/20 dark:border-offwhite/20'
                  }`}
                >
                  <input
                    type="radio"
                    name="mp-addr"
                    checked={selectedAddressId === addr.id}
                    onChange={() => setSelectedAddressId(addr.id)}
                    className="mt-0.5 accent-amber"
                  />
                  <div>
                    <p className="font-bold">
                      {addr.penerima} ({addr.no_hp})
                    </p>
                    <p className="text-pine/80 dark:text-offwhite/80">
                      {addr.alamat}, {addr.kota}, {addr.provinsi} {addr.kode_pos}
                    </p>
                  </div>
                </label>
              ))}
              <label
                className={`flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer text-xs font-bold ${
                  selectedAddressId === 'new'
                    ? 'border-amber bg-amber/10'
                    : 'border-pine/20 dark:border-offwhite/20'
                }`}
              >
                <input
                  type="radio"
                  name="mp-addr"
                  checked={selectedAddressId === 'new'}
                  onChange={() => setSelectedAddressId('new')}
                  className="accent-amber"
                />
                <span>+ Gunakan alamat pengiriman baru</span>
              </label>
            </div>
          )}

          {selectedAddressId === 'new' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label htmlFor="addr-penerima" className="block text-[11px] font-bold uppercase mb-1">
                  Nama Penerima *
                </label>
                <input
                  id="addr-penerima"
                  type="text"
                  required
                  value={penerima}
                  onChange={(e) => setPenerima(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 text-xs"
                />
              </div>
              <div>
                <label htmlFor="addr-hp" className="block text-[11px] font-bold uppercase mb-1">
                  Nomor HP *
                </label>
                <input
                  id="addr-hp"
                  type="tel"
                  required
                  value={noHp}
                  onChange={(e) => setNoHp(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="addr-jalan" className="block text-[11px] font-bold uppercase mb-1">
                  Alamat Lengkap *
                </label>
                <textarea
                  id="addr-jalan"
                  rows={2}
                  required
                  value={alamat}
                  onChange={(e) => setAlamat(e.target.value)}
                  placeholder="Nama jalan, nomor rumah, RT/RW, patokan..."
                  className="w-full p-2.5 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 text-xs"
                />
              </div>
              <div>
                <label htmlFor="addr-kota" className="block text-[11px] font-bold uppercase mb-1">
                  Kota / Kabupaten *
                </label>
                <input
                  id="addr-kota"
                  type="text"
                  required
                  value={kota}
                  onChange={(e) => setKota(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="addr-prov" className="block text-[11px] font-bold uppercase mb-1">
                    Provinsi *
                  </label>
                  <input
                    id="addr-prov"
                    type="text"
                    required
                    value={provinsi}
                    onChange={(e) => setProvinsi(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="addr-pos" className="block text-[11px] font-bold uppercase mb-1">
                    Kode Pos *
                  </label>
                  <input
                    id="addr-pos"
                    type="text"
                    required
                    value={kodePos}
                    onChange={(e) => setKodePos(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 text-xs"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ringkasan Pengiriman, Pembayaran & Total */}
      <div className="lg:col-span-5 space-y-4">
        <div className="p-5 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 space-y-4 sticky top-20">
          <div className="space-y-2">
            <h3 className="font-heading font-bold uppercase text-lg flex items-center gap-2">
              <Truck className="w-4 h-4 text-amber" />
              Metode Pengiriman
            </h3>
            <div className="space-y-1.5">
              {couriers.map((c) => (
                <label
                  key={c.kode}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border cursor-pointer text-xs ${
                    kurir === c.kode
                      ? 'border-amber bg-amber/10 font-bold'
                      : 'border-pine/20 dark:border-offwhite/20'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="mp-kurir"
                      checked={kurir === c.kode}
                      onChange={() => setKurir(c.kode)}
                      className="accent-amber"
                    />
                    <span>
                      {c.nama}{' '}
                      <span className="text-[11px] font-normal opacity-75">({c.estimasi})</span>
                    </span>
                  </span>
                  <span className="tabular-nums">{formatRupiah(c.ongkir)}/penjual</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-pine/15 dark:border-offwhite/15">
            <h3 className="font-heading font-bold uppercase text-lg flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-amber" />
              Metode Pembayaran
            </h3>
            <select
              aria-label="Metode pembayaran"
              value={metodePembayaran}
              onChange={(e) => setMetodePembayaran(e.target.value as any)}
              className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 text-xs font-bold"
            >
              <option value="VIRTUAL_ACCOUNT">Virtual Account (BCA / BNI / BRI / Mandiri)</option>
              <option value="QRIS">QRIS Instan</option>
              <option value="EWALLET">E-Wallet (GoPay / OVO / Dana)</option>
              <option value="TRANSFER_BANK">Transfer Bank Manual</option>
            </select>
          </div>

          <div className="pt-3 border-t border-pine/15 dark:border-offwhite/15 space-y-1.5 text-sm tabular-nums">
            <div className="flex justify-between">
              <span className="text-pine/75 dark:text-offwhite/75">Subtotal Produk</span>
              <strong>{formatRupiah(subtotalProduk)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-pine/75 dark:text-offwhite/75">
                Ongkir ({groupsCount} penjual x {formatRupiah(selectedCourier.ongkir)})
              </span>
              <strong>{formatRupiah(totalOngkir)}</strong>
            </div>
            <div className="pt-2 border-t border-pine/15 dark:border-offwhite/15 flex justify-between items-baseline">
              <span className="font-heading font-bold uppercase text-lg">Total Pembayaran</span>
              <span className="font-heading font-extrabold text-2xl text-pine dark:text-amber">
                {formatRupiah(grandTotal)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-heading font-extrabold uppercase text-lg tracking-wide hover:opacity-95 disabled:opacity-50"
          >
            {submitting ? 'Memproses Pesanan...' : 'Buat Pesanan & Bayar'}
          </button>
          <p className="text-[11px] text-pine/65 dark:text-offwhite/65 leading-snug">
            Pesanan otomatis dipecah per penjual. Batas pembayaran adalah 24 jam sebelum stok
            dikembalikan otomatis.
          </p>
        </div>
      </div>
    </form>
  );
}
