import React, { useEffect, useState } from 'react';
import { Edit2, ImagePlus, Package, Plus, Trash2 } from 'lucide-react';
import { formatRupiah } from '../../lib/format';
import { compressImageToFile, formatFileSize } from '../../lib/image';
import { MpCategory, mpFetch, MpProduct, MpUser } from './marketplaceApi';

interface SellerSectionProps {
  currentUser: MpUser | null;
  categories: MpCategory[];
  onRequireAuth: () => void;
  onChanged: () => void;
  showToast: (type: 'success' | 'error', message: string) => void;
}

const MAX_FILE_SIZE = 2 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function SellerSection({
  currentUser,
  categories,
  onRequireAuth,
  onChanged,
  showToast,
}: SellerSectionProps) {
  const [myProducts, setMyProducts] = useState<MpProduct[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [nama, setNama] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id || 1);
  const [harga, setHarga] = useState<string>('150000');
  const [stok, setStok] = useState<string>('5');
  const [kondisi, setKondisi] = useState<'BARU' | 'BEKAS'>('BARU');
  const [lokasi, setLokasi] = useState('Malang');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.id === categoryId)) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  const loadMyProducts = async () => {
    if (!currentUser) return;
    setLoadingList(true);
    try {
      const res = await mpFetch<{ items: MpProduct[] }>(
        `/api/products?sellerId=${currentUser.id}&includeInactive=true&limit=48`
      );
      setMyProducts(res.items || []);
    } catch (err: any) {
      showToast('error', err.message || 'Gagal memuat daftar barang saya.');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (currentUser) loadMyProducts();
  }, [currentUser?.id]);

  useEffect(() => {
    return () => {
      previewUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [previewUrls]);

  if (!currentUser) {
    return (
      <div className="p-8 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 text-center space-y-3">
        <h2 className="font-heading font-extrabold uppercase text-2xl">Mulai Jual Barang Anda</h2>
        <p className="text-sm text-pine/75 dark:text-offwhite/75 max-w-md mx-auto">
          Masuk atau daftar sebagai penjual untuk memasang produk, mengunggah foto, dan mengelola
          stok barang Anda.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="min-h-[44px] px-6 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-sm"
        >
          Masuk / Daftar Akun
        </button>
      </div>
    );
  }

  const canSell = ['seller', 'admin', 'petugas'].includes(currentUser.role);
  if (!canSell) {
    return (
      <div className="p-6 rounded-xl bg-amber/15 border border-amber/40 text-sm">
        Akun Anda saat ini terdaftar sebagai <strong>Pembeli</strong>. Daftar akun baru dengan peran{' '}
        <strong>Penjual &amp; Pembeli</strong> untuk menjual barang.
      </div>
    );
  }

  const resetForm = () => {
    setEditingId(null);
    setNama('');
    setDeskripsi('');
    setCategoryId(categories[0]?.id || 1);
    setHarga('150000');
    setStok('5');
    setKondisi('BARU');
    setLokasi('Malang');
    previewUrls.forEach((u) => URL.revokeObjectURL(u));
    setSelectedFiles([]);
    setPreviewUrls([]);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    if (files.length > 5) {
      showToast('error', 'Maksimal 5 foto yang dapat dipilih.');
      return;
    }

    const compressedFiles: File[] = [];
    let totalOrig = 0;
    let totalComp = 0;

    try {
      for (const f of files) {
        if (!ALLOWED_TYPES.includes(f.type)) {
          showToast('error', `Format ${f.name} tidak didukung. Gunakan JPG, PNG, atau WEBP.`);
          return;
        }
        const res = await compressImageToFile(f, 640, 0.68);
        if (res.compressedBytes > MAX_FILE_SIZE) {
          showToast('error', `Ukuran ${f.name} masih melebihi 2 MB setelah kompresi.`);
          return;
        }
        compressedFiles.push(res.file);
        totalOrig += res.originalBytes;
        totalComp += res.compressedBytes;
      }

      previewUrls.forEach((u) => URL.revokeObjectURL(u));
      setSelectedFiles(compressedFiles);
      setPreviewUrls(compressedFiles.map((f) => URL.createObjectURL(f)));
      showToast(
        'success',
        `${compressedFiles.length} foto dikompresi otomatis (${formatFileSize(totalOrig)} -> ${formatFileSize(totalComp)}).`
      );
    } catch (err: any) {
      showToast('error', err.message || 'Gagal mengompresi foto.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const hargaNum = Number(harga);
    const stokNum = Number(stok);
    if (nama.trim().length < 3) {
      showToast('error', 'Nama barang minimal 3 karakter.');
      return;
    }
    if (deskripsi.trim().length < 10) {
      showToast('error', 'Deskripsi barang minimal 10 karakter.');
      return;
    }
    if (!Number.isInteger(hargaNum) || hargaNum < 1000) {
      showToast('error', 'Harga harus bilangan bulat minimal Rp 1.000.');
      return;
    }
    if (!Number.isInteger(stokNum) || stokNum < 0) {
      showToast('error', 'Stok tidak boleh negatif.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        nama: nama.trim(),
        deskripsi: deskripsi.trim(),
        category_id: categoryId,
        harga: hargaNum,
        stok: stokNum,
        kondisi,
        lokasi: lokasi.trim(),
      };

      let saved: MpProduct;
      if (editingId) {
        saved = await mpFetch<MpProduct>(`/api/products/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        saved = await mpFetch<MpProduct>('/api/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      if (selectedFiles.length > 0) {
        const fd = new FormData();
        selectedFiles.forEach((f) => fd.append('images', f));
        await mpFetch(`/api/products/${saved.id}/images`, {
          method: 'POST',
          body: fd,
        });
      }

      showToast(
        'success',
        editingId ? 'Produk berhasil diperbarui.' : 'Produk baru berhasil dipublikasikan.'
      );
      resetForm();
      await loadMyProducts();
      onChanged();
    } catch (err: any) {
      showToast('error', err.message || 'Gagal menyimpan produk.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (p: MpProduct) => {
    setEditingId(p.id);
    setNama(p.nama);
    setDeskripsi(p.deskripsi);
    setCategoryId(p.category_id);
    setHarga(String(p.harga));
    setStok(String(p.stok));
    setKondisi(p.kondisi);
    setLokasi(p.lokasi);
    setSelectedFiles([]);
    setPreviewUrls([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const quickUpdateStatus = async (p: MpProduct, nextStatus: 'AKTIF' | 'NONAKTIF' | 'HABIS') => {
    try {
      const body: any = { status: nextStatus };
      if (nextStatus === 'HABIS') body.stok = 0;
      else if (nextStatus === 'AKTIF' && p.stok === 0) body.stok = 1;
      await mpFetch(`/api/products/${p.id}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      showToast('success', `Status "${p.nama}" diubah menjadi ${nextStatus}.`);
      await loadMyProducts();
      onChanged();
    } catch (err: any) {
      showToast('error', err.message || 'Gagal mengubah status produk.');
    }
  };

  const handleDelete = async (p: MpProduct) => {
    try {
      await mpFetch(`/api/products/${p.id}`, { method: 'DELETE' });
      showToast('success', `Produk "${p.nama}" dihapus.`);
      await loadMyProducts();
      onChanged();
    } catch (err: any) {
      showToast('error', err.message || 'Gagal menghapus produk.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Form Tambah / Edit Barang */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 p-5 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 space-y-3.5 h-fit"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading font-extrabold uppercase text-xl flex items-center gap-2">
            <Plus className="w-5 h-5 text-amber" />
            {editingId ? 'Ubah Produk' : 'Tambah Barang Jualan'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-bold underline text-pine/70 dark:text-offwhite/70"
            >
              Batal Ubah
            </button>
          )}
        </div>

        <div>
          <label htmlFor="sell-nama" className="block text-xs font-bold uppercase mb-1">
            Nama Barang *
          </label>
          <input
            id="sell-nama"
            type="text"
            required
            minLength={3}
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            placeholder="Contoh: Jaket Gunung Waterproof Gorpcore"
            className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 dark:border-offwhite/20 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="sell-cat" className="block text-xs font-bold uppercase mb-1">
              Kategori *
            </label>
            <select
              id="sell-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(Number(e.target.value))}
              className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 dark:border-offwhite/20 text-sm font-semibold"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sell-kondisi" className="block text-xs font-bold uppercase mb-1">
              Kondisi *
            </label>
            <select
              id="sell-kondisi"
              value={kondisi}
              onChange={(e) => setKondisi(e.target.value as 'BARU' | 'BEKAS')}
              className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 dark:border-offwhite/20 text-sm font-semibold"
            >
              <option value="BARU">Baru</option>
              <option value="BEKAS">Bekas</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="sell-harga" className="block text-xs font-bold uppercase mb-1">
              Harga (Rp) *
            </label>
            <input
              id="sell-harga"
              type="number"
              required
              min={1000}
              step={1000}
              value={harga}
              onChange={(e) => setHarga(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 dark:border-offwhite/20 text-sm font-bold tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="sell-stok" className="block text-xs font-bold uppercase mb-1">
              Stok *
            </label>
            <input
              id="sell-stok"
              type="number"
              required
              min={0}
              value={stok}
              onChange={(e) => setStok(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 dark:border-offwhite/20 text-sm font-bold tabular-nums"
            />
          </div>
        </div>

        <div>
          <label htmlFor="sell-lokasi" className="block text-xs font-bold uppercase mb-1">
            Lokasi Pengiriman *
          </label>
          <input
            id="sell-lokasi"
            type="text"
            required
            minLength={2}
            value={lokasi}
            onChange={(e) => setLokasi(e.target.value)}
            placeholder="Contoh: Kota Malang"
            className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 dark:border-offwhite/20 text-sm"
          />
        </div>

        <div>
          <label htmlFor="sell-desc" className="block text-xs font-bold uppercase mb-1">
            Deskripsi Lengkap *
          </label>
          <textarea
            id="sell-desc"
            required
            minLength={10}
            rows={4}
            value={deskripsi}
            onChange={(e) => setDeskripsi(e.target.value)}
            placeholder="Jelaskan spesifikasi, ukuran, bahan, atau minus (jika bekas)..."
            className="w-full p-3 rounded-lg bg-white dark:bg-pine-dark border border-pine/25 dark:border-offwhite/20 text-sm"
          />
        </div>

        <div>
          <label
            htmlFor="sell-images"
            className="block text-xs font-bold uppercase mb-1"
          >
            Unggah Foto Produk (Maks. 5 foto, JPG/PNG/WEBP, maks. 2 MB)
          </label>
          <label
            htmlFor="sell-images"
            className="flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 rounded-lg border-2 border-dashed border-pine/30 dark:border-offwhite/25 cursor-pointer hover:bg-pine/5 dark:hover:bg-white/5 text-xs font-bold"
          >
            <ImagePlus className="w-4 h-4 text-amber" />
            <span>{selectedFiles.length > 0 ? `${selectedFiles.length} foto dipilih` : 'Pilih Foto dari Perangkat'}</span>
          </label>
          <input
            id="sell-images"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleFileChange}
            className="sr-only"
          />
          {previewUrls.length > 0 && (
            <div className="mt-2 grid grid-cols-5 gap-2">
              {previewUrls.map((url, idx) => (
                <img
                  key={url}
                  src={url}
                  alt={`Pratinjau foto ${idx + 1}`}
                  className="aspect-square w-full object-cover rounded-lg border border-pine/20"
                />
              ))}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[44px] rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-heading font-extrabold uppercase text-base tracking-wide hover:opacity-95 disabled:opacity-50"
        >
          {submitting ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Publikasikan Barang'}
        </button>
      </form>

      {/* Daftar Barang Saya */}
      <div className="lg:col-span-7 space-y-3">
        <h2 className="font-heading font-extrabold uppercase text-xl">
          Barang Saya ({myProducts.length})
        </h2>
        {loadingList ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 rounded-xl bg-pine/10 dark:bg-white/10" />
            ))}
          </div>
        ) : myProducts.length === 0 ? (
          <div className="p-6 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 text-center text-sm text-pine/70 dark:text-offwhite/70">
            Anda belum memiliki barang jualan. Tambahkan produk pertama Anda melalui formulir di samping.
          </div>
        ) : (
          <div className="space-y-3">
            {myProducts.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 flex flex-col sm:flex-row gap-3.5"
              >
                <div className="w-20 h-20 rounded-lg overflow-hidden bg-pine/10 dark:bg-pine-dark shrink-0 flex items-center justify-center">
                  {p.images?.[0]?.url ? (
                    <img src={p.images[0].url} alt={p.nama} className="w-full h-full object-cover" />
                  ) : (
                    <Package className="w-7 h-7 text-pine/40 dark:text-offwhite/40" />
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm truncate">{p.nama}</h3>
                      <p className="text-xs text-pine/70 dark:text-offwhite/70">
                        {p.category?.nama} · {p.kondisi} · {p.lokasi}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        p.status === 'AKTIF'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : p.status === 'HABIS'
                          ? 'bg-amber/20 text-pine dark:text-amber'
                          : 'bg-pine/15 text-pine/70 dark:bg-white/10 dark:text-offwhite/70'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-heading font-extrabold text-lg text-pine dark:text-amber tabular-nums">
                      {formatRupiah(p.harga)}{' '}
                      <span className="font-sans text-xs font-semibold text-pine/70 dark:text-offwhite/70">
                        · Stok {p.stok}
                      </span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEdit(p)}
                        className="px-2.5 py-1 rounded border border-pine/25 dark:border-offwhite/25 text-xs font-bold flex items-center gap-1 hover:bg-pine/5"
                      >
                        <Edit2 className="w-3 h-3" /> Ubah
                      </button>
                      {p.status !== 'HABIS' && (
                        <button
                          type="button"
                          onClick={() => quickUpdateStatus(p, 'HABIS')}
                          className="px-2.5 py-1 rounded border border-amber/60 text-xs font-bold hover:bg-amber/15"
                        >
                          Tandai Habis
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          quickUpdateStatus(p, p.status === 'AKTIF' ? 'NONAKTIF' : 'AKTIF')
                        }
                        className="px-2.5 py-1 rounded border border-pine/25 dark:border-offwhite/25 text-xs font-bold hover:bg-pine/5"
                      >
                        {p.status === 'AKTIF' ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p)}
                        className="px-2.5 py-1 rounded border border-brandred/40 text-brandred dark:text-red-300 text-xs font-bold flex items-center gap-1 hover:bg-brandred/10"
                      >
                        <Trash2 className="w-3 h-3" /> Hapus
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
