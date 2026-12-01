import React, { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Plus, Search } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { SkeletonCard } from '../../components/ui';
import { formatRupiah, formatTanggalIndo } from '../../lib/format';
import {
  estimateDataUrlBytes,
  formatFileSize,
  parseItemImages,
  readAndCompressImageFile,
  serializeItemImages,
} from '../../lib/image';
import { calculateTieredItemRentalCost } from '../../../shared/businessRules';
import {
  EquipmentIllustration,
  isUploadedOrExternalImageUrl,
} from '../../components/EquipmentIllustration';

interface AdminCategoryDTO {
  id: number;
  nama: string;
  urutan: number;
  jumlah_alat: number;
}

const FALLBACK_CATEGORIES = ['Tenda', 'Tas', 'Tidur', 'Masak', 'Cahaya', 'Aksesori'];

function getCategoryBannerStyle(kategori: string): string {
  const k = (kategori || '').trim().toLowerCase();
  if (k === 'tenda') return 'from-[#1f4730] to-[#132c1d]';
  if (k === 'tas') return 'from-[#4d3820] to-[#2b1f12]';
  if (k === 'tidur') return 'from-[#1f3b4d] to-[#122430]';
  if (k === 'masak') return 'from-[#4a2b24] to-[#2c1914]';
  if (k === 'cahaya') return 'from-[#49401a] to-[#2a240e]';
  return 'from-[#224235] to-[#142920]';
}

