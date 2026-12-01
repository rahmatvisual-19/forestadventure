import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Building2,
  CheckCircle2,
  MessageSquare,
  Plus,
  QrCode,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { apiFetch, getStoredUser } from '../../lib/api';
import { estimateDataUrlBytes, formatFileSize, readAndCompressImageFile } from '../../lib/image';
import { RichTextEditor } from '../../components/RichTextEditor';
import { normalizeAndSanitizeRichText } from '../../lib/richText';
import {
  DEFAULT_HOW_TO_RENT_STEPS,
  DEFAULT_HOW_TO_RENT_TITLE,
  HowToRentStep,
  parseHowToRentSteps,
} from '../../../shared/howToRent';
import { hasPagePermission } from '../../../shared/permissions';

const WA_VARIABLES = [
  '{nama}',
  '{kode}',
  '{tanggal_ambil}',
  '{tanggal_kembali}',
  '{total}',
  '{alasan}',
  '{link_invoice}',
];

type SettingsTabKey = 'identitas' | 'aturan' | 'cara-sewa' | 'whatsapp';

const SETTINGS_TABS: Array<{
  key: SettingsTabKey;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'identitas',
    label: 'Identitas usaha, logo, tab browser & footer',
    shortDesc: 'Logo, nama usaha, favicon, alamat, jam buka & sosmed',
    icon: Building2,
  },
  {
    key: 'aturan',
    label: 'Aturan biaya, rekening, & syarat sewa',
    shortDesc: 'Denda, prefix kode, rekening, QRIS & editor S&K',
    icon: SlidersHorizontal,
  },
  {
    key: 'cara-sewa',
    label: 'Panduan cara sewa (halaman beranda)',
    shortDesc: 'Judul & kartu langkah penyewaan di halaman Beranda',
    icon: BookOpen,
  },
  {
    key: 'whatsapp',
    label: 'Template pesan WhatsApp',
    shortDesc: 'Pesan balasan cepat konfirmasi, pengingat & invoice',
    icon: MessageSquare,
  },
];

