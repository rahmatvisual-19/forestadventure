import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Edit2,
  ImagePlus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { getStoredToken, getStoredUser } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { compressImageToFile, formatFileSize } from '../../lib/image';
import { hasPagePermission } from '../../../shared/permissions';
import {
  getOrderStatusBadgeClass,
  getOrderStatusLabel,
  MpCategory,
  MpOrder,
  MpProduct,
} from '../../components/marketplace/marketplaceApi';

async function adminMpFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(path, { ...options, headers });
  const json = await res.json().catch(() => ({ success: false, message: 'Respons tidak valid.' }));
  if (!res.ok || json.success === false) {
    throw new Error(json.message || json.error || `Permintaan gagal (${res.status}).`);
  }
  return json.data as T;
}

export function AdminMarketplacePage() {
  const user = getStoredUser();
  const canCreate = hasPagePermission(user?.akses_crud, user?.role, 'jual_beli', 'create');
  const canUpdate = hasPagePermission(user?.akses_crud, user?.role, 'jual_beli', 'update');
  const canDelete = hasPagePermission(user?.akses_crud, user?.role, 'jual_beli', 'delete');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<'produk' | 'pesanan'>('produk');
  const [categories, setCategories] = useState<MpCategory[]>([]);
  const [products, setProducts] = useState<MpProduct[]>([]);
  const [orders, setOrders] = useState<MpOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filter produk
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Semua');

  // Modal Tambah / Ubah Barang Dijual
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProd, setEditingProd] = useState<MpProduct | null>(null);
  const [nama, setNama] = useState('');
  const [categoryId, setCategoryId] = useState<number>(1);
  const [harga, setHarga] = useState<number>(150000);
  const [stok, setStok] = useState<number>(5);
  const [kondisi, setKondisi] = useState<'BARU' | 'BEKAS'>('BARU');
  const [deskripsi, setDeskripsi] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [compressionNote, setCompressionNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Input nomor resi untuk pesanan penjualan
  const [resiMap, setResiMap] = useState<Record<number, string>>({});

  const loadData = async () => {
    setLoading(true);
    try {
      const [cats, allProds, sellerOrders] = await Promise.all([
        adminMpFetch<MpCategory[]>('/api/marketplace/categories'),
        adminMpFetch<{ items: MpProduct[] }>('/api/products?includeInactive=true&limit=48'),
        adminMpFetch<MpOrder[]>('/api/orders?role=seller').catch(() => []),
      ]);
      setCategories(cats);
      if (cats.length > 0 && !cats.some((c) => c.id === categoryId)) {
        setCategoryId(cats[0].id);
      }
      setProducts(allProds.items);
      setOrders(sellerOrders);
    } catch (err: any) {
      setBannerMsg({ type: 'error', text: err.message || 'Gagal memuat data marketplace.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    return () => {
      previewUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [previewUrls]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (catFilter !== 'Semua' && p.category?.nama !== catFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          p.nama.toLowerCase().includes(q) ||
          p.lokasi.toLowerCase().includes(q) ||
          p.seller?.nama.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, catFilter, search]);

  const openAddModal = () => {
    setEditingProd(null);
    setNama('');
    setCategoryId(categories[0]?.id || 1);
    setHarga(150000);
    setStok(5);
    setKondisi('BARU');
    setDeskripsi('');
    previewUrls.forEach((u) => URL.revokeObjectURL(u));
    setSelectedFiles([]);
    setPreviewUrls([]);
    setCompressionNote(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsModalOpen(true);
  };

  const openEditModal = (p: MpProduct) => {
    setEditingProd(p);
    setNama(p.nama);
    setCategoryId(p.category_id);
    setHarga(p.harga);
    setStok(p.stok);
    setKondisi(p.kondisi);
    setDeskripsi(p.deskripsi);
    previewUrls.forEach((u) => URL.revokeObjectURL(u));
    setSelectedFiles([]);
    setPreviewUrls([]);
    setCompressionNote(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsModalOpen(true);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const existingCount = editingProd?.images?.length || 0;
    const maxAllowed = Math.max(0, 5 - existingCount);
    if (maxAllowed === 0) {
      setBannerMsg({ type: 'error', text: 'Produk ini sudah memiliki 5 foto (maksimal).' });
      return;
    }

    const picked = files.slice(0, maxAllowed);
    const compressed: File[] = [];
    let totalOrig = 0;
    let totalComp = 0;

    try {
      for (const f of picked) {
        const res = await compressImageToFile(f, 640, 0.68);
        compressed.push(res.file);
        totalOrig += res.originalBytes;
        totalComp += res.compressedBytes;
      }
      previewUrls.forEach((u) => URL.revokeObjectURL(u));
      setSelectedFiles(compressed);
      setPreviewUrls(compressed.map((f) => URL.createObjectURL(f)));
      setCompressionNote(
        `${compressed.length} foto dikompresi WebP: ${formatFileSize(totalOrig)} -> ${formatFileSize(totalComp)}`
      );
    } catch (err: any) {
      setBannerMsg({ type: 'error', text: err.message || 'Gagal mengompresi gambar.' });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setBannerMsg(null);
    try {
      const payload = {
        nama: nama.trim(),
        category_id: categoryId,
        harga: Math.max(1000, Math.round(harga)),
        stok: Math.max(0, Math.round(stok)),
        kondisi,
        lokasi: 'Forest Adventure',
        deskripsi: deskripsi.trim(),
      };

      let saved: MpProduct;
      if (editingProd) {
        saved = await adminMpFetch<MpProduct>(`/api/products/${editingProd.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        saved = await adminMpFetch<MpProduct>('/api/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      if (selectedFiles.length > 0) {
        const fd = new FormData();
        selectedFiles.forEach((f) => fd.append('images', f));
        await adminMpFetch(`/api/products/${saved.id}/images`, {
          method: 'POST',
          body: fd,
        });
      }

      setBannerMsg({
        type: 'success',
        text: editingProd
          ? `Barang "${saved.nama}" berhasil diperbarui.`
          : `Barang "${saved.nama}" berhasil ditambahkan ke Marketplace.`,
      });
      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      setBannerMsg({ type: 'error', text: err.message || 'Gagal menyimpan barang.' });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (p: MpProduct, nextStatus: 'AKTIF' | 'NONAKTIF' | 'HABIS') => {
    try {
      const body: any = { status: nextStatus };
      if (nextStatus === 'HABIS') body.stok = 0;
      else if (nextStatus === 'AKTIF' && p.stok === 0) body.stok = 1;
      await adminMpFetch(`/api/products/${p.id}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      setBannerMsg({ type: 'success', text: `Status "${p.nama}" diubah ke ${nextStatus}.` });
      await loadData();
    } catch (err: any) {
      setBannerMsg({ type: 'error', text: err.message || 'Gagal mengubah status.' });
    }
  };

  const handleDelete = async (p: MpProduct) => {
    try {
      await adminMpFetch(`/api/products/${p.id}`, { method: 'DELETE' });
      setBannerMsg({ type: 'success', text: `Barang "${p.nama}" dihapus.` });
      await loadData();
    } catch (err: any) {
      setBannerMsg({ type: 'error', text: err.message || 'Gagal menghapus barang.' });
    }
  };

  const handleOrderStatus = async (order: MpOrder, status: MpOrder['status'], noResi?: string) => {
    try {
      await adminMpFetch(`/api/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, ...(noResi ? { no_resi: noResi } : {}) }),
      });
      setBannerMsg({
        type: 'success',
        text: `Pesanan ${order.kode_order} diperbarui ke ${getOrderStatusLabel(status)}.`,
      });
      await loadData();
    } catch (err: any) {
      setBannerMsg({ type: 'error', text: err.message || 'Gagal mengubah status pesanan.' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-heading font-extrabold uppercase text-3xl sm:text-4xl tracking-tight leading-none">
            Barang Dijual (Marketplace)
          </h1>
          <p className="text-xs sm:text-sm text-pine/70 dark:text-offwhite/70 mt-1">
            Input dan kelola barang jual beli, unggah multi-foto auto-kompres WebP, serta proses
            pesanan penjualan.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[42px] px-4 rounded-xl bg-amber text-pine font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-amber/90 shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah barang dijual
          </button>
        )}
      </div>

      {bannerMsg && (
        <div
          role="status"
          className={`p-3 rounded-lg text-xs font-bold flex items-center justify-between gap-2 ${
            bannerMsg.type === 'success'
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
              : 'bg-brandred/15 text-brandred dark:text-amber border border-brandred/40'
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button type="button" onClick={() => setBannerMsg(null)} className="p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-Tab */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('produk')}
          className={`min-h-[38px] px-4 rounded-lg text-xs font-bold uppercase flex items-center gap-1.5 ${
            activeTab === 'produk'
              ? 'bg-pine text-offwhite dark:bg-amber dark:text-pine'
              : 'bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-white/10'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          Daftar Barang ({products.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('pesanan')}
          className={`min-h-[38px] px-4 rounded-lg text-xs font-bold uppercase flex items-center gap-1.5 ${
            activeTab === 'pesanan'
              ? 'bg-pine text-offwhite dark:bg-amber dark:text-pine'
              : 'bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-white/10'
          }`}
        >
          <Truck className="w-3.5 h-3.5" />
          Pesanan Penjualan ({orders.length})
        </button>
      </div>

      {activeTab === 'produk' ? (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama barang, lokasi, atau penjual..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-lg bg-offwhite-card dark:bg-pine-surface border border-pine/20 dark:border-white/15 text-sm"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="min-h-[40px] px-3 rounded-lg bg-offwhite-card dark:bg-pine-surface border border-pine/20 dark:border-white/15 text-xs font-bold"
            >
              <option value="Semua">Semua Kategori ({products.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.nama}>
                  {c.nama}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 animate-pulse">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-56 rounded-xl bg-pine/10 dark:bg-white/10" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredProducts.map((p) => {
                const isSoldOut = p.status === 'HABIS' || p.stok === 0;
                return (
                  <div
                    key={p.id}
                    className="rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-white/10 overflow-hidden flex flex-col"
                  >
                    <div className="relative h-40 bg-pine/10 dark:bg-pine-dark flex items-center justify-center overflow-hidden">
                      {p.images?.[0]?.url ? (
                        <img
                          src={p.images[0].url}
                          alt={p.nama}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package className="w-10 h-10 opacity-35" />
                      )}
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-bold uppercase">
                        {p.category?.nama} · {p.kondisi}
                      </span>
                      <span
                        className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          p.status === 'AKTIF'
                            ? 'bg-emerald-950/80 text-emerald-300'
                            : p.status === 'HABIS'
                            ? 'bg-amber/90 text-pine'
                            : 'bg-red-950/80 text-red-300'
                        }`}
                      >
                        {p.status === 'HABIS' ? 'TERJUAL / HABIS' : p.status}
                      </span>
                      {p.images.length > 1 && (
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold">
                          {p.images.length} foto
                        </span>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <h2 className="font-bold text-sm leading-snug line-clamp-2">{p.nama}</h2>
                        <p className="font-heading font-extrabold text-2xl text-pine dark:text-amber tabular-nums mt-1.5">
                          {formatRupiah(p.harga)}{' '}
                          <span className="font-sans text-xs font-semibold text-pine/70 dark:text-offwhite/70">
                            · Stok {p.stok}
                          </span>
                        </p>
                      </div>

                      {(canUpdate || canDelete) && (
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-pine/10 dark:border-white/10">
                          {canUpdate && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                className="min-h-[34px] px-3 rounded-lg bg-amber text-pine text-xs font-bold flex items-center justify-center gap-1 hover:bg-amber/90"
                              >
                                <Edit2 className="w-3 h-3" /> Ubah
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickStatus(p, isSoldOut ? 'AKTIF' : 'HABIS')
                                }
                                className={`flex-1 min-h-[34px] px-2.5 rounded-lg text-xs font-bold border ${
                                  isSoldOut
                                    ? 'border-emerald-500/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10'
                                    : 'border-amber/60 text-pine dark:text-amber hover:bg-amber/15'
                                }`}
                              >
                                {isSoldOut ? 'Tersedia lagi' : 'Tandai terjual'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickStatus(p, p.status === 'AKTIF' ? 'NONAKTIF' : 'AKTIF')
                                }
                                className="min-h-[34px] px-2.5 rounded-lg border border-pine/25 dark:border-white/20 text-xs font-bold hover:bg-white/5"
                              >
                                {p.status === 'AKTIF' ? 'Nonaktif' : 'Aktif'}
                              </button>
                            </>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              aria-label={`Hapus ${p.nama}`}
                              onClick={() => handleDelete(p)}
                              className="min-h-[34px] px-2.5 rounded-lg border border-brandred/50 text-brandred dark:text-red-300 text-xs font-bold hover:bg-brandred/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
        </div>
      ) : (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <div className="p-8 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 text-center text-sm text-pine/70 dark:text-offwhite/70">
              Belum ada pesanan masuk untuk barang yang Anda jual.
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="p-4 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-white/10 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="font-heading text-lg">{order.kode_order}</strong>
                    <p className="text-xs opacity-75">
                      Pembeli: {order.buyer?.nama} · {order.kurir}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase ${getOrderStatusBadgeClass(
                      order.status
                    )}`}
                  >
                    {getOrderStatusLabel(order.status)}
                  </span>
                </div>
                <div className="text-xs space-y-1">
                  {order.items.map((oi) => (
                    <div key={oi.id} className="flex justify-between">
                      <span>
                        {oi.nama_snapshot} ({oi.qty}x)
                      </span>
                      <strong className="tabular-nums">
                        {formatRupiah(oi.harga_snapshot * oi.qty)}
                      </strong>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-pine/10 dark:border-white/10">
                  <strong className="font-heading text-lg text-pine dark:text-amber tabular-nums">
                    Total: {formatRupiah(order.total)}
                  </strong>
                  <div className="flex flex-wrap gap-2">
                    {order.status === 'DIBAYAR' && (
                      <button
                        type="button"
                        onClick={() => handleOrderStatus(order, 'DIPROSES')}
                        className="min-h-[36px] px-3 rounded-lg bg-amber text-pine text-xs font-bold"
                      >
                        Proses Pesanan
                      </button>
                    )}
                    {order.status === 'DIPROSES' && (
                      <>
                        <input
                          type="text"
                          placeholder="Nomor resi..."
                          value={resiMap[order.id] || ''}
                          onChange={(e) =>
                            setResiMap((prev) => ({ ...prev, [order.id]: e.target.value }))
                          }
                          className="min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleOrderStatus(order, 'DIKIRIM', resiMap[order.id] || '')
                          }
                          className="min-h-[36px] px-3 rounded-lg bg-amber text-pine text-xs font-bold"
                        >
                          Kirim Barang
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal Input / Ubah Barang Dijual */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-modal-mp-admin"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-xl bg-offwhite dark:bg-pine-dark border border-pine/25 shadow-2xl overflow-hidden"
          >
            <div className="shrink-0 px-5 py-4 border-b border-pine/15 dark:border-white/10 flex items-center justify-between">
              <h2 id="judul-modal-mp-admin" className="font-heading font-extrabold uppercase text-2xl">
                {editingProd ? `Ubah barang: ${editingProd.nama}` : 'Tambah barang dijual baru'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="min-h-[34px] px-3 rounded border border-pine/30 dark:border-white/25 text-xs font-bold"
              >
                Tutup
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Multi-Foto Auto-Kompres WebP */}
              <div className="p-3.5 rounded-lg bg-offwhite-card dark:bg-pine-surface border border-pine/20 space-y-2.5">
                <span className="block text-xs font-bold uppercase tracking-wider">
                  Foto Produk (Maks. 5 Foto · Auto-Kompres WebP Hemat Supabase)
                </span>
                <label
                  htmlFor="admin-mp-images"
                  className="flex items-center justify-center gap-2 min-h-[44px] px-3 rounded-lg border-2 border-dashed border-pine/30 dark:border-white/25 cursor-pointer hover:bg-pine/5 text-xs font-bold"
                >
                  <ImagePlus className="w-4 h-4 text-amber" />
                  <span>
                    {selectedFiles.length > 0
                      ? `${selectedFiles.length} foto baru siap diunggah`
                      : 'Pilih 1 atau beberapa foto sekaligus'}
                  </span>
                </label>
                <input
                  ref={fileInputRef}
                  id="admin-mp-images"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleFilesSelected}
                  className="sr-only"
                />
                {compressionNote && (
                  <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    {compressionNote}
                  </p>
                )}
                {((editingProd?.images && editingProd.images.length > 0) ||
                  previewUrls.length > 0) && (
                  <div className="grid grid-cols-5 gap-2">
                    {editingProd?.images?.map((img) => (
                      <img
                        key={img.id}
                        src={img.url}
                        alt={editingProd.nama}
                        className="aspect-square w-full object-cover rounded-lg border border-pine/20"
                      />
                    ))}
                    {previewUrls.map((url, idx) => (
                      <img
                        key={url}
                        src={url}
                        alt={`Foto baru ${idx + 1}`}
                        className="aspect-square w-full object-cover rounded-lg border-2 border-amber"
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="amp-nama" className="block text-xs font-bold uppercase mb-1">
                    Nama barang *
                  </label>
                  <input
                    id="amp-nama"
                    type="text"
                    required
                    minLength={3}
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Contoh: Jaket Gunung Waterproof 3-Layer"
                    className="w-full min-h-[40px] px-3 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="amp-cat" className="block text-xs font-bold uppercase mb-1">
                    Kategori *
                  </label>
                  <select
                    id="amp-cat"
                    value={categoryId}
                    onChange={(e) => setCategoryId(Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm font-semibold"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nama}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="amp-kondisi" className="block text-xs font-bold uppercase mb-1">
                    Kondisi *
                  </label>
                  <select
                    id="amp-kondisi"
                    value={kondisi}
                    onChange={(e) => setKondisi(e.target.value as 'BARU' | 'BEKAS')}
                    className="w-full min-h-[40px] px-3 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm font-semibold"
                  >
                    <option value="BARU">Baru</option>
                    <option value="BEKAS">Bekas</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="amp-harga" className="block text-xs font-bold uppercase mb-1">
                    Harga jual (Rp) *
                  </label>
                  <input
                    id="amp-harga"
                    type="number"
                    required
                    min={1000}
                    step={1000}
                    value={harga}
                    onChange={(e) => setHarga(Number(e.target.value || 0))}
                    className="w-full min-h-[40px] px-3 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="amp-stok" className="block text-xs font-bold uppercase mb-1">
                    Stok tersedia *
                  </label>
                  <input
                    id="amp-stok"
                    type="number"
                    required
                    min={0}
                    value={stok}
                    onChange={(e) => setStok(Number(e.target.value || 0))}
                    className="w-full min-h-[40px] px-3 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm font-bold tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="amp-desc" className="block text-xs font-bold uppercase mb-1">
                    Deskripsi barang *
                  </label>
                  <textarea
                    id="amp-desc"
                    rows={3}
                    required
                    minLength={10}
                    value={deskripsi}
                    onChange={(e) => setDeskripsi(e.target.value)}
                    placeholder="Spesifikasi, bahan, ukuran, kelengkapan..."
                    className="w-full p-3 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="shrink-0 px-5 py-3.5 border-t border-pine/15 dark:border-white/10 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="min-h-[40px] px-4 rounded border border-pine/30 dark:border-white/25 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-5 rounded bg-amber text-pine font-bold text-xs uppercase disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan Barang'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