export function AdminItemsPage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Filter & pencarian inventaris + paginasi kartu
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [visibleCount, setVisibleCount] = useState(6);

  // Modal Tambah / Ubah Alat + Gambar CRUD
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [scheduleModalItem, setScheduleModalItem] = useState<any | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<any | null>(null);

  const [nama, setNama] = useState('');
  const [kategori, setKategori] = useState<string>('Tenda');
  const [hargaPerHari, setHargaPerHari] = useState(25000);
  const [hargaHari2, setHargaHari2] = useState('');
  const [hargaHari3Dst, setHargaHari3Dst] = useState('');
  const [stokTotal, setStokTotal] = useState(5);
  const [kondisi, setKondisi] = useState('Baik');
  const [deskripsi, setDeskripsi] = useState('');
  const [fotoUrl, setFotoUrl] = useState('');
  const [aktif, setAktif] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Tambah kategori cepat langsung di dalam modal alat
  const [showInlineNewCat, setShowInlineNewCat] = useState(false);
  const [inlineNewCatName, setInlineNewCatName] = useState('');
  const [inlineCatSaving, setInlineCatSaving] = useState(false);
  const [inlineCatError, setInlineCatError] = useState<string | null>(null);

  // Modal Kelola Kategori Kustom (CRUD)
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [catSaving, setCatSaving] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);
  const [catSuccess, setCatSuccess] = useState<string | null>(null);
  const [renamingCatId, setRenamingCatId] = useState<number | null>(null);
  const [renamingCatValue, setRenamingCatValue] = useState('');
  const [deletingCat, setDeletingCat] = useState<AdminCategoryDTO | null>(null);
  const [fallbackCategoryName, setFallbackCategoryName] = useState('');

  const [pageBannerError, setPageBannerError] = useState<string | null>(null);

  const itemsQuery = useQuery({
    queryKey: ['admin-items'],
    queryFn: () =>
      apiFetch<{ items: any[]; categories?: AdminCategoryDTO[] }>('/api/admin/items'),
  });

  const categoriesQuery = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => apiFetch<{ categories: AdminCategoryDTO[] }>('/api/admin/categories'),
  });

  const items = itemsQuery.data?.items || [];

  const categoriesList: AdminCategoryDTO[] = useMemo(() => {
    const raw = categoriesQuery.data?.categories || itemsQuery.data?.categories || [];
    if (raw.length > 0) return raw;
    return FALLBACK_CATEGORIES.map((c, idx) => ({
      id: -(idx + 1),
      nama: c,
      urutan: idx + 1,
      jumlah_alat: items.filter((it) => it.kategori === c).length,
    }));
  }, [categoriesQuery.data?.categories, itemsQuery.data?.categories, items]);

  const categoryNames = useMemo(() => {
    const set = new Set(categoriesList.map((c) => c.nama));
    for (const it of items) {
      if (it.kategori) set.add(it.kategori);
    }
    return Array.from(set);
  }, [categoriesList, items]);

  const filteredItems = useMemo(() => {
    let list = [...items];
    if (selectedCategory !== 'Semua') {
      list = list.filter(
        (it) => (it.kategori || '').trim().toLowerCase() === selectedCategory.trim().toLowerCase()
      );
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (it) =>
          (it.nama || '').toLowerCase().includes(q) ||
          (it.deskripsi || '').toLowerCase().includes(q) ||
          (it.kategori || '').toLowerCase().includes(q) ||
          (it.kondisi || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [items, selectedCategory, searchQuery]);

  const refreshInventoryQueries = () => {
    itemsQuery.refetch();
    categoriesQuery.refetch();
    queryClient.invalidateQueries({ queryKey: ['catalog'] });
  };

  const openAddModal = () => {
    setEditingItem(null);
    setNama('');
    setKategori(categoryNames[0] || 'Tenda');
    setHargaPerHari(25000);
    setHargaHari2('');
    setHargaHari3Dst('');
    setStokTotal(5);
    setKondisi('Baik');
    setDeskripsi('');
    setFotoUrl('');
    setAktif(true);
    setImageError(null);
    setFormError(null);
    setShowInlineNewCat(false);
    setInlineNewCatName('');
    setInlineCatError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsModalOpen(true);
  };

  const openEditModal = (it: any) => {
    setEditingItem(it);
    setNama(it.nama);
    setKategori(it.kategori || categoryNames[0] || 'Tenda');
    setHargaPerHari(it.harga_per_hari);
    setHargaHari2(it.harga_hari_2 != null ? String(it.harga_hari_2) : '');
    setHargaHari3Dst(it.harga_hari_3_dst != null ? String(it.harga_hari_3_dst) : '');
    setStokTotal(it.stok_total);
    setKondisi(it.kondisi);
    setDeskripsi(it.deskripsi);
    setFotoUrl(it.foto_url || '');
    setAktif(Boolean(it.aktif));
    setImageError(null);
    setFormError(null);
    setShowInlineNewCat(false);
    setInlineNewCatName('');
    setInlineCatError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsModalOpen(true);
  };

  const handleItemImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setImageError(null);
    setUploadingImage(true);
    try {
      const existing = parseItemImages(fotoUrl).filter((src) =>
        isUploadedOrExternalImageUrl(src)
      );
      const remainingSlots = Math.max(0, 5 - existing.length);
      if (remainingSlots === 0) {
        setImageError('Maksimal 5 foto per alat. Hapus salah satu foto terlebih dahulu.');
        return;
      }
      const toProcess = files.slice(0, remainingSlots);
      const compressedList: string[] = [];
      for (const file of toProcess) {
        const dataUrl = await readAndCompressImageFile(file, 640, 0.68);
        compressedList.push(dataUrl);
      }
      const merged = [...existing, ...compressedList];
      setFotoUrl(serializeItemImages(merged));
    } catch (err: any) {
      setImageError(err.message || 'Gagal memproses file gambar alat.');
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveSingleImage = (index: number) => {
    const list = parseItemImages(fotoUrl);
    list.splice(index, 1);
    setFotoUrl(serializeItemImages(list));
  };

  const handlePromoteImage = (index: number) => {
    const list = parseItemImages(fotoUrl);
    if (index <= 0 || index >= list.length) return;
    const [picked] = list.splice(index, 1);
    list.unshift(picked);
    setFotoUrl(serializeItemImages(list));
  };

  const handleClearImage = () => {
    setFotoUrl('');
    setImageError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCreateInlineCategory = async () => {
    const clean = inlineNewCatName.trim();
    if (clean.length < 2) {
      setInlineCatError('Nama kategori baru minimal 2 karakter.');
      return;
    }
    setInlineCatError(null);
    setInlineCatSaving(true);
    try {
      const res = await apiFetch<{ category: AdminCategoryDTO }>('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ nama: clean }),
      });
      setKategori(res.category.nama);
      setInlineNewCatName('');
      setShowInlineNewCat(false);
      refreshInventoryQueries();
    } catch (err: any) {
      setInlineCatError(err.message || 'Gagal menambahkan kategori baru.');
    } finally {
      setInlineCatSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        nama,
        kategori,
        harga_per_hari: hargaPerHari,
        harga_hari_2: hargaHari2.trim() === '' ? null : Math.max(0, Math.round(Number(hargaHari2))),
        harga_hari_3_dst:
          hargaHari3Dst.trim() === '' ? null : Math.max(0, Math.round(Number(hargaHari3Dst))),
        stok_total: stokTotal,
        kondisi,
        deskripsi,
        foto_url: fotoUrl,
        aktif,
      };
      if (editingItem) {
        await apiFetch(`/api/admin/items/${editingItem.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/admin/items', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setIsModalOpen(false);
      refreshInventoryQueries();
    } catch (err: any) {
      setFormError(err.message || 'Gagal menyimpan data alat.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (it: any) => {
    setPageBannerError(null);
    try {
      await apiFetch(`/api/admin/items/${it.id}`, {
        method: 'PUT',
        body: JSON.stringify({ aktif: !it.aktif }),
      });
      refreshInventoryQueries();
    } catch (err: any) {
      setPageBannerError(err.message || 'Gagal memperbarui status alat.');
    }
  };

  const handleDeleteItemConfirmed = async () => {
    if (!confirmDeleteItem) return;
    setPageBannerError(null);
    try {
      await apiFetch(`/api/admin/items/${confirmDeleteItem.id}`, {
        method: 'DELETE',
      });
      setConfirmDeleteItem(null);
      refreshInventoryQueries();
    } catch (err: any) {
      setConfirmDeleteItem(null);
      setPageBannerError(err.message || 'Gagal menghapus alat.');
    }
  };

  // Handler Modal Kelola Kategori (CRUD)
  const openCategoryModal = () => {
    setNewCategoryName('');
    setCatError(null);
    setCatSuccess(null);
    setRenamingCatId(null);
    setRenamingCatValue('');
    setDeletingCat(null);
    setFallbackCategoryName('');
    setIsCategoryModalOpen(true);
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatError(null);
    setCatSuccess(null);
    const clean = newCategoryName.trim();
    if (clean.length < 2) {
      setCatError('Nama kategori minimal 2 karakter.');
      return;
    }
    setCatSaving(true);
    try {
      const res = await apiFetch<{ category: AdminCategoryDTO }>('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ nama: clean }),
      });
      setNewCategoryName('');
      setCatSuccess(`Kategori "${res.category.nama}" berhasil ditambahkan.`);
      refreshInventoryQueries();
    } catch (err: any) {
      setCatError(err.message || 'Gagal menambahkan kategori.');
    } finally {
      setCatSaving(false);
    }
  };

  const handleSaveRenameCategory = async (cat: AdminCategoryDTO) => {
    setCatError(null);
    setCatSuccess(null);
    const clean = renamingCatValue.trim();
    if (clean.length < 2) {
      setCatError('Nama kategori minimal 2 karakter.');
      return;
    }
    setCatSaving(true);
    try {
      const res = await apiFetch<{ category: AdminCategoryDTO }>(`/api/admin/categories/${cat.id}`, {
        method: 'PUT',
        body: JSON.stringify({ nama: clean }),
      });
      if (selectedCategory.toLowerCase() === cat.nama.toLowerCase()) {
        setSelectedCategory(res.category.nama);
      }
      if (kategori.toLowerCase() === cat.nama.toLowerCase()) {
        setKategori(res.category.nama);
      }
      setRenamingCatId(null);
      setRenamingCatValue('');
      setCatSuccess(`Kategori "${cat.nama}" diubah menjadi "${res.category.nama}".`);
      refreshInventoryQueries();
    } catch (err: any) {
      setCatError(err.message || 'Gagal mengubah nama kategori.');
    } finally {
      setCatSaving(false);
    }
  };

  const handleRequestDeleteCategory = async (cat: AdminCategoryDTO) => {
    setCatError(null);
    setCatSuccess(null);
    if (cat.jumlah_alat > 0) {
      const otherCat = categoriesList.find((c) => c.id !== cat.id);
      setDeletingCat(cat);
      setFallbackCategoryName(otherCat ? otherCat.nama : '');
      return;
    }
    setCatSaving(true);
    try {
      await apiFetch(`/api/admin/categories/${cat.id}`, {
        method: 'DELETE',
      });
      if (selectedCategory.toLowerCase() === cat.nama.toLowerCase()) {
        setSelectedCategory('Semua');
      }
      setCatSuccess(`Kategori "${cat.nama}" berhasil dihapus.`);
      refreshInventoryQueries();
    } catch (err: any) {
      setCatError(err.message || 'Gagal menghapus kategori.');
    } finally {
      setCatSaving(false);
    }
  };

  const handleConfirmDeleteCategoryWithMove = async () => {
    if (!deletingCat) return;
    setCatError(null);
    setCatSuccess(null);
    if (!fallbackCategoryName.trim()) {
      setCatError('Pilih kategori pengganti untuk memindahkan alat.');
      return;
    }
    setCatSaving(true);
    try {
      await apiFetch(`/api/admin/categories/${deletingCat.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ fallback_kategori: fallbackCategoryName }),
      });
      if (selectedCategory.toLowerCase() === deletingCat.nama.toLowerCase()) {
        setSelectedCategory('Semua');
      }
      setCatSuccess(
        `Kategori "${deletingCat.nama}" dihapus dan alat dipindahkan ke "${fallbackCategoryName}".`
      );
      setDeletingCat(null);
      setFallbackCategoryName('');
      refreshInventoryQueries();
    } catch (err: any) {
      setCatError(err.message || 'Gagal menghapus kategori.');
    } finally {
      setCatSaving(false);
    }
  };

  const hasFotoPreviewUrl = isUploadedOrExternalImageUrl(fotoUrl);
  const visibleItems = filteredItems.slice(0, visibleCount);
  const hasMoreItems = filteredItems.length > visibleItems.length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-heading font-extrabold uppercase text-4xl tracking-tight">
            Inventaris alat &amp; jadwal reservasi
          </h1>
          <p className="text-xs sm:text-sm text-pine/75 dark:text-offwhite/70 mt-0.5">
            Kelola katalog alat, gambar produk, kategori kustom, harga harian, stok total, dan
            jadwal unit yang terkunci.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={openCategoryModal}
            className="min-h-[40px] px-4 py-2 rounded-lg border border-pine/25 dark:border-white/15 bg-offwhite-card dark:bg-[#12261b] font-bold text-xs tracking-wide hover:border-pine/50 dark:hover:border-white/30"
          >
            Kelola kategori
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs tracking-wide inline-flex items-center gap-1.5 hover:opacity-95"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah alat baru</span>
          </button>
        </div>
      </div>

      {pageBannerError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-brandred text-offwhite text-xs sm:text-sm font-semibold flex items-center justify-between gap-3"
        >
          <span>{pageBannerError}</span>
          <button
            type="button"
            onClick={() => setPageBannerError(null)}
            className="px-2 py-0.5 rounded border border-offwhite/40 text-xs font-bold shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Searchbar & Filter Kategori */}
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-9 relative">
            <label htmlFor="admin-item-search" className="sr-only">
              Cari barang
            </label>
            <Search className="w-4 h-4 text-pine/50 dark:text-offwhite/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="admin-item-search"
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(6);
              }}
              placeholder="Cari nama alat, deskripsi, kategori, atau kondisi..."
              className="w-full min-h-[42px] pl-10 pr-20 py-2 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/20 dark:border-white/10 text-xs sm:text-sm placeholder:text-pine/45 dark:placeholder:text-offwhite/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setVisibleCount(6);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-pine/10 dark:bg-white/10 text-[11px] font-bold"
              >
                Hapus
              </button>
            )}
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="admin-item-category-filter" className="sr-only">
              Filter kategori
            </label>
            <select
              id="admin-item-category-filter"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setVisibleCount(6);
              }}
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/20 dark:border-white/10 text-xs sm:text-sm font-semibold"
            >
              <option value="Semua">Semua kategori ({items.length})</option>
              {categoryNames.map((catName) => {
                const count = items.filter(
                  (it) => (it.kategori || '').toLowerCase() === catName.toLowerCase()
                ).length;
                return (
                  <option key={catName} value={catName}>
                    {catName} ({count})
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* Pill Filter Cepat */}
        <div
          className="flex items-center gap-2 overflow-x-auto pb-0.5"
          role="tablist"
          aria-label="Filter kategori inventaris"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'Semua'}
            onClick={() => {
              setSelectedCategory('Semua');
              setVisibleCount(6);
            }}
            className={`min-h-[34px] px-3.5 py-1 rounded-full text-xs font-bold shrink-0 transition-colors ${
              selectedCategory === 'Semua'
                ? 'bg-amber text-pine shadow-sm'
                : 'bg-offwhite-card dark:bg-[#142b1e] text-pine/85 dark:text-offwhite/85 border border-pine/15 dark:border-white/10 hover:border-pine/35 dark:hover:border-white/25'
            }`}
          >
            Semua ({items.length})
          </button>
          {categoryNames.map((catName) => {
            const count = items.filter(
              (it) => (it.kategori || '').toLowerCase() === catName.toLowerCase()
            ).length;
            const active = selectedCategory.toLowerCase() === catName.toLowerCase();
            return (
              <button
                key={catName}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSelectedCategory(catName);
                  setVisibleCount(6);
                }}
                className={`min-h-[34px] px-3.5 py-1 rounded-full text-xs font-bold shrink-0 transition-colors ${
                  active
                    ? 'bg-amber text-pine shadow-sm'
                    : 'bg-offwhite-card dark:bg-[#142b1e] text-pine/85 dark:text-offwhite/85 border border-pine/15 dark:border-white/10 hover:border-pine/35 dark:hover:border-white/25'
                }`}
              >
                {catName} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid Kartu Inventaris Alat */}
      {itemsQuery.isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <SkeletonCard key={idx} />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="p-10 rounded-2xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 text-center space-y-2">
          <p className="font-heading font-bold uppercase text-2xl">
            Tidak ada alat yang sesuai filter
          </p>
          <p className="text-xs sm:text-sm text-pine/75 dark:text-offwhite/70">
            Coba hapus kata kunci pencarian atau pilih "Semua kategori" untuk melihat seluruh
            inventaris.
          </p>
          {(searchQuery || selectedCategory !== 'Semua') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('Semua');
                setVisibleCount(6);
              }}
              className="mt-2 min-h-[38px] px-4 py-1.5 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold uppercase"
            >
              Reset filter
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleItems.map((it) => {
              const hasRealImage = isUploadedOrExternalImageUrl(it.foto_url);
              const totalStock = Math.max(0, Number(it.stok_total || 0));
              const availToday = Math.max(0, Number(it.stok_tersedia_hari_ini || 0));
              const stockPercent =
                totalStock > 0 ? Math.min(100, Math.round((availToday / totalStock) * 100)) : 0;
              const stockBarColor =
                availToday === 0
                  ? 'bg-brandred'
                  : availToday < totalStock
                    ? 'bg-amber'
                    : 'bg-brandgreen dark:bg-emerald-400';

              return (
                <article
                  key={it.id}
                  className={`rounded-2xl overflow-hidden bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 flex flex-col transition-shadow hover:shadow-lg ${
                    !it.aktif ? 'opacity-65' : ''
                  }`}
                >
                  {/* Visual / Foto Header Kartu */}
                  <div className="h-32 sm:h-36 relative overflow-hidden">
                    {hasRealImage ? (
                      <>
                        <img
                          src={it.foto_url}
                          alt={it.nama}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/25 pointer-events-none" />
                      </>
                    ) : (
                      <div
                        className={`w-full h-full bg-gradient-to-br ${getCategoryBannerStyle(
                          it.kategori
                        )} relative flex items-end px-4 pb-2 select-none`}
                      >
                        <div
                          className="absolute inset-0 opacity-15 pointer-events-none"
                          style={{
                            backgroundImage:
                              'repeating-linear-gradient(-45deg, transparent, transparent 10px, rgba(255,255,255,0.2) 10px, rgba(255,255,255,0.2) 11px)',
                          }}
                        />
                        <span className="font-heading font-extrabold uppercase text-5xl tracking-tight text-white/15 leading-none truncate">
                          {it.kategori}
                        </span>
                      </div>
                    )}

                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-black/55 backdrop-blur-sm text-offwhite text-[10px] font-bold uppercase tracking-wider">
                        {it.kategori}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm ${
                          it.aktif
                            ? 'bg-emerald-950/75 text-emerald-300 border border-emerald-400/35'
                            : 'bg-red-950/75 text-red-300 border border-red-400/35'
                        }`}
                      >
                        {it.aktif ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>
                  </div>

                  {/* Body Kartu */}
                  <div className="p-4 flex-1 flex flex-col gap-3">
                    <div>
                      <h2 className="font-bold text-base leading-snug truncate">{it.nama}</h2>
                      <p className="text-xs text-pine/65 dark:text-offwhite/60 line-clamp-1 mt-0.5">
                        {it.deskripsi || 'Belum ada deskripsi.'}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="tabular-nums">
                          <span className="font-heading font-extrabold text-2xl text-pine dark:text-amber">
                            {formatRupiah(it.harga_per_hari)}
                          </span>
                          <span className="text-xs text-pine/65 dark:text-offwhite/60 ml-1">
                            / hari ke-1
                          </span>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-md bg-pine/10 dark:bg-white/[0.06] border border-pine/15 dark:border-white/10 text-[11px] font-semibold shrink-0">
                          Kondisi: {it.kondisi}
                        </span>
                      </div>
                      {(it.harga_hari_2 != null || it.harga_hari_3_dst != null) && (
                        <p className="text-[11px] text-pine/75 dark:text-offwhite/70 tabular-nums">
                          Hari ke-2: +{formatRupiah(it.harga_hari_2 ?? it.harga_per_hari)} | Hari ke-3+: +
                          {formatRupiah(it.harga_hari_3_dst ?? it.harga_hari_2 ?? it.harga_per_hari)}/hr
                        </p>
                      )}
                    </div>

                    {/* Bar Ketersediaan Stok Hari Ini */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="text-pine/70 dark:text-offwhite/65">Tersedia hari ini</span>
                        <strong className="font-bold">
                          {availToday} dari {totalStock} unit
                        </strong>
                      </div>
                      <div className="h-1.5 rounded-full bg-pine/10 dark:bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${stockBarColor}`}
                          style={{ width: `${stockPercent}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setScheduleModalItem(it)}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-offwhite dark:bg-[#173122] border border-pine/15 dark:border-white/10 text-xs font-semibold flex items-center justify-center gap-2 hover:border-pine/35 dark:hover:border-white/25 transition-colors"
                    >
                      <Calendar className="w-3.5 h-3.5 opacity-80" />
                      <span>Lihat jadwal ({it.jadwal_reservasi?.length || 0})</span>
                    </button>

                    <div className="grid grid-cols-3 gap-2 pt-1 mt-auto">
                      <button
                        type="button"
                        onClick={() => openEditModal(it)}
                        className="min-h-[36px] px-2 py-1.5 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs hover:opacity-95"
                      >
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive(it)}
                        className="min-h-[36px] px-2 py-1.5 rounded-lg border border-pine/20 dark:border-white/15 bg-offwhite dark:bg-white/[0.04] font-semibold text-xs hover:border-pine/40 dark:hover:border-white/30"
                      >
                        {it.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteItem(it)}
                        className="min-h-[36px] px-2 py-1.5 rounded-lg border border-brandred/35 text-brandred dark:border-red-400/35 dark:text-red-300 bg-brandred/[0.05] dark:bg-red-500/[0.08] font-semibold text-xs hover:bg-brandred/15"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="pt-2 flex flex-col items-center gap-2.5">
            <p className="text-xs text-pine/65 dark:text-offwhite/55 tabular-nums">
              Menampilkan {visibleItems.length} dari {filteredItems.length} alat
            </p>
            {hasMoreItems && (
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 6)}
                className="min-h-[40px] px-5 py-2 rounded-lg border border-pine/25 dark:border-white/15 bg-offwhite-card dark:bg-[#12261b] text-xs font-bold hover:border-pine/50 dark:hover:border-white/30"
              >
                Muat alat lainnya
              </button>
            )}
          </div>
        </>
      )}

      {/* Modal Tambah / Ubah Alat + Gambar CRUD + Tambah Kategori Kustom */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-modal-alat"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded bg-offwhite dark:bg-pine-dark border border-pine/25 shadow-2xl overflow-hidden my-auto"
          >
            <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-pine/15 flex items-center justify-between gap-3">
              <h2 id="judul-modal-alat" className="font-heading font-extrabold uppercase text-2xl">
                {editingItem ? `Ubah alat: ${editingItem.nama}` : 'Tambah alat camping baru'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="min-h-[36px] px-3 py-1 rounded border border-pine/30 text-xs font-bold"
              >
                Tutup
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
              {formError && (
                <div role="alert" className="p-3 rounded bg-brandred text-offwhite text-xs font-bold">
                  {formError}
                </div>
              )}

              {/* Bagian Gambar Barang (Multi-Foto & Auto-Kompres Hemat Supabase) */}
              <div className="p-3.5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/20 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider block">
                      Gambar / Foto Barang (Maks. 5 Foto · Auto-Kompres WebP)
                    </span>
                    {(() => {
                      const imgs = parseItemImages(fotoUrl).filter((s) =>
                        isUploadedOrExternalImageUrl(s)
                      );
                      const totalBytes = imgs.reduce(
                        (sum, src) => sum + (src.startsWith('data:') ? estimateDataUrlBytes(src) : 0),
                        0
                      );
                      return imgs.length > 0 ? (
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold tabular-nums">
                          {imgs.length}/5 foto tersimpan
                          {totalBytes > 0 ? ` · Total ukuran terkompresi: ${formatFileSize(totalBytes)}` : ''}
                        </span>
                      ) : null;
                    })()}
                  </div>
                  {fotoUrl.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearImage}
                      className="px-2.5 py-1 rounded border border-brandred text-brandred dark:border-red-400 dark:text-red-300 text-[11px] font-bold hover:bg-brandred/10 shrink-0"
                    >
                      Hapus semua
                    </button>
                  )}
                </div>

                {/* Galeri Thumbnail Multi-Foto */}
                {(() => {
                  const uploadedList = parseItemImages(fotoUrl).filter((s) =>
                    isUploadedOrExternalImageUrl(s)
                  );
                  if (uploadedList.length === 0) return null;
                  return (
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                      {uploadedList.map((src, idx) => (
                        <div
                          key={`${idx}-${src.slice(0, 24)}`}
                          className={`relative rounded-lg overflow-hidden border-2 bg-pine/5 ${
                            idx === 0 ? 'border-amber' : 'border-pine/20 dark:border-white/15'
                          }`}
                        >
                          <img
                            src={src}
                            alt={`${nama || 'Foto alat'} ${idx + 1}`}
                            className="w-full aspect-square object-cover"
                          />
                          {idx === 0 && (
                            <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-amber text-pine text-[9px] font-extrabold uppercase">
                              Utama
                            </span>
                          )}
                          <div className="absolute bottom-1 right-1 flex gap-1">
                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={() => handlePromoteImage(idx)}
                                title="Jadikan foto utama"
                                className="px-1.5 py-0.5 rounded bg-black/75 text-amber text-[9px] font-bold"
                              >
                                Utama
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveSingleImage(idx)}
                              title="Hapus foto ini"
                              className="px-1.5 py-0.5 rounded bg-brandred/90 text-white text-[9px] font-bold"
                            >
                              X
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                <div className="flex flex-col sm:flex-row items-start gap-3.5">
                  <EquipmentIllustration
                    fotoUrl={fotoUrl}
                    kategori={kategori}
                    nama={nama || 'Pratinjau Alat'}
                    className="w-24 h-24 rounded border border-pine/20 shrink-0"
                  />

                  <div className="flex-1 min-w-0 w-full space-y-2.5">
                    <div>
                      <label
                        htmlFor="item-image-upload"
                        className="block text-[11px] font-bold uppercase mb-1"
                      >
                        Unggah 1 atau beberapa foto sekaligus (auto-kompres kecil)
                      </label>
                      <input
                        ref={fileInputRef}
                        id="item-image-upload"
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleItemImageUpload}
                        className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-bold file:bg-pine file:text-offwhite dark:file:bg-amber dark:file:text-pine hover:file:opacity-90 cursor-pointer p-1.5 rounded bg-white dark:bg-pine-dark border border-pine/30"
                      />
                      {uploadingImage && (
                        <p className="mt-1 text-xs font-semibold text-amber">
                          Mengompresi gambar ke WebP hemat ruang...
                        </p>
                      )}
                      {imageError && (
                        <p className="mt-1 text-xs font-semibold text-brandred dark:text-amber">
                          {imageError}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="item-foto-url"
                        className="block text-[11px] font-bold uppercase mb-1"
                      >
                        Atau masukkan URL foto / kode ilustrasi
                      </label>
                      <input
                        id="item-foto-url"
                        type="text"
                        value={fotoUrl}
                        onChange={(e) => setFotoUrl(e.target.value)}
                        placeholder="https://... atau tenda-dome-2 (kosongkan untuk ikon default)"
                        className="w-full min-h-[38px] px-3 py-1.5 rounded bg-white dark:bg-pine-dark border border-pine/30 text-xs sm:text-sm"
                      />
                      <p className="mt-1 text-[11px] text-pine/70 dark:text-offwhite/70">
                        {hasFotoPreviewUrl
                          ? 'Foto otomatis dikompresi (maks. 640px WebP) agar hemat ruang database Supabase.'
                          : 'Belum memakai foto unggahan/URL. Menampilkan ilustrasi bawaan kategori.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="item-nama" className="block text-xs font-bold uppercase mb-1">
                    Nama alat *
                  </label>
                  <input
                    id="item-nama"
                    type="text"
                    required
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="item-kategori" className="block text-xs font-bold uppercase">
                      Kategori *
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowInlineNewCat((v) => !v);
                          setInlineCatError(null);
                        }}
                        className="text-[11px] font-bold underline text-pine dark:text-amber"
                      >
                        {showInlineNewCat ? 'Tutup' : '+ Kategori baru'}
                      </button>
                      <button
                        type="button"
                        onClick={openCategoryModal}
                        className="text-[11px] font-bold underline text-pine/80 dark:text-offwhite/80"
                      >
                        Kelola
                      </button>
                    </div>
                  </div>
                  <select
                    id="item-kategori"
                    value={kategori}
                    onChange={(e) => setKategori(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm font-semibold"
                  >
                    {!categoryNames.some((c) => c.toLowerCase() === kategori.toLowerCase()) &&
                      kategori && <option value={kategori}>{kategori}</option>}
                    {categoryNames.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  {showInlineNewCat && (
                    <div className="mt-2 p-2.5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/25 space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={inlineNewCatName}
                          onChange={(e) => setInlineNewCatName(e.target.value)}
                          placeholder="Nama kategori kustom..."
                          className="flex-1 min-h-[34px] px-2.5 py-1 rounded bg-white dark:bg-pine-dark border border-pine/30 text-xs"
                        />
                        <button
                          type="button"
                          disabled={inlineCatSaving}
                          onClick={handleCreateInlineCategory}
                          className="min-h-[34px] px-3 py-1 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold shrink-0 disabled:opacity-50"
                        >
                          {inlineCatSaving ? 'Menyimpan...' : 'Simpan'}
                        </button>
                      </div>
                      {inlineCatError && (
                        <p className="text-[11px] font-semibold text-brandred dark:text-amber">
                          {inlineCatError}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="item-harga" className="block text-xs font-bold uppercase mb-1">
                    Harga sewa hari ke-1 (Rp) *
                  </label>
                  <input
                    id="item-harga"
                    type="number"
                    required
                    min={0}
                    step={1000}
                    value={hargaPerHari}
                    onChange={(e) => setHargaPerHari(Number(e.target.value || 0))}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="item-stok" className="block text-xs font-bold uppercase mb-1">
                    Stok total (unit) *
                  </label>
                  <input
                    id="item-stok"
                    type="number"
                    required
                    min={0}
                    value={stokTotal}
                    onChange={(e) => setStokTotal(Number(e.target.value || 0))}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="item-harga-h2" className="block text-xs font-bold uppercase mb-1">
                    Tambahan Hari ke-2 (Rp)
                  </label>
                  <input
                    id="item-harga-h2"
                    type="number"
                    min={0}
                    step={1000}
                    value={hargaHari2}
                    onChange={(e) => setHargaHari2(e.target.value)}
                    placeholder="Kosong = tarif normal"
                    className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="item-harga-h3" className="block text-xs font-bold uppercase mb-1">
                    Tambahan Hari ke-3+ / hr (Rp)
                  </label>
                  <input
                    id="item-harga-h3"
                    type="number"
                    min={0}
                    step={1000}
                    value={hargaHari3Dst}
                    onChange={(e) => setHargaHari3Dst(e.target.value)}
                    placeholder="Kosong = ikuti hari ke-2"
                    className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm font-bold tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2 rounded-lg bg-pine/5 dark:bg-white/[0.04] border border-pine/15 dark:border-white/10 px-3 py-2 text-xs tabular-nums">
                  <p className="font-bold uppercase tracking-wider text-[10px] text-pine/70 dark:text-offwhite/70 mb-1">
                    Simulasi Tarif Bertingkat (1 unit)
                  </p>
                  {(() => {
                    const previewPrice = {
                      harga_per_hari: hargaPerHari,
                      harga_hari_2: hargaHari2.trim() === '' ? null : Math.max(0, Number(hargaHari2)),
                      harga_hari_3_dst:
                        hargaHari3Dst.trim() === '' ? null : Math.max(0, Number(hargaHari3Dst)),
                    };
                    return (
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        <span>
                          1 hari: <strong>{formatRupiah(calculateTieredItemRentalCost(previewPrice, 1))}</strong>
                        </span>
                        <span>
                          2 hari: <strong>{formatRupiah(calculateTieredItemRentalCost(previewPrice, 2))}</strong>
                        </span>
                        <span>
                          5 hari: <strong>{formatRupiah(calculateTieredItemRentalCost(previewPrice, 5))}</strong>
                        </span>
                      </div>
                    );
                  })()}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="item-kondisi" className="block text-xs font-bold uppercase mb-1">
                    Kondisi unit
                  </label>
                  <select
                    id="item-kondisi"
                    value={kondisi}
                    onChange={(e) => setKondisi(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm font-semibold"
                  >
                    <option value="Baik">Baik</option>
                    <option value="Perawatan">Dalam Perawatan</option>
                    <option value="Rusak">Rusak</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="item-deskripsi" className="block text-xs font-bold uppercase mb-1">
                  Deskripsi singkat
                </label>
                <textarea
                  id="item-deskripsi"
                  rows={2}
                  value={deskripsi}
                  onChange={(e) => setDeskripsi(e.target.value)}
                  className="w-full px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={aktif}
                  onChange={(e) => setAktif(e.target.checked)}
                  className="w-4 h-4 accent-pine"
                />
                <span>Tampilkan alat ini di katalog pelanggan</span>
              </label>
            </div>

            <div className="shrink-0 px-5 sm:px-6 py-4 border-t border-pine/15 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="min-h-[40px] px-4 py-1.5 rounded border border-pine/30 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || uploadingImage}
                className="min-h-[40px] px-5 py-1.5 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold uppercase disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan alat'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Kelola Kategori Kustom (Create, Read, Update, Delete) */}
      {isCategoryModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-black/75 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-modal-kategori"
        >
          <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded bg-offwhite dark:bg-pine-dark border border-pine/25 shadow-2xl overflow-hidden my-auto">
            <div className="shrink-0 px-5 py-4 border-b border-pine/15 flex items-center justify-between gap-2">
              <h2 id="judul-modal-kategori" className="font-heading font-extrabold uppercase text-2xl">
                Kelola kategori barang
              </h2>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="min-h-[36px] px-3 py-1 rounded border border-pine/30 text-xs font-bold"
              >
                Tutup
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              <form onSubmit={handleCreateCategory} className="space-y-2">
                <label
                  htmlFor="input-tambah-kategori"
                  className="block text-xs font-bold uppercase"
                >
                  Tambah kategori baru
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="input-tambah-kategori"
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="Contoh: Sepatu Hiking, Kamera, Elektronik..."
                    className="flex-1 min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={catSaving}
                    className="min-h-[40px] px-4 py-1.5 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold uppercase shrink-0 disabled:opacity-50"
                  >
                    Tambah
                  </button>
                </div>
              </form>

              {catError && (
                <div role="alert" className="p-2.5 rounded bg-brandred text-offwhite text-xs font-bold">
                  {catError}
                </div>
              )}
              {catSuccess && (
                <div role="status" className="p-2.5 rounded bg-brandgreen text-offwhite text-xs font-bold">
                  {catSuccess}
                </div>
              )}

              <div className="space-y-2">
                <span className="block text-xs font-bold uppercase text-pine/75 dark:text-offwhite/75">
                  Daftar kategori saat ini ({categoriesList.length})
                </span>

                {categoriesList.map((cat) => {
                  const isRenaming = renamingCatId === cat.id;
                  const isDeletingPrompt = deletingCat?.id === cat.id;

                  return (
                    <div
                      key={cat.id}
                      className="p-3 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 space-y-2"
                    >
                      {isRenaming ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={renamingCatValue}
                            onChange={(e) => setRenamingCatValue(e.target.value)}
                            aria-label={`Ubah nama kategori ${cat.nama}`}
                            className="flex-1 min-h-[36px] px-2.5 py-1 rounded bg-white dark:bg-pine-dark border border-pine/30 text-sm font-semibold"
                          />
                          <button
                            type="button"
                            disabled={catSaving}
                            onClick={() => handleSaveRenameCategory(cat)}
                            className="min-h-[36px] px-3 py-1 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold"
                          >
                            Simpan
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingCatId(null);
                              setRenamingCatValue('');
                            }}
                            className="min-h-[36px] px-2.5 py-1 rounded border border-pine/30 text-xs font-bold"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <strong className="text-sm">{cat.nama}</strong>
                            <span className="ml-2 text-xs text-pine/70 dark:text-offwhite/70 tabular-nums">
                              ({cat.jumlah_alat} alat)
                            </span>
                          </div>
                          {cat.id > 0 && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setDeletingCat(null);
                                  setRenamingCatId(cat.id);
                                  setRenamingCatValue(cat.nama);
                                  setCatError(null);
                                }}
                                className="px-2.5 py-1 rounded border border-pine/30 dark:border-offwhite/30 text-xs font-bold"
                              >
                                Ubah
                              </button>
                              <button
                                type="button"
                                disabled={categoriesList.length <= 1 || catSaving}
                                onClick={() => handleRequestDeleteCategory(cat)}
                                className="px-2.5 py-1 rounded border border-brandred/50 text-brandred dark:border-red-400/60 dark:text-red-300 text-xs font-bold disabled:opacity-40"
                              >
                                Hapus
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {isDeletingPrompt && (
                        <div className="p-2.5 rounded bg-amber/15 border border-amber space-y-2 text-xs">
                          <p className="font-semibold">
                            Kategori "{cat.nama}" masih dipakai oleh {cat.jumlah_alat} alat. Pilih
                            kategori tujuan sebelum menghapus:
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={fallbackCategoryName}
                              onChange={(e) => setFallbackCategoryName(e.target.value)}
                              className="flex-1 min-h-[34px] px-2 py-1 rounded bg-white dark:bg-pine-dark border border-pine/30 text-xs font-semibold"
                            >
                              {categoriesList
                                .filter((other) => other.id !== cat.id)
                                .map((other) => (
                                  <option key={other.id} value={other.nama}>
                                    Pindahkan ke: {other.nama}
                                  </option>
                                ))}
                            </select>
                            <button
                              type="button"
                              disabled={catSaving}
                              onClick={handleConfirmDeleteCategoryWithMove}
                              className="min-h-[34px] px-3 py-1 rounded bg-brandred text-offwhite text-xs font-bold"
                            >
                              Pindahkan &amp; hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingCat(null)}
                              className="min-h-[34px] px-2.5 py-1 rounded border border-pine/30 text-xs font-bold"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="shrink-0 px-5 py-3.5 border-t border-pine/15 flex justify-end">
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="min-h-[38px] px-4 py-1.5 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold uppercase"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Alat */}
      {confirmDeleteItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded bg-offwhite dark:bg-pine-dark p-6 border border-pine/25 shadow-2xl space-y-4">
            <h2 className="font-heading font-extrabold uppercase text-2xl">Hapus alat?</h2>
            <p className="text-xs sm:text-sm text-pine/80 dark:text-offwhite/80">
              Anda yakin ingin menghapus <strong>{confirmDeleteItem.nama}</strong> secara permanen?
              Jika alat sudah pernah disewa pelanggan, gunakan tombol Nonaktifkan agar riwayat tetap
              utuh.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="min-h-[38px] px-4 py-1.5 rounded border border-pine/30 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteItemConfirmed}
                className="min-h-[38px] px-4 py-1.5 rounded bg-brandred text-offwhite text-xs font-bold uppercase"
              >
                Hapus permanen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Jadwal Reservasi per Alat */}
      {scheduleModalItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded bg-offwhite dark:bg-pine-dark p-6 border border-pine/25 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading font-extrabold uppercase text-2xl">
                Jadwal reservasi: {scheduleModalItem.nama}
              </h2>
              <button
                type="button"
                onClick={() => setScheduleModalItem(null)}
                className="px-3 py-1 rounded border border-pine/30 text-xs font-bold"
              >
                Tutup
              </button>
            </div>

            {!scheduleModalItem.jadwal_reservasi ||
            scheduleModalItem.jadwal_reservasi.length === 0 ? (
              <p className="text-sm text-pine/75 dark:text-offwhite/75">
                Belum ada reservasi aktif yang mengunci alat ini.
              </p>
            ) : (
              <ul className="space-y-2 text-xs sm:text-sm tabular-nums">
                {scheduleModalItem.jadwal_reservasi.map((res: any, idx: number) => (
                  <li
                    key={idx}
                    className="p-3 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 flex items-center justify-between"
                  >
                    <div>
                      <strong>{res.kode}</strong> ({res.status})
                      <p className="text-xs opacity-75">
                        {formatTanggalIndo(res.tanggal_ambil)} s/d{' '}
                        {formatTanggalIndo(res.tanggal_kembali)}
                      </p>
                    </div>
                    <span className="font-extrabold text-base">{res.qty} unit</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