export function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') as SettingsTabKey | null;
  const activeTab: SettingsTabKey =
    rawTab && SETTINGS_TABS.some((t) => t.key === rawTab) ? rawTab : 'identitas';
  const handleTabChange = (tab: SettingsTabKey) => {
    setSearchParams({ tab }, { replace: true });
  };
  const currentUser = getStoredUser();
  const canUpdateSettings = hasPagePermission(
    currentUser?.akses_crud,
    currentUser?.role,
    'pengaturan',
    'update'
  );
  const qrisInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const settingsQuery = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => apiFetch<{ settings: Record<string, string> }>('/api/admin/settings'),
  });

  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [uploadingQris, setUploadingQris] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    if (settingsQuery.data?.settings) {
      setForm(settingsQuery.data.settings);
    }
  }, [settingsQuery.data]);

  const handleChange = (key: string, val: string) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    if (savedNotice) setSavedNotice(false);
  };

  const howToRentSteps = parseHowToRentSteps(form.cara_sewa_steps);

  const updateHowToRentSteps = (nextSteps: HowToRentStep[]) => {
    handleChange('cara_sewa_steps', JSON.stringify(nextSteps));
  };

  const handleStepFieldChange = (idx: number, field: keyof HowToRentStep, val: string) => {
    const next = howToRentSteps.map((step, i) => (i === idx ? { ...step, [field]: val } : step));
    updateHowToRentSteps(next);
  };

  const handleAddStep = () => {
    if (howToRentSteps.length >= 8) return;
    updateHowToRentSteps([
      ...howToRentSteps,
      { judul: `Langkah ${howToRentSteps.length + 1}`, deskripsi: '' },
    ]);
  };

  const handleRemoveStep = (idx: number) => {
    if (howToRentSteps.length <= 1) return;
    updateHowToRentSteps(howToRentSteps.filter((_, i) => i !== idx));
  };

  const handleMoveStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= howToRentSteps.length) return;
    const next = [...howToRentSteps];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    updateHowToRentSteps(next);
  };

  const handleResetHowToRent = () => {
    setForm((prev) => ({
      ...prev,
      cara_sewa_judul: DEFAULT_HOW_TO_RENT_TITLE,
      cara_sewa_steps: JSON.stringify(DEFAULT_HOW_TO_RENT_STEPS),
    }));
    if (savedNotice) setSavedNotice(false);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setSaveError(null);
    try {
      const compressed = await readAndCompressImageFile(file, 256, 0.85);
      handleChange('logo_image_url', compressed);
    } catch (err: any) {
      setSaveError(err.message || 'Gagal memproses gambar logo.');
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleQrisUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQris(true);
    setSaveError(null);
    try {
      // Kualitas 0.82 agar QRIS tetap tajam & mudah di-scan namun tetap kecil di database
      const compressed = await readAndCompressImageFile(file, 720, 0.82);
      handleChange('qris_image_url', compressed);
    } catch (err: any) {
      setSaveError(err.message || 'Gagal memproses gambar QRIS.');
    } finally {
      setUploadingQris(false);
      if (qrisInputRef.current) qrisInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    setSaveError(null);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setSavedNotice(true);
      settingsQuery.refetch();
      queryClient.invalidateQueries({ queryKey: ['public-settings'] });
    } catch (err: any) {
      setSaveError(err.message || 'Gagal menyimpan pengaturan.');
    } finally {
      setSaving(false);
    }
  };

  if (settingsQuery.isLoading) {
    return (
      <div className="p-8 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 text-center">
        <p className="font-heading font-bold uppercase text-xl">Memuat pengaturan sistem...</p>
      </div>
    );
  }

  const inputClass =
    'w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-white dark:bg-[#0c1b12] border border-pine/20 dark:border-white/10 text-sm focus:outline-none focus:border-pine dark:focus:border-amber';
  const textareaClass =
    'w-full px-3.5 py-2.5 rounded-lg bg-white dark:bg-[#0c1b12] border border-pine/20 dark:border-white/10 text-xs sm:text-sm leading-relaxed focus:outline-none focus:border-pine dark:focus:border-amber';
  const labelClass =
    'block text-[11px] font-bold uppercase tracking-wider text-pine/70 dark:text-offwhite/65 mb-1.5';

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-heading font-extrabold uppercase text-4xl tracking-tight">
            Pengaturan usaha &amp; template WhatsApp
          </h1>
          <p className="text-xs sm:text-sm text-pine/75 dark:text-offwhite/70 mt-0.5">
            Konfigurasi kop invoice, rekening pembayaran, persentase denda, dan pesan WhatsApp
            otomatis.
          </p>
        </div>

        {canUpdateSettings && (
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] px-5 py-2 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 self-start sm:self-auto hover:opacity-95 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan pengaturan'}</span>
          </button>
        )}
      </div>

      {savedNotice && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-brandgreen/15 text-brandgreen dark:bg-emerald-500/15 dark:text-emerald-300 border border-brandgreen/30 dark:border-emerald-400/30 text-xs sm:text-sm font-bold flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Seluruh pengaturan usaha dan template pesan berhasil disimpan.</span>
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-brandred/15 text-brandred dark:bg-red-500/15 dark:text-red-300 border border-brandred/30 dark:border-red-400/30 text-xs sm:text-sm font-bold"
        >
          {saveError}
        </div>
      )}

      {/* 4 Sub-Menu Tab Pengaturan */}
      <div
        role="tablist"
        aria-label="Kategori Pengaturan"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5"
      >
        {SETTINGS_TABS.map((tab, idx) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleTabChange(tab.key)}
              className={`min-h-[56px] p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 ${
                isActive
                  ? 'bg-pine text-offwhite dark:bg-amber dark:text-pine border-pine dark:border-amber shadow-sm'
                  : 'bg-offwhite-card dark:bg-[#12261b] text-pine dark:text-offwhite border-pine/15 dark:border-white/10 hover:border-pine/40 dark:hover:border-amber/50'
              }`}
            >
              <span
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                  isActive
                    ? 'bg-offwhite/15 dark:bg-pine/15 text-amber dark:text-pine'
                    : 'bg-amber/20 text-pine dark:text-amber'
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={`block text-[10px] font-extrabold uppercase tracking-wider ${
                    isActive ? 'opacity-80' : 'text-pine/55 dark:text-offwhite/55'
                  }`}
                >
                  Menu {idx + 1}
                </span>
                <span className="block text-xs sm:text-sm font-bold leading-snug mt-0.5">
                  {tab.label}
                </span>
                <span
                  className={`block text-[11px] leading-snug mt-0.5 ${
                    isActive ? 'opacity-85' : 'text-pine/65 dark:text-offwhite/60'
                  }`}
                >
                  {tab.shortDesc}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* 1. Identitas Usaha, Logo, Tab Browser & Footer */}
      {activeTab === 'identitas' && (
        <section
          role="tabpanel"
          className="p-5 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 space-y-4"
        >
          <div className="flex items-center gap-2.5 pb-3 border-b border-pine/10 dark:border-white/10">
            <span className="w-8 h-8 rounded-lg bg-amber/20 text-pine dark:text-amber flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-heading font-bold uppercase text-2xl leading-none">
                Identitas usaha, logo, tab browser &amp; footer
              </h2>
              <p className="text-xs text-pine/65 dark:text-offwhite/60 mt-1">
                Mengatur logo &amp; favicon tab browser, teks navbar, kop invoice, dan informasi footer.
              </p>
            </div>
          </div>

          {/* Upload Logo Usaha (Navbar, Footer, & Favicon Tab Browser) */}
          <div className="p-3.5 rounded-lg bg-white/60 dark:bg-[#0c1b12] border border-pine/20 dark:border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-pine/80 dark:text-amber">
                Logo Usaha &amp; Ikon Tab Browser (Favicon)
              </span>
              {form.logo_image_url && canUpdateSettings && (
                <button
                  type="button"
                  onClick={() => handleChange('logo_image_url', '')}
                  className="px-2.5 py-1 rounded border border-brandred/50 text-brandred dark:text-red-300 text-[11px] font-bold hover:bg-brandred/10"
                >
                  Pakai Logo Default
                </button>
              )}
            </div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
              <img
                src={form.logo_image_url || '/logo-forest-adventure.png'}
                alt="Pratinjau logo usaha"
                className="w-16 h-16 rounded-full object-cover ring-2 ring-amber/70 bg-offwhite shrink-0"
              />
              <div className="flex-1 min-w-0 w-full space-y-1.5">
                <input
                  ref={logoInputRef}
                  id="set-logo-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={!canUpdateSettings || uploadingLogo}
                  onChange={handleLogoUpload}
                  className="block w-full text-xs text-pine/80 dark:text-offwhite/80 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-pine file:text-offwhite dark:file:bg-amber dark:file:text-pine hover:file:opacity-90 disabled:opacity-50"
                />
                <p className="text-[11px] text-pine/65 dark:text-offwhite/60">
                  {uploadingLogo
                    ? 'Mengompresi gambar logo...'
                    : 'Format PNG/JPG/WebP (disarankan rasio 1:1). Otomatis tampil di navbar, footer, dan tab browser.'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="set-nama-usaha" className={labelClass}>
                Nama usaha (Navbar, Footer, Invoice)
              </label>
              <input
                id="set-nama-usaha"
                type="text"
                value={form.nama_usaha || ''}
                onChange={(e) => handleChange('nama_usaha', e.target.value)}
                placeholder="Forest Adventure"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="set-tagline-usaha" className={labelClass}>
                Tagline di bawah logo (Navbar)
              </label>
              <input
                id="set-tagline-usaha"
                type="text"
                value={form.tagline_usaha || ''}
                onChange={(e) => handleChange('tagline_usaha', e.target.value)}
                placeholder="Est. 2021 · Outdoor Gear"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="set-judul-tab" className={labelClass}>
                Judul tab browser
              </label>
              <input
                id="set-judul-tab"
                type="text"
                value={form.judul_tab_browser || ''}
                onChange={(e) => handleChange('judul_tab_browser', e.target.value)}
                placeholder="Forest Adventure | Sewa & Jual Beli Alat Camping"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="set-subjudul-footer" className={labelClass}>
                Subjudul footer
              </label>
              <input
                id="set-subjudul-footer"
                type="text"
                value={form.subjudul_footer || ''}
                onChange={(e) => handleChange('subjudul_footer', e.target.value)}
                placeholder="Sewa & Jual Beli Alat Camping"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="set-logo-teks" className={labelClass}>
                Teks logo kop invoice
              </label>
              <input
                id="set-logo-teks"
                type="text"
                value={form.logo_teks || ''}
                onChange={(e) => handleChange('logo_teks', e.target.value)}
                className={`${inputClass} font-bold`}
              />
            </div>
            <div>
              <label htmlFor="set-kontak-wa" className={labelClass}>
                Nomor WhatsApp toko
              </label>
              <input
                id="set-kontak-wa"
                type="text"
                value={form.kontak_wa || ''}
                onChange={(e) => handleChange('kontak_wa', e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="set-jam-operasional" className={labelClass}>
                Jam operasional (Footer)
              </label>
              <input
                id="set-jam-operasional"
                type="text"
                value={form.jam_operasional || ''}
                onChange={(e) => handleChange('jam_operasional', e.target.value)}
                placeholder="Setiap hari, 08.00 - 21.00 WIB"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="set-email-usaha" className={labelClass}>
                Email usaha
              </label>
              <input
                id="set-email-usaha"
                type="email"
                value={form.email_usaha || ''}
                onChange={(e) => handleChange('email_usaha', e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="set-link-maps" className={labelClass}>
                Link peta lokasi (Google Maps)
              </label>
              <input
                id="set-link-maps"
                type="text"
                value={form.link_google_maps || ''}
                onChange={(e) => handleChange('link_google_maps', e.target.value)}
                placeholder="https://maps.app.goo.gl/..."
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="set-instagram" className={labelClass}>
                Instagram resmi (@username atau URL)
              </label>
              <input
                id="set-instagram"
                type="text"
                value={form.instagram_url || ''}
                onChange={(e) => handleChange('instagram_url', e.target.value)}
                placeholder="@forestadventure.id"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="set-alamat-usaha" className={labelClass}>
              Alamat lengkap basecamp
            </label>
            <input
              id="set-alamat-usaha"
              type="text"
              value={form.alamat_usaha || ''}
              onChange={(e) => handleChange('alamat_usaha', e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="set-kebijakan-privasi" className={labelClass}>
              Teks kebijakan privasi (tampil di modal footer)
            </label>
            <textarea
              id="set-kebijakan-privasi"
              rows={3}
              value={form.kebijakan_privasi || ''}
              onChange={(e) => handleChange('kebijakan_privasi', e.target.value)}
              placeholder="Kosongkan untuk memakai teks kebijakan privasi standar Forest Adventure..."
              className={textareaClass}
            />
          </div>
          {canUpdateSettings && (
            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-5 py-2 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-95 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Menyimpan...' : 'Simpan pengaturan'}</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* 2. Aturan Biaya, Rekening, & Syarat Sewa */}
      {activeTab === 'aturan' && (
        <section
          role="tabpanel"
          className="p-5 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 space-y-4"
        >
          <div className="flex items-center gap-2.5 pb-3 border-b border-pine/10 dark:border-white/10">
            <span className="w-8 h-8 rounded-lg bg-amber/20 text-pine dark:text-amber flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-heading font-bold uppercase text-2xl leading-none">
                Aturan biaya, rekening, &amp; syarat sewa
              </h2>
              <p className="text-xs text-pine/65 dark:text-offwhite/60 mt-1">
                Persentase denda otomatis, kode dokumen, dan syarat penyewaan.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="set-denda" className={labelClass}>
                Denda / hari (%)
              </label>
              <input
                id="set-denda"
                type="number"
                min={0}
                max={200}
                value={form.persentase_denda || '50'}
                onChange={(e) => handleChange('persentase_denda', e.target.value)}
                className={`${inputClass} font-bold tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="set-prefix-pesanan" className={labelClass}>
                Prefix pesanan
              </label>
              <input
                id="set-prefix-pesanan"
                type="text"
                value={form.prefix_pesanan || 'ATC'}
                onChange={(e) => handleChange('prefix_pesanan', e.target.value.toUpperCase())}
                className={`${inputClass} font-bold uppercase`}
              />
            </div>
            <div>
              <label htmlFor="set-prefix-invoice" className={labelClass}>
                Prefix invoice
              </label>
              <input
                id="set-prefix-invoice"
                type="text"
                value={form.prefix_invoice || 'INV'}
                onChange={(e) => handleChange('prefix_invoice', e.target.value.toUpperCase())}
                className={`${inputClass} font-bold uppercase`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="set-info-rekening" className={labelClass}>
              Informasi rekening &amp; cara bayar (tampil di invoice)
            </label>
            <input
              id="set-info-rekening"
              type="text"
              value={form.info_rekening || ''}
              onChange={(e) => handleChange('info_rekening', e.target.value)}
              className={inputClass}
            />
          </div>

          {/* Upload Gambar QRIS Pembayaran */}
          <div className="p-3.5 rounded-lg bg-white/60 dark:bg-[#0c1b12] border border-pine/20 dark:border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-pine/80 dark:text-amber flex items-center gap-1.5">
                <QrCode className="w-4 h-4" />
                Gambar QRIS Pembayaran (Tampil saat Checkout)
              </span>
              {form.qris_image_url && (
                <button
                  type="button"
                  onClick={() => handleChange('qris_image_url', '')}
                  className="px-2.5 py-1 rounded border border-brandred/50 text-brandred dark:text-red-300 text-[11px] font-bold hover:bg-brandred/10"
                >
                  Hapus QRIS
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-start gap-3.5">
              <div className="w-28 h-28 rounded-lg border border-pine/20 dark:border-white/15 bg-white flex items-center justify-center overflow-hidden shrink-0">
                {form.qris_image_url ? (
                  <img
                    src={form.qris_image_url}
                    alt="Pratinjau QRIS Pembayaran"
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <div className="text-center text-pine/40 p-2">
                    <QrCode className="w-8 h-8 mx-auto" />
                    <span className="text-[10px] font-bold block mt-1">Default QR</span>
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0 w-full space-y-2">
                <input
                  ref={qrisInputRef}
                  id="set-qris-file"
                  type="file"
                  accept="image/*"
                  onChange={handleQrisUpload}
                  className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-bold file:bg-pine file:text-offwhite dark:file:bg-amber dark:file:text-pine hover:file:opacity-90 cursor-pointer p-1.5 rounded bg-white dark:bg-[#12261b] border border-pine/25 dark:border-white/15"
                />
                {uploadingQris && (
                  <p className="text-[11px] font-semibold text-amber">Mengompresi gambar QRIS...</p>
                )}
                {form.qris_image_url && form.qris_image_url.startsWith('data:') && (
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    QRIS siap disimpan ({formatFileSize(estimateDataUrlBytes(form.qris_image_url))}) · Klik "Simpan pengaturan" di kanan atas.
                  </p>
                )}
                <div>
                  <label htmlFor="set-qris-nmid" className={labelClass}>
                    NMID / Keterangan Merchant QRIS (opsional)
                  </label>
                  <input
                    id="set-qris-nmid"
                    type="text"
                    value={form.qris_nmid || ''}
                    onChange={(e) => handleChange('qris_nmid', e.target.value)}
                    placeholder="Contoh: NMID: ID1026000048291"
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="set-syarat-sewa" className={labelClass}>
              Syarat &amp; ketentuan sewa (tampil di modal S&amp;K &amp; invoice)
            </label>
            <RichTextEditor
              id="set-syarat-sewa"
              value={form.syarat_sewa || ''}
              onChange={(html) => handleChange('syarat_sewa', normalizeAndSanitizeRichText(html))}
              disabled={!canUpdateSettings}
              placeholder="Ketik syarat & ketentuan penyewaan seperti di Google Docs..."
            />
          </div>
          {canUpdateSettings && (
            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-5 py-2 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-95 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Menyimpan...' : 'Simpan pengaturan'}</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* 3. Panduan Cara Sewa (Halaman Beranda) */}
      {activeTab === 'cara-sewa' && (
        <section
          role="tabpanel"
          className="p-5 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 space-y-4"
        >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-pine/10 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-amber/20 text-pine dark:text-amber flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-heading font-bold uppercase text-2xl leading-none">
                Panduan cara sewa (halaman beranda)
              </h2>
              <p className="text-xs text-pine/65 dark:text-offwhite/60 mt-1">
                Ubah judul dan kartu langkah cara sewa yang tampil di bagian bawah halaman Beranda.
              </p>
            </div>
          </div>

          {canUpdateSettings && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetHowToRent}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-pine/25 dark:border-white/20 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-pine/5 dark:hover:bg-white/10"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset default</span>
              </button>
              <button
                type="button"
                disabled={howToRentSteps.length >= 8}
                onClick={handleAddStep}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah langkah</span>
              </button>
            </div>
          )}
        </div>

        <div>
          <label htmlFor="set-cara-sewa-judul" className={labelClass}>
            Judul bagian cara sewa
          </label>
          <input
            id="set-cara-sewa-judul"
            type="text"
            disabled={!canUpdateSettings}
            value={form.cara_sewa_judul ?? ''}
            onChange={(e) => handleChange('cara_sewa_judul', e.target.value)}
            placeholder={DEFAULT_HOW_TO_RENT_TITLE}
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {howToRentSteps.map((step, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-lg bg-white/70 dark:bg-[#0c1b12] border border-pine/20 dark:border-white/10 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded bg-amber/20 text-pine dark:text-amber text-[11px] font-extrabold uppercase tracking-wider">
                  Langkah {idx + 1}
                </span>
                {canUpdateSettings && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveStep(idx, -1)}
                      title="Pindah ke atas"
                      className="w-7 h-7 rounded border border-pine/20 dark:border-white/15 flex items-center justify-center disabled:opacity-30 hover:bg-pine/10 dark:hover:bg-white/10"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === howToRentSteps.length - 1}
                      onClick={() => handleMoveStep(idx, 1)}
                      title="Pindah ke bawah"
                      className="w-7 h-7 rounded border border-pine/20 dark:border-white/15 flex items-center justify-center disabled:opacity-30 hover:bg-pine/10 dark:hover:bg-white/10"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={howToRentSteps.length <= 1}
                      onClick={() => handleRemoveStep(idx)}
                      title="Hapus langkah"
                      className="w-7 h-7 rounded border border-brandred/40 text-brandred dark:text-red-300 flex items-center justify-center disabled:opacity-30 hover:bg-brandred/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor={`set-step-judul-${idx}`} className={labelClass}>
                  Judul kartu
                </label>
                <input
                  id={`set-step-judul-${idx}`}
                  type="text"
                  disabled={!canUpdateSettings}
                  value={step.judul}
                  onChange={(e) => handleStepFieldChange(idx, 'judul', e.target.value)}
                  placeholder="Contoh: Pilih tanggal & perlengkapan"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor={`set-step-desc-${idx}`} className={labelClass}>
                  Deskripsi langkah
                </label>
                <textarea
                  id={`set-step-desc-${idx}`}
                  rows={3}
                  disabled={!canUpdateSettings}
                  value={step.deskripsi}
                  onChange={(e) => handleStepFieldChange(idx, 'deskripsi', e.target.value)}
                  placeholder="Jelaskan langkah penyewaan di sini..."
                  className={textareaClass}
                />
              </div>
            </div>
          ))}
        </div>
          {canUpdateSettings && (
            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-5 py-2 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-95 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Menyimpan...' : 'Simpan pengaturan'}</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* 4. Template Pesan WhatsApp */}
      {activeTab === 'whatsapp' && (
        <section
          role="tabpanel"
          className="p-5 rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 space-y-4"
        >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-pine/10 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-amber/20 text-pine dark:text-amber flex items-center justify-center shrink-0">
              <MessageSquare className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-heading font-bold uppercase text-2xl leading-none">
                Template pesan WhatsApp
              </h2>
              <p className="text-xs text-pine/65 dark:text-offwhite/60 mt-1">
                Digunakan saat menekan tombol "Balas via WhatsApp" pada halaman detail pesanan.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase text-pine/65 dark:text-offwhite/60 mr-1">
              Variabel:
            </span>
            {WA_VARIABLES.map((v) => (
              <code
                key={v}
                className="px-2 py-0.5 rounded-md bg-pine/10 dark:bg-white/[0.07] border border-pine/15 dark:border-white/10 text-[11px] font-bold text-pine dark:text-amber"
              >
                {v}
              </code>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-wa-confirm" className={labelClass}>
              Template pesanan dikonfirmasi
            </label>
            <textarea
              id="set-wa-confirm"
              rows={3}
              value={form.wa_template_dikonfirmasi || ''}
              onChange={(e) => handleChange('wa_template_dikonfirmasi', e.target.value)}
              className={textareaClass}
            />
          </div>

          <div>
            <label htmlFor="set-wa-reject" className={labelClass}>
              Template pesanan ditolak
            </label>
            <textarea
              id="set-wa-reject"
              rows={3}
              value={form.wa_template_ditolak || ''}
              onChange={(e) => handleChange('wa_template_ditolak', e.target.value)}
              className={textareaClass}
            />
          </div>

          <div>
            <label htmlFor="set-wa-pickup" className={labelClass}>
              Template pengingat pengambilan (H-1)
            </label>
            <textarea
              id="set-wa-pickup"
              rows={3}
              value={form.wa_template_pengingat_ambil || ''}
              onChange={(e) => handleChange('wa_template_pengingat_ambil', e.target.value)}
              className={textareaClass}
            />
          </div>

          <div>
            <label htmlFor="set-wa-return" className={labelClass}>
              Template pengingat pengembalian
            </label>
            <textarea
              id="set-wa-return"
              rows={3}
              value={form.wa_template_pengingat_kembali || ''}
              onChange={(e) => handleChange('wa_template_pengingat_kembali', e.target.value)}
              className={textareaClass}
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="set-wa-invoice" className={labelClass}>
              Template pengiriman tagihan invoice
            </label>
            <textarea
              id="set-wa-invoice"
              rows={2}
              value={form.wa_template_invoice || ''}
              onChange={(e) => handleChange('wa_template_invoice', e.target.value)}
              className={textareaClass}
            />
          </div>
        </div>

        {canUpdateSettings && (
          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-5 py-2 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-95 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan pengaturan'}</span>
            </button>
          </div>
        )}
        </section>
      )}
    </form>
  );
}
