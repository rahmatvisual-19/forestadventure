import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Clock, MapPin, MessageCircle, ShoppingBag, ShieldCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Breadcrumb, BreadcrumbItem, FloatingWhatsApp } from './ui';
import { SmartAssistantWidget } from './SmartAssistantWidget';
import { JAMINAN_OPTIONS, MetodePenerimaan, useCart } from '../lib/cart';
import { useTheme } from '../lib/theme';
import { apiFetch } from '../lib/api';
import {
  formatRupiah,
  formatTanggalIndo,
  getPaymentStatusBadgeClass,
  getPaymentStatusLabel,
  normalizeWhatsAppNumber,
} from '../lib/format';
import { readAndCompressImageFile } from '../lib/image';
import { readFastCache, writeFastCache } from '../lib/fastCache';
import { DEFAULT_TERMS_HTML, normalizeAndSanitizeRichText } from '../lib/richText';
import { CatalogItemDTO } from '../../shared/types';
import {
  calculateTieredItemRentalCost,
  calculateTieredItemSavings,
} from '../../shared/businessRules';

// Generator CRC16-CCITT & Matriks QR ISO-18004 untuk QRIS dinamis yang dapat dipindai
function crc16Ccitt(str: string): string {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function buildQrisPayload(amount: number): string {
  const nominal = Math.max(0, Math.round(amount)).toString();
  const tag26 =
    '0014ID.CO.QRIS.WWW' + '0118936005030000087914' + '0215ID1026000048291' + '0303UMI';
  const body =
    '000201' +
    '010212' +
    `26${String(tag26.length).padStart(2, '0')}${tag26}` +
    '52047999' +
    '5303360' +
    `54${String(nominal.length).padStart(2, '0')}${nominal}` +
    '5802ID' +
    '5919ADVENTURE TIME CAMP' +
    '6009KOTA BATU' +
    '6304';
  return `${body}${crc16Ccitt(body)}`;
}

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsEcBytes(data: number[], ecCount: number): number[] {
  let gen = [1];
  for (let i = 0; i < ecCount; i++) {
    const next = new Array(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], GF_EXP[i]);
    }
    gen = next;
  }
  const buf = [...data, ...new Array(ecCount).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const coef = buf[i];
    if (coef !== 0) {
      for (let j = 1; j < gen.length; j++) {
        buf[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return buf.slice(data.length);
}

function encodeQrMatrix(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text));
  const useV8 = bytes.length > 134;
  const version = useV8 ? 8 : 6;
  const size = 17 + 4 * version;
  const dataCapacity = useV8 ? 194 : 136;
  const blockDataSize = useV8 ? 97 : 68;
  const ecPerBlock = useV8 ? 24 : 18;
  const alignCenters = useV8 ? [6, 24, 42] : [6, 34];

  // Encode bits (Byte mode 0100 + 8-bit count)
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const maxDataBits = dataCapacity * 8;
  for (let i = 0; i < 4 && bits.length < maxDataBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
    dataCodewords.push(val);
  }
  let padIdx = 0;
  while (dataCodewords.length < dataCapacity) {
    dataCodewords.push(padIdx % 2 === 0 ? 0xec : 0x11);
    padIdx++;
  }

  const block0 = dataCodewords.slice(0, blockDataSize);
  const block1 = dataCodewords.slice(blockDataSize);
  const ec0 = rsEcBytes(block0, ecPerBlock);
  const ec1 = rsEcBytes(block1, ecPerBlock);

  const interleaved: number[] = [];
  for (let i = 0; i < blockDataSize; i++) {
    interleaved.push(block0[i], block1[i]);
  }
  for (let i = 0; i < ecPerBlock; i++) {
    interleaved.push(ec0[i], ec1[i]);
  }

  const allBits: number[] = [];
  for (const cw of interleaved) {
    for (let b = 7; b >= 0; b--) allBits.push((cw >> b) & 1);
  }
  while (allBits.length < (useV8 ? 1936 : 1383)) allBits.push(0);

  const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFixed = (r: number, c: number, dark: boolean) => {
    modules[r][c] = dark;
    reserved[r][c] = true;
  };

  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFixed(r, c, inOuter && (onBorder || inCore));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (const ar of alignCenters) {
    for (const ac of alignCenters) {
      if (reserved[ar][ac]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFixed(ar + dr, ac + dc, dark);
        }
      }
    }
  }

  for (let i = 8; i < size - 8; i++) {
    if (!reserved[6][i]) setFixed(6, i, i % 2 === 0);
    if (!reserved[i][6]) setFixed(i, 6, i % 2 === 0);
  }
  setFixed(size - 8, 8, true);

  // Reserve Format Info & optional Version Info
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = size - 8; i < size; i++) reserved[8][i] = true;
  for (let i = size - 7; i < size; i++) reserved[i][8] = true;

  if (version >= 7) {
    let rem = version << 12;
    for (let bit = 17; bit >= 12; bit--) {
      if ((rem >> bit) & 1) rem ^= 0x1f25 << (bit - 12);
    }
    const verBits = (version << 12) | rem;
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        const bit = Boolean((verBits >> (i * 3 + j)) & 1);
        setFixed(i, size - 11 + j, bit);
        setFixed(size - 11 + j, i, bit);
      }
    }
  }

  // Place data bits in zigzag
  let bitIdx = 0;
  let goingUp = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = goingUp ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!reserved[r][c]) {
          modules[r][c] = bitIdx < allBits.length ? allBits[bitIdx++] === 1 : false;
        }
      }
    }
    goingUp = !goingUp;
  }

  // Pilih mask terbaik (0..7)
  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestGrid = modules;

  const isMasked = (m: number, r: number, c: number) => {
    switch (m) {
      case 0:
        return (r + c) % 2 === 0;
      case 1:
        return r % 2 === 0;
      case 2:
        return c % 3 === 0;
      case 3:
        return (r + c) % 3 === 0;
      case 4:
        return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5:
        return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6:
        return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default:
        return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  };

  for (let mask = 0; mask < 8; mask++) {
    const grid = modules.map((row, r) =>
      row.map((val, c) => (!reserved[r][c] && isMasked(mask, r, c) ? !val : val))
    );
    const fmtData = (0b01 << 3) | mask;
    let rem = fmtData << 10;
    for (let b = 14; b >= 10; b--) {
      if ((rem >> b) & 1) rem ^= 0x537 << (b - 10);
    }
    const fmt = ((fmtData << 10) | rem) ^ 0x5412;
    const fBit = (idx: number) => Boolean((fmt >> idx) & 1);
    const tlCoords: [number, number][] = [
      [0, 8],
      [1, 8],
      [2, 8],
      [3, 8],
      [4, 8],
      [5, 8],
      [7, 8],
      [8, 8],
      [8, 7],
      [8, 5],
      [8, 4],
      [8, 3],
      [8, 2],
      [8, 1],
      [8, 0],
    ];
    for (let i = 0; i < 15; i++) {
      const [r, c] = tlCoords[i];
      grid[r][c] = fBit(i);
    }
    for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = fBit(i);
    for (let i = 8; i < 15; i++) grid[size - 15 + i][8] = fBit(i);

    let penalty = 0;
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (grid[r][c] === grid[r][c - 1]) run++;
        else {
          if (run >= 5) penalty += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) penalty += 3 + (run - 5);
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (grid[r][c] === grid[r - 1][c]) run++;
        else {
          if (run >= 5) penalty += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) penalty += 3 + (run - 5);
    }
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = grid[r][c];
        if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
          penalty += 3;
        }
      }
    }
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestGrid = grid;
    }
  }
  void bestMask;
  return bestGrid;
}

function QrisSvgCode({ payload }: { payload: string }) {
  const matrix = useMemo(() => encodeQrMatrix(payload), [payload]);
  const size = matrix.length;
  const viewSize = size + 8;

  return (
    <svg
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      role="img"
      aria-label="QR Code QRIS pembayaran Adventure Time Camp"
      className="w-48 h-48 sm:w-52 sm:h-52 mx-auto block"
      shapeRendering="crispEdges"
    >
      <rect width={viewSize} height={viewSize} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <rect key={`${r}-${c}`} x={c + 4} y={r + 4} width={1} height={1} fill="#111111" />
          ) : null
        )
      )}
    </svg>
  );
}

const checkoutFormSchema = z
  .object({
    nama: z.string().trim().min(2, 'Masukkan nama lengkap minimal 2 huruf.'),
    whatsapp: z
      .string()
      .trim()
      .refine((val) => val.replace(/\D/g, '').length >= 9, {
        message: 'Masukkan nomor WhatsApp aktif minimal 9 digit angka.',
      }),
    metode_penerimaan: z.enum(['AMBIL_DI_TOKO', 'ANTAR_KE_LOKASI']),
    opsi_pembayaran: z.enum(['LUNAS', 'DP']),
    alamat_pengantaran: z.string().trim().optional().default(''),
    bukti_pembayaran: z
      .string()
      .min(10, 'Unggah foto atau tangkapan layar bukti pembayaran QRIS Anda.'),
    catatan: z.string().optional(),
  })
  .superRefine((vals, ctx) => {
    if (
      vals.metode_penerimaan === 'ANTAR_KE_LOKASI' &&
      (vals.alamat_pengantaran || '').trim().length < 5
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['alamat_pengantaran'],
        message: 'Masukkan alamat tujuan pengantaran minimal 5 karakter.',
      });
    }
  });

type CheckoutFormValues = z.infer<typeof checkoutFormSchema>;

export function CustomerShell({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { mode, cycleMode } = useTheme();
  const {
    today,
    tanggalAmbil,
    tanggalKembali,
    durasiHari,
    handleTanggalAmbilChange,
    handleDurasiChange,
    persentaseDeposit,
    cart,
    totalCartItems,
    subtotalSewa,
    totalHematDiskon,
    depositNominal,
    totalBayarSaatAmbil,
    jenisJaminan,
    setJenisJaminan,
    metodePenerimaan,
    setMetodePenerimaan,
    alamatPengantaran,
    setAlamatPengantaran,
    updateCartQty,
    setCartItemQty,
    removeCartItem,
    syncCartStock,
    clearCart,
    isCartOpen,
    setIsCartOpen,
    isCheckoutOpen,
    setIsCheckoutOpen,
    createdOrderSuccess,
    setCreatedOrderSuccess,
  } = useCart();

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isTermsModalOpen, setIsTermsModalOpen] = useState(false);
  const [isPrivacyModalOpen, setIsPrivacyModalOpen] = useState(false);
  const [isTermsChecked, setIsTermsChecked] = useState(false);
  const [isTermsAgreed, setIsTermsAgreed] = useState(false);
  const [cartValidationError, setCartValidationError] = useState<string | null>(null);
  const [checkoutServerError, setCheckoutServerError] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);

  const catalogDrawerQuery = useQuery({
    queryKey: ['catalog', tanggalAmbil, tanggalKembali],
    queryFn: () =>
      apiFetch<{
        tanggal_ambil: string;
        tanggal_kembali: string;
        durasi_hari: number;
        persentase_deposit: number;
        items: CatalogItemDTO[];
      }>(`/api/catalog?tanggal_ambil=${tanggalAmbil}&tanggal_kembali=${tanggalKembali}`),
    enabled: cart.length > 0 || isCartOpen,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (catalogDrawerQuery.data?.items) {
      syncCartStock(catalogDrawerQuery.data.items);
    }
  }, [catalogDrawerQuery.data?.items, syncCartStock]);

  const publicSettingsQuery = useQuery({
    queryKey: ['public-settings'],
    queryFn: async () => {
      const data = await apiFetch<{
        nama_usaha: string;
        alamat_usaha?: string;
        logo_image_url?: string;
        tagline_usaha?: string;
        judul_tab_browser?: string;
        subjudul_footer?: string;
        jam_operasional?: string;
        link_google_maps?: string;
        instagram_url?: string;
        kebijakan_privasi?: string;
        info_rekening: string;
        qris_image_url?: string;
        qris_nmid?: string;
        kontak_wa: string;
        syarat_sewa: string;
        cara_sewa_judul?: string;
        cara_sewa_steps?: string;
      }>('/api/public/settings');
      writeFastCache('public-settings', data);
      return data;
    },
    initialData: () => readFastCache('public-settings'),
    staleTime: 60_000,
  });

  const brandName = (publicSettingsQuery.data?.nama_usaha || '').trim() || 'Forest Adventure';
  const brandLogoUrl =
    (publicSettingsQuery.data?.logo_image_url || '').trim() || '/logo-forest-adventure.png';
  const brandTagline =
    (publicSettingsQuery.data?.tagline_usaha || '').trim() || 'Est. 2021 · Outdoor Gear';
  const footerSubtitle =
    (publicSettingsQuery.data?.subjudul_footer || '').trim() || 'Sewa & Jual Beli Alat Camping';
  const browserTabTitle =
    (publicSettingsQuery.data?.judul_tab_browser || '').trim() ||
    `${brandName} | Sewa & Jual Beli Alat Camping`;

  // Sinkronkan judul tab browser & favicon dengan pengaturan admin
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = browserTabTitle;
    const iconLinks = document.querySelectorAll<HTMLLinkElement>(
      "link[rel='icon'], link[rel='apple-touch-icon']"
    );
    iconLinks.forEach((linkEl) => {
      if (linkEl.getAttribute('href') !== brandLogoUrl) {
        linkEl.setAttribute('href', brandLogoUrl);
      }
    });
  }, [browserTabTitle, brandLogoUrl]);

  const isFirstRouteMountRef = useRef(true);

  // Tutup menu mobile saat pindah route tanpa memicu forced reflow scrollTo pada initial mount
  useEffect(() => {
    setIsMobileMenuOpen(false);
    if (location.hash) {
      const id = location.hash.replace('#', '');
      const timer = window.setTimeout(() => {
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }, 80);
      isFirstRouteMountRef.current = false;
      return () => window.clearTimeout(timer);
    }
    if (isFirstRouteMountRef.current) {
      isFirstRouteMountRef.current = false;
      return;
    }
    if (window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isCheckoutOpen) setIsCheckoutOpen(false);
        else if (isTermsModalOpen) setIsTermsModalOpen(false);
        else if (isPrivacyModalOpen) setIsPrivacyModalOpen(false);
        else if (isCartOpen) setIsCartOpen(false);
        else if (isMobileMenuOpen) setIsMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isCartOpen,
    isTermsModalOpen,
    isPrivacyModalOpen,
    isCheckoutOpen,
    isMobileMenuOpen,
    setIsCartOpen,
    setIsCheckoutOpen,
  ]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset: resetForm,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutFormSchema),
    defaultValues: {
      nama: '',
      whatsapp: '',
      metode_penerimaan: 'AMBIL_DI_TOKO',
      opsi_pembayaran: 'LUNAS',
      alamat_pengantaran: '',
      bukti_pembayaran: '',
      catatan: '',
    },
  });

  const checkoutMetodePenerimaan = watch('metode_penerimaan');
  const checkoutOpsiPembayaran = watch('opsi_pembayaran');
  const buktiPembayaranPreview = watch('bukti_pembayaran');
  const dpNominal50 = useMemo(
    () =>
      totalBayarSaatAmbil > 0
        ? Math.max(1000, Math.round((totalBayarSaatAmbil * 0.5) / 1000) * 1000)
        : 0,
    [totalBayarSaatAmbil]
  );
  const nominalBayarSekarang =
    checkoutOpsiPembayaran === 'DP' ? dpNominal50 : totalBayarSaatAmbil;
  const sisaPelunasanDp = Math.max(0, totalBayarSaatAmbil - nominalBayarSekarang);
  const qrisPayload = useMemo(
    () => buildQrisPayload(nominalBayarSekarang),
    [nominalBayarSekarang]
  );

  const handleOpenTermsModal = () => {
    setCartValidationError(null);
    if (metodePenerimaan === 'ANTAR_KE_LOKASI' && alamatPengantaran.trim().length < 5) {
      setCartValidationError(
        'Masukkan alamat tujuan pengantaran minimal 5 karakter untuk opsi Antar ke lokasi.'
      );
      const inputEl = document.getElementById('cart-alamat-pengantaran');
      if (inputEl) inputEl.focus();
      return;
    }
    setIsTermsChecked(false);
    setIsTermsAgreed(false);
    setIsTermsModalOpen(true);
  };

  const handleConfirmTermsAndContinue = () => {
    if (!isTermsChecked) return;
    setIsTermsAgreed(true);
    setValue('metode_penerimaan', metodePenerimaan, { shouldValidate: false });
    setValue(
      'alamat_pengantaran',
      metodePenerimaan === 'ANTAR_KE_LOKASI' ? alamatPengantaran.trim() : '',
      { shouldValidate: false }
    );
    setIsTermsModalOpen(false);
    setIsCheckoutOpen(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageUploadError(null);
    setUploadingImage(true);
    try {
      const compressedDataUrl = await readAndCompressImageFile(file);
      setValue('bukti_pembayaran', compressedDataUrl, { shouldValidate: true });
    } catch (err: any) {
      setImageUploadError(err.message || 'Gagal membaca file bukti transaksi QRIS.');
    } finally {
      setUploadingImage(false);
    }
  };

  const storeWaPhone = normalizeWhatsAppNumber(publicSettingsQuery.data?.kontak_wa || '');
  const buildOrderConfirmWaUrl = (orderObj: any) => {
    if (!orderObj || !storeWaPhone) return '';
    const inv = orderObj?.invoices?.[0] || null;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const invoiceUrl = inv
      ? `${origin}/invoice/${encodeURIComponent(inv.nomor)}?token=${encodeURIComponent(
          inv.token_publik
        )}`
      : '';
    const storeName = publicSettingsQuery.data?.nama_usaha || 'Forest Adventure';
    const itemsSummary = Array.isArray(orderObj.order_items)
      ? orderObj.order_items
          .map((oi: any) => `- ${oi.item?.nama || oi.nama || 'Alat'} (${oi.qty} unit)`)
          .join('\n')
      : '';
    const lines = [
      `Halo Admin *${storeName}*, saya baru saja membuat pesanan sewa dan mengunggah bukti pembayaran QRIS.`,
      '',
      `Kode Pesanan: *${orderObj.kode}*`,
      inv ? `Nomor Invoice: *${inv.nomor}*` : '',
      `Nama Penyewa: ${orderObj.customer?.nama || '-'}`,
      `WhatsApp: ${orderObj.customer?.whatsapp || '-'}`,
      `Jadwal Sewa: ${formatTanggalIndo(orderObj.tanggal_ambil)} s/d ${formatTanggalIndo(
        orderObj.tanggal_kembali
      )} (${orderObj.durasi_hari} hari)`,
      `Metode: ${
        orderObj.metode_penerimaan === 'ANTAR_KE_LOKASI'
          ? `Antar ke Lokasi (${orderObj.alamat_pengantaran || '-'})`
          : 'Ambil di Toko (Basecamp)'
      }`,
      inv ? `Total Biaya Sewa: *${formatRupiah(inv.total)}*` : '',
      orderObj.opsi_pembayaran === 'DP' && inv
        ? `Pembayaran: *DP 50% (${formatRupiah(inv.total_dibayar)})* · Sisa Pelunasan: *${formatRupiah(inv.sisa_tagihan)}*`
        : inv
          ? `Pembayaran: *Lunas 100% (${formatRupiah(inv.total_dibayar)})*`
          : '',
      itemsSummary ? `\nRincian Alat:\n${itemsSummary}` : '',
      invoiceUrl ? `\nLink Invoice Online:\n${invoiceUrl}` : '',
      '',
      'Mohon dibantu verifikasi dan konfirmasinya ya Admin. Terima kasih.',
    ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''));
    return `https://wa.me/${storeWaPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  const onSubmitCheckout = async (values: CheckoutFormValues) => {
    setCheckoutServerError(null);
    if (!isTermsAgreed) {
      setCheckoutServerError(
        'Silakan setujui Syarat dan Ketentuan penyewaan terlebih dahulu melalui halaman keranjang.'
      );
      return;
    }
    try {
      const cleanedAlamat =
        values.metode_penerimaan === 'ANTAR_KE_LOKASI'
          ? (values.alamat_pengantaran || '').trim()
          : '';
      const res = await apiFetch<{ order: any }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          nama: values.nama,
          whatsapp: values.whatsapp,
          tanggal_ambil: tanggalAmbil,
          tanggal_kembali: tanggalKembali,
          metode_penerimaan: values.metode_penerimaan,
          alamat_pengantaran: cleanedAlamat,
          jenis_jaminan: jenisJaminan,
          opsi_pembayaran: values.opsi_pembayaran,
          bukti_pembayaran: values.bukti_pembayaran,
          setuju_sk: true,
          catatan: values.catatan || '',
          items: cart.map((c) => ({ item_id: c.item_id, qty: c.qty, nama: c.nama })),
        }),
      });
      setCreatedOrderSuccess(res.order);
      clearCart();
      setIsTermsAgreed(false);
      setIsTermsChecked(false);
      setIsCheckoutOpen(false);
      setIsCartOpen(false);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ['catalog'] });

      // Otomatis membuka WhatsApp dengan rincian pesanan & link invoice siap kirim
      const waUrl = buildOrderConfirmWaUrl(res.order);
      if (waUrl) {
        const popup = window.open(waUrl, '_blank', 'noopener,noreferrer');
        if (!popup) {
          window.location.href = waUrl;
        }
      }
    } catch (err: any) {
      setCheckoutServerError(err.message || 'Gagal mengirim pesanan. Periksa kembali stok alat.');
    }
  };

  const createdInvoice = createdOrderSuccess?.invoices?.[0] || null;
  const confirmWaUrl = useMemo(
    () => buildOrderConfirmWaUrl(createdOrderSuccess),
    [createdOrderSuccess, storeWaPhone, publicSettingsQuery.data?.nama_usaha]
  );
  const termsHtml = useMemo(() => {
    const cleaned = normalizeAndSanitizeRichText(publicSettingsQuery.data?.syarat_sewa);
    return cleaned || DEFAULT_TERMS_HTML;
  }, [publicSettingsQuery.data?.syarat_sewa]);

  const directChatWaUrl = useMemo(() => {
    if (!storeWaPhone) return '';
    const storeName = publicSettingsQuery.data?.nama_usaha || 'Forest Adventure';
    return `https://wa.me/${storeWaPhone}?text=${encodeURIComponent(
      `Halo Admin ${storeName}, saya ingin bertanya mengenai sewa atau pembelian alat camping.`
    )}`;
  }, [storeWaPhone, publicSettingsQuery.data?.nama_usaha]);

  const breadcrumbItems = useMemo<BreadcrumbItem[]>(() => {
    const map: Record<string, string> = {
      '/katalog': 'Katalog Sewa',
      '/marketplace': 'Jual Beli',
      '/cek-pesanan': 'Cek Pesanan',
    };
    const currentLabel = map[location.pathname];
    if (!currentLabel) return [];
    return [{ label: 'Beranda', to: '/' }, { label: currentLabel }];
  }, [location.pathname]);

  const isOverlayOpen =
    isCartOpen ||
    isCheckoutOpen ||
    isTermsModalOpen ||
    isPrivacyModalOpen ||
    Boolean(createdOrderSuccess);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden flex flex-col bg-offwhite text-pine dark:bg-pine-dark dark:text-offwhite">
      {/* Skip to content link untuk navigasi keyboard */}
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:px-4 focus:py-2.5 focus:rounded focus:bg-amber focus:text-pine focus:font-bold focus:text-sm focus:shadow-lg"
      >
        Lewati ke konten utama
      </a>

      {/* Header Sticky Responsif */}
      <header className="sticky top-0 z-30 bg-pine text-offwhite border-b border-offwhite/15">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
          <Link to="/" className="flex items-center gap-2.5 min-w-0 group">
            <img
              src={brandLogoUrl}
              alt={`Logo ${brandName}`}
              width={44}
              height={44}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover shrink-0 ring-2 ring-amber/70 bg-offwhite shadow-sm group-hover:scale-105 transition-transform"
            />
            <span className="flex flex-col min-w-0 leading-none">
              <span className="font-heading font-extrabold text-lg sm:text-2xl tracking-tight uppercase text-offwhite truncate">
                {brandName}
              </span>
              <span className="hidden sm:block text-[10px] font-bold tracking-[0.18em] uppercase text-amber/90 mt-0.5 truncate">
                {brandTagline}
              </span>
            </span>
          </Link>

          {/* Navigasi Desktop */}
          <nav
            aria-label="Navigasi Utama"
            className="hidden lg:flex items-center gap-5 text-sm font-medium shrink-0"
          >
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `py-2 transition-colors ${isActive ? 'text-amber font-bold' : 'hover:text-amber'}`
              }
            >
              Beranda
            </NavLink>
            <NavLink
              to="/katalog"
              className={({ isActive }) =>
                `py-2 transition-colors ${isActive ? 'text-amber font-bold' : 'hover:text-amber'}`
              }
            >
              Katalog
            </NavLink>
            <NavLink
              to="/marketplace"
              className={({ isActive }) =>
                `py-2 transition-colors ${isActive ? 'text-amber font-bold' : 'hover:text-amber'}`
              }
            >
              Jual Beli
            </NavLink>
            <Link to="/#cara-sewa" className="hover:text-amber transition-colors py-2">
              Cara Sewa
            </Link>
            <NavLink
              to="/cek-pesanan"
              className={({ isActive }) =>
                `py-2 transition-colors ${isActive ? 'text-amber font-bold' : 'hover:text-amber'}`
              }
            >
              Cek Pesanan
            </NavLink>
            <a href="#kontak" className="hover:text-amber transition-colors py-2">
              Kontak
            </a>
          </nav>

          {/* Tombol Aksi Kanan */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={cycleMode}
              className="hidden md:inline-flex min-h-[44px] items-center px-3 py-1.5 rounded-[var(--comp-btn-radius)] border border-offwhite/25 text-xs font-medium hover:bg-pine-light transition-colors"
              aria-label={`Ubah tema tampilan (saat ini: ${mode})`}
              title="Ubah tema (Sistem / Gelap / Terang)"
            >
              Tema: {mode === 'system' ? 'Otomatis' : mode === 'dark' ? 'Gelap' : 'Terang'}
            </button>

            {directChatWaUrl && (
              <a
                href={directChatWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 rounded-[var(--comp-btn-radius)] bg-brandgreen hover:bg-brandgreen-dark text-white text-xs font-bold transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Chat WhatsApp</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="min-h-[44px] px-3 sm:px-4 py-2 rounded-[var(--comp-btn-radius)] bg-amber text-pine font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 hover:bg-amber-dark transition-colors"
              aria-label={`Buka keranjang sewa (${totalCartItems} item)`}
            >
              <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden xs:inline sm:inline">Keranjang</span>
              <span
                aria-live="polite"
                aria-atomic="true"
                className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-pine text-offwhite text-[11px] font-extrabold tabular-nums"
              >
                {totalCartItems}
              </span>
            </button>

            {/* Tombol Menu Mobile */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              aria-expanded={isMobileMenuOpen}
              aria-label={isMobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              className="lg:hidden min-h-[44px] px-3 py-2 rounded-[var(--comp-btn-radius)] border border-offwhite/30 text-xs font-bold uppercase tracking-wider hover:bg-pine-light"
            >
              {isMobileMenuOpen ? 'Tutup' : 'Menu'}
            </button>
          </div>
        </div>

        {/* Panel Navigasi Mobile */}
        {isMobileMenuOpen && (
          <nav
            aria-label="Navigasi Mobile"
            className="lg:hidden bg-pine-dark border-t border-offwhite/15 px-3 sm:px-4 py-3 space-y-1.5"
          >
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `block min-h-[44px] px-3 py-2.5 rounded text-sm font-bold flex items-center ${
                  isActive ? 'bg-amber text-pine' : 'text-offwhite hover:bg-pine-light'
                }`
              }
            >
              Beranda
            </NavLink>
            <NavLink
              to="/katalog"
              className={({ isActive }) =>
                `block min-h-[44px] px-3 py-2.5 rounded text-sm font-bold flex items-center ${
                  isActive ? 'bg-amber text-pine' : 'text-offwhite hover:bg-pine-light'
                }`
              }
            >
              Katalog Sewa
            </NavLink>
            <NavLink
              to="/marketplace"
              className={({ isActive }) =>
                `block min-h-[44px] px-3 py-2.5 rounded text-sm font-bold flex items-center ${
                  isActive ? 'bg-amber text-pine' : 'text-offwhite hover:bg-pine-light'
                }`
              }
            >
              Jual Beli
            </NavLink>
            <Link
              to="/#cara-sewa"
              className="block min-h-[44px] px-3 py-2.5 rounded text-sm font-bold text-offwhite hover:bg-pine-light flex items-center"
            >
              Cara Sewa
            </Link>
            <NavLink
              to="/cek-pesanan"
              className={({ isActive }) =>
                `block min-h-[44px] px-3 py-2.5 rounded text-sm font-bold flex items-center ${
                  isActive ? 'bg-amber text-pine' : 'text-offwhite hover:bg-pine-light'
                }`
              }
            >
              Cek Pesanan
            </NavLink>
            <a
              href="#kontak"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block min-h-[44px] px-3 py-2.5 rounded text-sm font-bold text-offwhite hover:bg-pine-light flex items-center"
            >
              Kontak
            </a>
            {directChatWaUrl && (
              <a
                href={directChatWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3 py-2.5 rounded bg-brandgreen text-white text-sm font-bold flex items-center justify-center gap-2 mt-1"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>Chat WhatsApp</span>
              </a>
            )}
            <div className="pt-2 border-t border-offwhite/15 flex items-center justify-between px-3 py-1">
              <span className="text-xs text-offwhite/80">Mode tampilan</span>
              <button
                type="button"
                onClick={cycleMode}
                className="min-h-[44px] px-3 py-1.5 rounded border border-offwhite/30 text-xs font-bold"
              >
                Tema: {mode === 'system' ? 'Otomatis' : mode === 'dark' ? 'Gelap' : 'Terang'}
              </button>
            </div>
          </nav>
        )}
      </header>

      {/* Breadcrumb otomatis untuk halaman dalam */}
      <Breadcrumb items={breadcrumbItems} />

      {/* Modal & Banner Konfirmasi Pesanan + Invoice Langsung Terbit */}
      {createdOrderSuccess && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-sukses-invoice"
        >
          <div className="w-full max-w-lg max-h-[92vh] flex flex-col rounded-t-xl sm:rounded-lg bg-offwhite dark:bg-pine-dark text-pine dark:text-offwhite border-2 border-pine dark:border-amber shadow-2xl overflow-hidden">
            <div className="shrink-0 p-4 bg-brandgreen text-offwhite flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[11px] font-extrabold uppercase tracking-wider block opacity-90">
                  Pemesanan & Invoice Berhasil Diterbitkan
                </span>
                <h2
                  id="judul-sukses-invoice"
                  className="font-heading font-extrabold uppercase text-2xl sm:text-3xl tracking-wide truncate"
                >
                  Pesanan {createdOrderSuccess.kode}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreatedOrderSuccess(null)}
                className="min-h-[38px] px-3 py-1.5 rounded border border-offwhite/40 text-xs font-bold shrink-0 hover:bg-black/15"
              >
                Tutup
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs sm:text-sm">
              <div className="p-3.5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-pine/10 dark:border-offwhite/10">
                  <div>
                    <span className="text-[11px] uppercase font-bold text-pine/70 dark:text-offwhite/70 block">
                      Nomor Invoice Resmi
                    </span>
                    <strong className="font-heading font-extrabold text-xl sm:text-2xl tabular-nums">
                      {createdInvoice ? createdInvoice.nomor : '-'}
                    </strong>
                  </div>
                  {createdInvoice && (
                    <span
                      className={`px-2.5 py-1 rounded text-xs font-bold uppercase ${getPaymentStatusBadgeClass(
                        createdInvoice.status_pembayaran
                      )}`}
                    >
                      {getPaymentStatusLabel(createdInvoice.status_pembayaran)}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 tabular-nums">
                  <div>
                    <span className="text-[11px] text-pine/70 dark:text-offwhite/70 block">
                      Metode pembayaran
                    </span>
                    <strong>
                      {createdOrderSuccess.opsi_pembayaran === 'QRIS'
                        ? 'QRIS'
                        : createdOrderSuccess.opsi_pembayaran === 'LUNAS'
                          ? 'Bayar Lunas (100%)'
                          : 'Bayar DP (50%)'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-pine/70 dark:text-offwhite/70 block">
                      Dokumen jaminan
                    </span>
                    <strong>{createdOrderSuccess.jenis_jaminan || 'KTP Asli'}</strong>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[11px] text-pine/70 dark:text-offwhite/70 block">
                      Metode pengambilan
                    </span>
                    <strong>
                      {createdOrderSuccess.metode_penerimaan === 'ANTAR_KE_LOKASI'
                        ? 'Antar ke lokasi'
                        : 'Ambil di toko (Basecamp)'}
                    </strong>
                    {createdOrderSuccess.metode_penerimaan === 'ANTAR_KE_LOKASI' &&
                      createdOrderSuccess.alamat_pengantaran && (
                        <p className="mt-0.5 text-xs text-pine/85 dark:text-offwhite/85 break-words">
                          Alamat pengantaran: {createdOrderSuccess.alamat_pengantaran}
                        </p>
                      )}
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[11px] text-pine/70 dark:text-offwhite/70 block">
                      Jadwal sewa ({createdOrderSuccess.durasi_hari} hari)
                    </span>
                    <strong>
                      {formatTanggalIndo(createdOrderSuccess.tanggal_ambil)} s/d{' '}
                      {formatTanggalIndo(createdOrderSuccess.tanggal_kembali)}
                    </strong>
                  </div>
                </div>

                {createdInvoice && (
                  <div className="pt-2 border-t border-pine/10 dark:border-offwhite/10 space-y-1 tabular-nums">
                    <div className="flex justify-between">
                      <span>Total tagihan sewa</span>
                      <strong>{formatRupiah(createdInvoice.total)}</strong>
                    </div>
                    <div className="flex justify-between text-brandgreen dark:text-amber">
                      <span>Nominal pembayaran tercatat</span>
                      <strong>{formatRupiah(createdInvoice.total_dibayar)}</strong>
                    </div>
                    <div className="flex justify-between font-bold">
                      <span>Sisa pelunasan saat ambil alat</span>
                      <strong>{formatRupiah(createdInvoice.sisa_tagihan)}</strong>
                    </div>
                  </div>
                )}
              </div>

              {createdOrderSuccess.bukti_pembayaran && (
                <div className="p-3 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
                  <span className="block text-[11px] font-bold uppercase mb-1.5">
                    Bukti transaksi yang dilampirkan:
                  </span>
                  <img
                    src={createdOrderSuccess.bukti_pembayaran}
                    alt="Bukti transaksi pelanggan"
                    className="max-h-36 rounded border border-pine/20 object-contain mx-auto"
                  />
                </div>
              )}

              <p className="text-xs text-pine/80 dark:text-offwhite/80 leading-relaxed">
                Invoice Anda sudah siap dilihat atau diunduh dalam format PDF A4. Admin akan
                memverifikasi bukti transaksi dan menghubungi WhatsApp Anda (
                <strong className="tabular-nums">{createdOrderSuccess.customer?.whatsapp}</strong>).
              </p>
            </div>

            <div className="shrink-0 px-3.5 pt-3.5 pb-20 sm:p-4 bg-offwhite-card dark:bg-pine-surface border-t border-pine/15 dark:border-offwhite/15 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-end gap-2">
              {confirmWaUrl && (
                <a
                  href={confirmWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[46px] px-4 py-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-heading font-extrabold uppercase text-base sm:text-lg tracking-wide flex items-center justify-center transition-colors shadow-sm"
                >
                  Kirim Konfirmasi &amp; Invoice ke WhatsApp Toko
                </a>
              )}
              {createdInvoice && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const nomor = createdInvoice.nomor;
                      const tok = createdInvoice.token_publik;
                      setCreatedOrderSuccess(null);
                      navigate(
                        `/invoice/${encodeURIComponent(nomor)}?token=${encodeURIComponent(tok)}`
                      );
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-heading font-extrabold uppercase text-base sm:text-lg tracking-wide flex items-center justify-center"
                  >
                    Lihat & cetak invoice
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nomor = createdInvoice.nomor;
                      const tok = createdInvoice.token_publik;
                      setCreatedOrderSuccess(null);
                      navigate(
                        `/invoice/${encodeURIComponent(nomor)}?token=${encodeURIComponent(
                          tok
                        )}&print=1`
                      );
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded border border-pine dark:border-offwhite font-bold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center"
                  >
                    Unduh PDF invoice
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  const kode = createdOrderSuccess.kode;
                  const wa = createdOrderSuccess.customer?.whatsapp || '';
                  setCreatedOrderSuccess(null);
                  navigate(
                    `/cek-pesanan?kode=${encodeURIComponent(kode)}&whatsapp=${encodeURIComponent(
                      wa
                    )}`
                  );
                }}
                className="min-h-[42px] px-3.5 py-2 rounded border border-pine/30 dark:border-offwhite/30 text-xs font-bold flex items-center justify-center"
              >
                Pantau status pesanan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Konten Halaman Utama (Target Skip Link) */}
      <main id="konten-utama" tabIndex={-1} className="flex-1 flex flex-col w-full max-w-full outline-none">
        {children}
      </main>

      {/* Footer Lengkap: Alamat, Jam Operasional, Peta, Kontak, Sosial Media, & Kebijakan */}
      <footer
        id="kontak"
        className="bg-pine text-offwhite pt-10 pb-24 border-t border-offwhite/15"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-12 gap-8 text-sm">
          <div className="md:col-span-5 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <img
                src={brandLogoUrl}
                alt={`Logo ${brandName}`}
                width={40}
                height={40}
                loading="lazy"
                className="w-10 h-10 rounded-full object-cover ring-2 ring-amber/70 bg-offwhite shrink-0"
              />
              <div>
                <p className="font-heading font-extrabold uppercase text-2xl leading-none tracking-wide">
                  {brandName}
                </p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber mt-0.5">
                  {footerSubtitle}
                </p>
              </div>
            </div>

            <div className="space-y-1.5 text-xs sm:text-sm text-offwhite/85 pt-1">
              <p className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-amber mt-0.5 shrink-0" aria-hidden="true" />
                <span>{publicSettingsQuery.data?.alamat_usaha || '[ALAMAT]'}</span>
              </p>
              <p className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-amber mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  Jam Operasional: {publicSettingsQuery.data?.jam_operasional || '[JAM_BUKA]'}
                </span>
              </p>
            </div>
          </div>

          <div className="md:col-span-3 space-y-2">
            <h2 className="font-heading font-bold uppercase text-lg text-amber tracking-wide">
              Navigasi
            </h2>
            <ul className="space-y-1.5 text-xs sm:text-sm text-offwhite/85">
              <li>
                <Link to="/" className="hover:text-amber py-1 inline-block">
                  Beranda
                </Link>
              </li>
              <li>
                <Link to="/katalog" className="hover:text-amber py-1 inline-block">
                  Katalog Sewa
                </Link>
              </li>
              <li>
                <Link to="/marketplace" className="hover:text-amber py-1 inline-block">
                  Jual Beli
                </Link>
              </li>
              <li>
                <Link to="/#cara-sewa" className="hover:text-amber py-1 inline-block">
                  Cara Sewa
                </Link>
              </li>
              <li>
                <Link to="/cek-pesanan" className="hover:text-amber py-1 inline-block">
                  Cek Pesanan
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2.5">
            <h2 className="font-heading font-bold uppercase text-lg text-amber tracking-wide">
              Kontak &amp; Kebijakan
            </h2>
            <div className="space-y-1.5 text-xs sm:text-sm text-offwhite/85">
              {directChatWaUrl ? (
                <a
                  href={directChatWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold text-amber hover:underline tabular-nums py-1"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>WhatsApp: +{storeWaPhone}</span>
                </a>
              ) : (
                <p>WhatsApp: [NOMOR_WA]</p>
              )}
              {publicSettingsQuery.data?.link_google_maps ? (
                <p>
                  Peta Lokasi:{' '}
                  <a
                    href={
                      /^https?:\/\//i.test(publicSettingsQuery.data.link_google_maps.trim())
                        ? publicSettingsQuery.data.link_google_maps.trim()
                        : `https://${publicSettingsQuery.data.link_google_maps.trim()}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber hover:underline font-semibold"
                  >
                    Buka di Google Maps
                  </a>
                </p>
              ) : (
                <p>Peta Lokasi: [LINK_GOOGLE_MAPS]</p>
              )}
              {publicSettingsQuery.data?.instagram_url ? (
                <p>
                  Instagram:{' '}
                  <a
                    href={
                      /^https?:\/\//i.test(publicSettingsQuery.data.instagram_url.trim())
                        ? publicSettingsQuery.data.instagram_url.trim()
                        : `https://instagram.com/${publicSettingsQuery.data.instagram_url
                            .trim()
                            .replace(/^@/, '')}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber hover:underline font-semibold"
                  >
                    {publicSettingsQuery.data.instagram_url.trim()}
                  </a>
                </p>
              ) : (
                <p>Instagram: [INSTAGRAM_RESMI]</p>
              )}
            </div>

            <div className="pt-2 flex flex-wrap gap-3 text-xs border-t border-offwhite/15">
              <button
                type="button"
                onClick={() => setIsTermsModalOpen(true)}
                className="text-offwhite/85 hover:text-amber underline underline-offset-4 py-1"
              >
                Kebijakan Sewa
              </button>
              <button
                type="button"
                onClick={() => setIsPrivacyModalOpen(true)}
                className="text-offwhite/85 hover:text-amber underline underline-offset-4 py-1"
              >
                Kebijakan Privasi
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Tombol WhatsApp Melayang (tersembunyi otomatis saat Keranjang/Checkout terbuka) */}
      <FloatingWhatsApp href={directChatWaUrl} hidden={isOverlayOpen} />

      {/* Asisten Pintar Lokal (100% gratis, instan, terhubung ke data live toko) */}
      <SmartAssistantWidget
        settings={publicSettingsQuery.data || {}}
        whatsappUrl={directChatWaUrl}
        hidden={isOverlayOpen}
      />

      {/* Modal Kebijakan Privasi */}
      {isPrivacyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-modal-privasi"
        >
          <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-t-xl sm:rounded-[var(--radius-lg)] bg-offwhite dark:bg-pine-dark text-pine dark:text-offwhite border border-pine/25 shadow-[var(--shadow-lg)] overflow-hidden">
            <div className="shrink-0 p-4 bg-pine text-offwhite flex items-center justify-between gap-2 border-b border-offwhite/15">
              <h2
                id="judul-modal-privasi"
                className="font-heading font-extrabold uppercase text-xl flex items-center gap-2"
              >
                <ShieldCheck className="w-5 h-5 text-amber shrink-0" aria-hidden="true" />
                <span>Kebijakan Privasi</span>
              </h2>
              <button
                type="button"
                onClick={() => setIsPrivacyModalOpen(false)}
                className="min-h-[44px] px-3 py-1.5 rounded border border-offwhite/30 text-xs font-bold hover:bg-pine-light"
              >
                Tutup
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 text-xs sm:text-sm leading-relaxed text-pine/90 dark:text-offwhite/90 whitespace-pre-line">
              {publicSettingsQuery.data?.kebijakan_privasi?.trim() ? (
                <p>{publicSettingsQuery.data.kebijakan_privasi.trim()}</p>
              ) : (
                <>
                  <p>
                    Data yang Anda kirimkan saat memesan (nama lengkap, nomor WhatsApp, alamat
                    pengantaran, dan bukti pembayaran) hanya digunakan untuk memproses pesanan sewa,
                    menerbitkan invoice, dan menghubungi Anda terkait jadwal pengambilan atau
                    pengembalian alat.
                  </p>
                  <p>
                    Kami tidak membagikan atau menjual data pelanggan kepada pihak ketiga di luar
                    kebutuhan operasional penyewaan {brandName}.
                  </p>
                  <p className="text-[var(--text-muted)]">
                    Untuk permintaan penghapusan data pesanan, silakan hubungi admin melalui
                    WhatsApp resmi toko.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Drawer Keranjang Slide-In dari Kanan */}
      {isCartOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/60"
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-keranjang"
        >
          <div
            className="flex-1"
            onClick={() => setIsCartOpen(false)}
            aria-hidden="true"
          />
          <div className="w-full max-w-md bg-offwhite dark:bg-pine-dark text-pine dark:text-offwhite h-full flex flex-col shadow-2xl border-l border-pine/20">
            <div className="shrink-0 p-3.5 sm:p-4 bg-pine text-offwhite flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2
                  id="judul-keranjang"
                  className="font-heading font-extrabold uppercase text-xl sm:text-2xl truncate"
                >
                  Keranjang sewa ({totalCartItems} unit)
                </h2>
                <p className="text-xs text-offwhite/80 tabular-nums truncate">
                  {formatTanggalIndo(tanggalAmbil)} s/d {formatTanggalIndo(tanggalKembali)} (
                  {durasiHari} hari)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="min-h-[38px] px-3 py-1.5 rounded border border-offwhite/30 text-xs font-bold hover:bg-pine-light shrink-0"
              >
                Tutup
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
              {cart.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="font-heading font-bold uppercase text-2xl">
                    Keranjang masih kosong
                  </p>
                  <p className="mt-1 text-sm text-pine/75 dark:text-offwhite/75">
                    Pilih perlengkapan kemah di halaman katalog dan tekan tombol Tambah untuk mulai
                    memesan.
                  </p>
                  <Link
                    to="/katalog"
                    onClick={() => setIsCartOpen(false)}
                    className="mt-4 inline-flex items-center justify-center min-h-[44px] px-5 py-2 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-sm"
                  >
                    Buka halaman katalog
                  </Link>
                </div>
              ) : (
                <>
                  {/* Pengaturan Tanggal Ambil & Durasi Hari Langsung di Keranjang */}
                  <div className="p-3 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/20 dark:border-offwhite/20 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-pine/80 dark:text-amber">
                        Atur jadwal &amp; lama sewa
                      </span>
                      {catalogDrawerQuery.isFetching && (
                        <span className="text-[10px] font-semibold text-pine/65 dark:text-offwhite/65">
                          Cek stok...
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="cart-tanggal-ambil"
                          className="block text-[10px] font-bold uppercase text-pine/70 dark:text-offwhite/70 mb-1"
                        >
                          Tanggal ambil
                        </label>
                        <input
                          id="cart-tanggal-ambil"
                          type="date"
                          min={today}
                          value={tanggalAmbil}
                          onChange={(e) => {
                            if (e.target.value) handleTanggalAmbilChange(e.target.value);
                          }}
                          className="w-full min-h-[38px] px-2.5 py-1.5 rounded bg-offwhite dark:bg-pine-dark border border-pine/25 dark:border-offwhite/25 text-xs font-semibold tabular-nums"
                        />
                      </div>

                      <div>
                        <span className="block text-[10px] font-bold uppercase text-pine/70 dark:text-offwhite/70 mb-1">
                          Lama sewa (hari)
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDurasiChange(durasiHari - 1)}
                            disabled={durasiHari <= 1}
                            aria-label="Kurangi durasi sewa 1 hari"
                            className="w-9 h-[38px] rounded border border-pine/30 dark:border-offwhite/30 bg-offwhite dark:bg-pine-dark font-bold text-base flex items-center justify-center disabled:opacity-40 hover:bg-pine/10 dark:hover:bg-offwhite/10"
                          >
                            -
                          </button>
                          <div className="flex-1 h-[38px] rounded border border-pine/25 dark:border-offwhite/25 bg-offwhite dark:bg-pine-dark flex items-center justify-center text-xs font-extrabold tabular-nums">
                            {durasiHari} hari
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDurasiChange(durasiHari + 1)}
                            disabled={durasiHari >= 30}
                            aria-label="Tambah durasi sewa 1 hari"
                            className="w-9 h-[38px] rounded border border-pine/30 dark:border-offwhite/30 bg-offwhite dark:bg-pine-dark font-bold text-base flex items-center justify-center disabled:opacity-40 hover:bg-pine/10 dark:hover:bg-offwhite/10"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-pine/10 dark:border-offwhite/10">
                      <div className="flex flex-wrap items-center gap-1">
                        {[1, 2, 3, 5, 7].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => handleDurasiChange(d)}
                            className={`px-2 py-1 rounded text-[11px] font-bold tabular-nums transition-colors ${
                              durasiHari === d
                                ? 'bg-amber text-pine'
                                : 'bg-offwhite dark:bg-pine-dark border border-pine/20 dark:border-offwhite/20 text-pine/80 dark:text-offwhite/80 hover:border-amber'
                            }`}
                          >
                            {d} hr
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] text-pine/75 dark:text-offwhite/75 tabular-nums">
                        Kembali: <strong>{formatTanggalIndo(tanggalKembali)}</strong>
                      </span>
                    </div>
                  </div>

                  {cart.map((item) => {
                    const rowTotal = calculateTieredItemRentalCost(item, durasiHari) * item.qty;
                    const rowNormal = item.harga_per_hari * item.qty * durasiHari;
                    const rowSavings = calculateTieredItemSavings(item, durasiHari, item.qty);
                    return (
                      <div
                        key={item.item_id}
                        className="p-3 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-pine/65 dark:text-offwhite/65 block">
                              {item.kategori} (Tersedia {item.stok_tersedia} unit)
                            </span>
                            <h3 className="font-heading font-bold uppercase text-lg sm:text-xl truncate">
                              {item.nama}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeCartItem(item.item_id)}
                            className="px-2 py-1 rounded border border-brandred/50 text-brandred dark:border-amber/60 dark:text-amber text-[11px] font-bold hover:bg-brandred/10 shrink-0"
                            aria-label={`Hapus ${item.nama} dari keranjang`}
                          >
                            Hapus
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="min-w-0">
                            <p className="text-xs text-pine/75 dark:text-offwhite/75 tabular-nums">
                              {formatRupiah(item.harga_per_hari)}/hr x {item.qty} x {durasiHari} hr
                            </p>
                            <div className="flex flex-wrap items-baseline gap-1.5">
                              <p className="text-sm font-bold tabular-nums">
                                {formatRupiah(rowTotal)}
                              </p>
                              {rowSavings > 0 && (
                                <span className="text-[11px] line-through text-pine/55 dark:text-offwhite/55 tabular-nums">
                                  {formatRupiah(rowNormal)}
                                </span>
                              )}
                            </div>
                            {rowSavings > 0 && (
                              <p className="text-[11px] font-bold text-pine dark:text-amber tabular-nums">
                                Hemat {formatRupiah(rowSavings)} (diskon durasi)
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.item_id, -1)}
                              aria-label={`Kurangi jumlah ${item.nama}`}
                              className="w-8 h-8 sm:w-9 sm:h-9 rounded border border-pine/30 dark:border-offwhite/30 font-bold text-base flex items-center justify-center hover:bg-pine/10"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={item.stok_tersedia}
                              value={item.qty}
                              onChange={(e) => {
                                const parsed = Number(e.target.value);
                                if (!Number.isNaN(parsed) && parsed >= 1) {
                                  setCartItemQty(item.item_id, parsed);
                                }
                              }}
                              aria-label={`Jumlah unit ${item.nama}`}
                              className="w-12 h-8 sm:h-9 text-center font-bold text-xs sm:text-sm rounded border border-pine/30 dark:border-offwhite/30 bg-offwhite dark:bg-pine-dark tabular-nums"
                            />
                            <button
                              type="button"
                              disabled={item.qty >= item.stok_tersedia}
                              onClick={() => updateCartQty(item.item_id, 1)}
                              aria-label={`Tambah jumlah ${item.nama}`}
                              className="w-8 h-8 sm:w-9 sm:h-9 rounded border border-pine/30 dark:border-offwhite/30 font-bold text-base flex items-center justify-center hover:bg-pine/10 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Dokumen Jaminan & Metode Pengambilan Barang */}
                  <div className="p-3 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 space-y-3">
                    <div>
                      <label
                        htmlFor="cart-jenis-jaminan"
                        className="block text-[11px] font-bold uppercase tracking-wider mb-1"
                      >
                        Jenis dokumen jaminan penyewaan *
                      </label>
                      <select
                        id="cart-jenis-jaminan"
                        value={jenisJaminan}
                        onChange={(e) => setJenisJaminan(e.target.value)}
                        className="w-full min-h-[38px] px-2.5 py-1.5 rounded bg-offwhite dark:bg-pine-dark border border-pine/30 dark:border-offwhite/30 text-xs font-bold"
                      >
                        {JAMINAN_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-[11px] text-pine/70 dark:text-offwhite/70 leading-snug">
                        Dokumen asli dititipkan sebagai jaminan saat pengambilan dan dikembalikan
                        saat alat kembali lengkap.
                      </p>
                    </div>

                    <div className="pt-2 border-t border-pine/10 dark:border-offwhite/10">
                      <span className="block text-[11px] font-bold uppercase tracking-wider mb-1.5">
                        Metode pengambilan barang *
                      </span>
                      <div className="grid grid-cols-1 gap-2">
                        <label
                          className={`flex items-center gap-2.5 p-2.5 rounded border cursor-pointer text-xs font-semibold transition-colors ${
                            metodePenerimaan === 'AMBIL_DI_TOKO'
                              ? 'bg-amber/15 border-amber'
                              : 'bg-offwhite dark:bg-pine-dark border-pine/25 dark:border-offwhite/25'
                          }`}
                        >
                          <input
                            type="radio"
                            name="cart_metode_penerimaan"
                            checked={metodePenerimaan === 'AMBIL_DI_TOKO'}
                            onChange={() => {
                              setMetodePenerimaan('AMBIL_DI_TOKO' as MetodePenerimaan);
                              setCartValidationError(null);
                            }}
                            className="w-4 h-4 accent-amber shrink-0"
                          />
                          <span>Ambil di toko (Basecamp)</span>
                        </label>
                        <label
                          className={`flex items-center gap-2.5 p-2.5 rounded border cursor-pointer text-xs font-semibold transition-colors ${
                            metodePenerimaan === 'ANTAR_KE_LOKASI'
                              ? 'bg-amber/15 border-amber'
                              : 'bg-offwhite dark:bg-pine-dark border-pine/25 dark:border-offwhite/25'
                          }`}
                        >
                          <input
                            type="radio"
                            name="cart_metode_penerimaan"
                            checked={metodePenerimaan === 'ANTAR_KE_LOKASI'}
                            onChange={() => {
                              setMetodePenerimaan('ANTAR_KE_LOKASI' as MetodePenerimaan);
                              setCartValidationError(null);
                            }}
                            className="w-4 h-4 accent-amber shrink-0"
                          />
                          <span>Antar ke lokasi</span>
                        </label>
                      </div>

                      {metodePenerimaan === 'ANTAR_KE_LOKASI' && (
                        <div className="mt-2.5">
                          <label
                            htmlFor="cart-alamat-pengantaran"
                            className="block text-[11px] font-bold uppercase tracking-wider mb-1"
                          >
                            Alamat tujuan pengantaran *
                          </label>
                          <textarea
                            id="cart-alamat-pengantaran"
                            rows={2}
                            value={alamatPengantaran}
                            onChange={(e) => {
                              setAlamatPengantaran(e.target.value);
                              if (cartValidationError) setCartValidationError(null);
                            }}
                            placeholder="Contoh: Jl. Soekarno Hatta No. 12, Lowokwaru, Kota Malang (patokan dekat...)"
                            className="w-full px-2.5 py-2 rounded bg-offwhite dark:bg-pine-dark border border-pine/30 dark:border-offwhite/30 text-xs"
                            required
                          />
                          {cartValidationError && (
                            <p
                              role="alert"
                              className="mt-1 text-xs font-semibold text-brandred dark:text-amber"
                            >
                              {cartValidationError}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {cart.length > 0 && (
              <div className="shrink-0 px-3.5 pt-3.5 pb-20 sm:px-4 sm:pt-4 sm:pb-20 bg-offwhite-card dark:bg-pine-surface border-t border-pine/15 dark:border-offwhite/15 space-y-2.5">
                <div className="space-y-1">
                  {totalHematDiskon > 0 && (
                    <div className="flex justify-between text-xs sm:text-sm gap-2 text-pine dark:text-amber font-semibold">
                      <span>Hemat diskon durasi</span>
                      <span className="tabular-nums shrink-0">
                        -{formatRupiah(totalHematDiskon)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-xs sm:text-sm gap-2">
                    <span>Subtotal sewa ({durasiHari} hari)</span>
                    <span className="font-bold tabular-nums shrink-0">
                      {formatRupiah(subtotalSewa)}
                    </span>
                  </div>
                  <div className="pt-1.5 border-t border-pine/15 dark:border-offwhite/15 flex justify-between items-baseline gap-2">
                    <span className="font-heading font-bold uppercase text-lg sm:text-xl">
                      Total biaya sewa
                    </span>
                    <span className="font-heading font-extrabold text-xl sm:text-2xl tabular-nums shrink-0">
                      {formatRupiah(totalBayarSaatAmbil)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleOpenTermsModal}
                  className="w-full min-h-[46px] py-2.5 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-heading font-extrabold uppercase text-lg sm:text-xl tracking-wide hover:opacity-95"
                >
                  Lanjut Pesan dan Bayar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Persetujuan Syarat & Ketentuan (S&K) */}
      {isTermsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-modal-sk"
        >
          <div className="w-full max-w-lg max-h-[92vh] sm:max-h-[88vh] flex flex-col rounded-t-xl sm:rounded-lg bg-offwhite dark:bg-pine-dark text-pine dark:text-offwhite border border-pine/25 shadow-2xl overflow-hidden">
            <div className="shrink-0 p-3.5 sm:p-4 bg-pine text-offwhite flex items-center justify-between gap-2 border-b border-offwhite/15">
              <h2
                id="judul-modal-sk"
                className="font-heading font-extrabold uppercase text-lg sm:text-2xl truncate"
              >
                Syarat &amp; Ketentuan Penyewaan
              </h2>
              <button
                type="button"
                onClick={() => setIsTermsModalOpen(false)}
                className="min-h-[36px] px-3 py-1 rounded border border-offwhite/30 text-xs font-bold shrink-0 hover:bg-pine-light"
              >
                Batal
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs sm:text-sm">
              <div className="p-3 rounded bg-offwhite-muted dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 space-y-1 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-pine/75 dark:text-offwhite/75">Metode pengambilan:</span>
                  <strong className="text-right">
                    {metodePenerimaan === 'ANTAR_KE_LOKASI'
                      ? 'Antar ke lokasi'
                      : 'Ambil di toko (Basecamp)'}
                  </strong>
                </div>
                {metodePenerimaan === 'ANTAR_KE_LOKASI' && alamatPengantaran.trim() && (
                  <div className="flex justify-between gap-2">
                    <span className="text-pine/75 dark:text-offwhite/75 shrink-0">
                      Alamat tujuan:
                    </span>
                    <strong className="text-right break-words">{alamatPengantaran.trim()}</strong>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-pine/75 dark:text-offwhite/75">Total bayar QRIS:</span>
                  <strong className="tabular-nums">{formatRupiah(totalBayarSaatAmbil)}</strong>
                </div>
              </div>

              <div className="p-3.5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/20 dark:border-offwhite/20 space-y-2">
                <h3 className="font-heading font-bold uppercase text-base sm:text-lg">
                  Ketentuan yang berlaku
                </h3>
                <div
                  className="rich-doc-content text-xs sm:text-sm leading-relaxed text-pine/90 dark:text-offwhite/90"
                  dangerouslySetInnerHTML={{ __html: termsHtml }}
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded border border-pine/30 dark:border-amber/50 bg-amber/10 cursor-pointer">
                <input
                  id="checkbox-setuju-sk"
                  type="checkbox"
                  checked={isTermsChecked}
                  onChange={(e) => setIsTermsChecked(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-amber shrink-0"
                />
                <span className="text-xs sm:text-sm font-bold leading-snug">
                  Saya telah membaca dan menyetujui seluruh Syarat dan Ketentuan yang berlaku.
                </span>
              </label>
            </div>

            <div className="shrink-0 px-3.5 pt-3.5 pb-20 sm:p-4 bg-offwhite-card dark:bg-pine-surface border-t border-pine/15 dark:border-offwhite/15 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsTermsModalOpen(false)}
                className="min-h-[42px] px-4 py-2 rounded border border-pine/30 dark:border-offwhite/30 text-xs sm:text-sm font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!isTermsChecked}
                onClick={handleConfirmTermsAndContinue}
                className="min-h-[44px] px-6 py-2.5 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-heading font-extrabold uppercase text-lg tracking-wide disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Setuju dan Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Checkout & Pembayaran QRIS (Header & Footer Sticky, Isi Scrollable, Nyaman di 320x608) */}
      {isCheckoutOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-checkout"
        >
          <div className="w-full max-w-lg max-h-[92vh] sm:max-h-[88vh] flex flex-col rounded-t-xl sm:rounded-lg bg-offwhite dark:bg-pine-dark text-pine dark:text-offwhite border border-pine/25 shadow-2xl overflow-hidden">
            {/* Header Modal Tetap Terlihat (Tidak Terpotong) */}
            <div className="shrink-0 p-3.5 sm:p-4 bg-pine text-offwhite flex items-center justify-between gap-2 border-b border-offwhite/15">
              <h2
                id="judul-checkout"
                className="font-heading font-extrabold uppercase text-lg sm:text-2xl truncate"
              >
                Formulir pemesanan &amp; pembayaran QRIS
              </h2>
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(false)}
                className="min-h-[36px] px-3 py-1 rounded border border-offwhite/30 text-xs font-bold shrink-0 hover:bg-pine-light"
              >
                Tutup
              </button>
            </div>

            {/* Isi Form yang Bisa Di-scroll dengan Mulus */}
            <form
              id="form-checkout-pesanan"
              onSubmit={handleSubmit(onSubmitCheckout)}
              className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5"
              noValidate
            >
              {checkoutServerError && (
                <div
                  role="alert"
                  className="p-3 rounded bg-brandred text-offwhite text-xs sm:text-sm font-medium"
                >
                  {checkoutServerError}
                </div>
              )}

              {/* Ringkasan Jadwal, Dokumen Jaminan, S&K & Tagihan */}
              <div className="p-3 rounded bg-offwhite-muted dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 text-xs space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-pine/75 dark:text-offwhite/75">Jadwal sewa:</span>
                  <strong className="tabular-nums text-right">
                    {formatTanggalIndo(tanggalAmbil)} s/d {formatTanggalIndo(tanggalKembali)} (
                    {durasiHari} hari)
                  </strong>
                </div>
                <div className="flex justify-between gap-2 items-center">
                  <label
                    htmlFor="checkout-jenis-jaminan"
                    className="text-pine/75 dark:text-offwhite/75 shrink-0"
                  >
                    Dokumen jaminan:
                  </label>
                  <select
                    id="checkout-jenis-jaminan"
                    value={jenisJaminan}
                    onChange={(e) => setJenisJaminan(e.target.value)}
                    className="px-2 py-1 rounded bg-offwhite-card dark:bg-pine-dark border border-pine/25 dark:border-offwhite/25 text-xs font-bold text-right"
                  >
                    {JAMINAN_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-pine/75 dark:text-offwhite/75">Persetujuan S&amp;K:</span>
                  <strong className="text-brandgreen dark:text-amber">Disetujui</strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-pine/75 dark:text-offwhite/75">
                    Total biaya sewa:
                  </span>
                  <strong className="tabular-nums">{formatRupiah(totalBayarSaatAmbil)}</strong>
                </div>
              </div>

              {/* Input Nama & WhatsApp */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="checkout-nama" className="block text-xs font-bold uppercase mb-1">
                    Nama lengkap (KTP/SIM) *
                  </label>
                  <input
                    id="checkout-nama"
                    type="text"
                    placeholder="Contoh: Bima Arya"
                    {...register('nama')}
                    className="w-full min-h-[42px] px-3 py-2 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/30 dark:border-offwhite/30 text-xs sm:text-sm"
                  />
                  {errors.nama && (
                    <p className="mt-1 text-xs font-semibold text-brandred dark:text-amber">
                      {errors.nama.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-whatsapp"
                    className="block text-xs font-bold uppercase mb-1"
                  >
                    Nomor WhatsApp aktif *
                  </label>
                  <input
                    id="checkout-whatsapp"
                    type="tel"
                    placeholder="Contoh: 081234567890"
                    {...register('whatsapp')}
                    className="w-full min-h-[42px] px-3 py-2 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/30 dark:border-offwhite/30 text-xs sm:text-sm tabular-nums"
                  />
                  {errors.whatsapp && (
                    <p className="mt-1 text-xs font-semibold text-brandred dark:text-amber">
                      {errors.whatsapp.message}
                    </p>
                  )}
                </div>
              </div>

              {/* Cara Penerimaan Alat & Alamat Tujuan Jika Antar ke Lokasi */}
              <div>
                <span className="block text-xs font-bold uppercase mb-1.5">
                  Cara penerimaan alat *
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex items-center gap-2.5 p-2.5 sm:p-3 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/25 dark:border-offwhite/20 cursor-pointer text-xs sm:text-sm font-medium">
                    <input
                      type="radio"
                      value="AMBIL_DI_TOKO"
                      {...register('metode_penerimaan', {
                        onChange: (e) => {
                          setMetodePenerimaan(e.target.value as MetodePenerimaan);
                        },
                      })}
                      className="w-4 h-4 accent-amber shrink-0"
                    />
                    <span>Ambil di toko (Basecamp)</span>
                  </label>
                  <label className="flex items-center gap-2.5 p-2.5 sm:p-3 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/25 dark:border-offwhite/20 cursor-pointer text-xs sm:text-sm font-medium">
                    <input
                      type="radio"
                      value="ANTAR_KE_LOKASI"
                      {...register('metode_penerimaan', {
                        onChange: (e) => {
                          setMetodePenerimaan(e.target.value as MetodePenerimaan);
                        },
                      })}
                      className="w-4 h-4 accent-amber shrink-0"
                    />
                    <span>Antar ke lokasi</span>
                  </label>
                </div>

                {checkoutMetodePenerimaan === 'ANTAR_KE_LOKASI' && (
                  <div className="mt-2.5">
                    <label
                      htmlFor="checkout-alamat-pengantaran"
                      className="block text-xs font-bold uppercase mb-1"
                    >
                      Alamat tujuan pengantaran *
                    </label>
                    <textarea
                      id="checkout-alamat-pengantaran"
                      rows={2}
                      placeholder="Masukkan alamat lengkap tujuan pengantaran beserta patokan..."
                      {...register('alamat_pengantaran', {
                        onChange: (e) => {
                          setAlamatPengantaran(e.target.value);
                        },
                      })}
                      className="w-full px-3 py-2 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/30 dark:border-offwhite/30 text-xs sm:text-sm"
                    />
                    {errors.alamat_pengantaran && (
                      <p className="mt-1 text-xs font-semibold text-brandred dark:text-amber">
                        {errors.alamat_pengantaran.message}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Pilihan Skema Pembayaran (Lunas 100% atau DP 50%) & QRIS */}
              <div className="p-3.5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/25 dark:border-offwhite/25 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase">Pilihan pembayaran (QRIS) *</span>
                  <span className="px-2.5 py-0.5 rounded bg-amber text-pine text-[11px] font-extrabold uppercase tracking-wider">
                    {checkoutOpsiPembayaran === 'DP' ? 'DP 50%' : 'LUNAS 100%'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label
                    className={`flex items-start gap-2.5 p-2.5 rounded border cursor-pointer transition-colors ${
                      checkoutOpsiPembayaran === 'LUNAS'
                        ? 'bg-amber/15 border-amber'
                        : 'bg-offwhite dark:bg-pine-dark border-pine/25 dark:border-offwhite/20'
                    }`}
                  >
                    <input
                      type="radio"
                      value="LUNAS"
                      {...register('opsi_pembayaran')}
                      className="w-4 h-4 mt-0.5 accent-amber shrink-0"
                    />
                    <span className="min-w-0">
                      <strong className="block text-xs sm:text-sm">Bayar Lunas 100%</strong>
                      <span className="block text-[11px] text-pine/75 dark:text-offwhite/75 tabular-nums">
                        Bayar {formatRupiah(totalBayarSaatAmbil)} (sisa Rp 0)
                      </span>
                    </span>
                  </label>

                  <label
                    className={`flex items-start gap-2.5 p-2.5 rounded border cursor-pointer transition-colors ${
                      checkoutOpsiPembayaran === 'DP'
                        ? 'bg-amber/15 border-amber'
                        : 'bg-offwhite dark:bg-pine-dark border-pine/25 dark:border-offwhite/20'
                    }`}
                  >
                    <input
                      type="radio"
                      value="DP"
                      {...register('opsi_pembayaran')}
                      className="w-4 h-4 mt-0.5 accent-amber shrink-0"
                    />
                    <span className="min-w-0">
                      <strong className="block text-xs sm:text-sm">Bayar DP 50%</strong>
                      <span className="block text-[11px] text-pine/75 dark:text-offwhite/75 tabular-nums">
                        Bayar {formatRupiah(dpNominal50)} · Sisa{' '}
                        {formatRupiah(Math.max(0, totalBayarSaatAmbil - dpNominal50))} saat ambil
                      </span>
                    </span>
                  </label>
                </div>

                <div className="bg-white text-pine p-4 rounded-lg border-2 border-pine/20 max-w-xs mx-auto text-center shadow-sm space-y-2">
                  <div className="flex items-center justify-between border-b border-pine/15 pb-1.5">
                    <span className="font-heading font-extrabold text-base tracking-wider uppercase text-pine">
                      QRIS
                    </span>
                    <span className="text-[10px] font-bold uppercase text-pine/70">
                      Standar Nasional
                    </span>
                  </div>
                  <div className="text-xs font-bold uppercase tracking-wide">
                    {publicSettingsQuery.data?.nama_usaha || 'FOREST ADVENTURE'}
                  </div>
                  <div className="text-[11px] text-pine/75 tabular-nums">
                    {publicSettingsQuery.data?.qris_nmid || 'NMID: ID1026000048291'}
                  </div>

                  <div className="py-1">
                    {publicSettingsQuery.data?.qris_image_url ? (
                      <img
                        src={publicSettingsQuery.data.qris_image_url}
                        alt="QRIS Pembayaran"
                        className="w-full max-w-[230px] mx-auto rounded border border-pine/15 object-contain"
                      />
                    ) : (
                      <QrisSvgCode payload={qrisPayload} />
                    )}
                  </div>

                  <div className="pt-1.5 border-t border-pine/15">
                    <span className="block text-[11px] text-pine/75 uppercase font-bold">
                      {checkoutOpsiPembayaran === 'DP'
                        ? 'Nominal DP 50% (Bayar Sekarang)'
                        : 'Total pembayaran QRIS (Lunas)'}
                    </span>
                    <strong className="font-heading font-extrabold text-2xl text-pine tabular-nums">
                      {formatRupiah(nominalBayarSekarang)}
                    </strong>
                    {checkoutOpsiPembayaran === 'DP' && sisaPelunasanDp > 0 && (
                      <span className="block text-[11px] font-semibold text-brandred mt-0.5 tabular-nums">
                        Sisa pelunasan saat ambil alat: {formatRupiah(sisaPelunasanDp)}
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-[11px] sm:text-xs text-pine/80 dark:text-offwhite/80 leading-relaxed text-center">
                  Pindai QR Code QRIS di atas menggunakan aplikasi mobile banking atau dompet
                  digital (GoPay, OVO, DANA, ShopeePay, BCA, Mandiri, BRI), lalu unggah bukti
                  pembayaran di bawah ini.
                </p>
              </div>

              {/* Input Unggah Bukti Pembayaran QRIS */}
              <div>
                <label
                  htmlFor="checkout-bukti-file"
                  className="block text-xs font-bold uppercase mb-1"
                >
                  Unggah bukti pembayaran QRIS *
                </label>
                <input
                  id="checkout-bukti-file"
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded file:border-0 file:text-xs file:font-bold file:bg-pine file:text-offwhite dark:file:bg-amber dark:file:text-pine hover:file:opacity-90 cursor-pointer p-1.5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/30 dark:border-offwhite/30"
                />
                {uploadingImage && (
                  <p className="mt-1 text-xs font-semibold text-amber">
                    Memproses gambar bukti pembayaran QRIS...
                  </p>
                )}
                {imageUploadError && (
                  <p className="mt-1 text-xs font-semibold text-brandred dark:text-amber">
                    {imageUploadError}
                  </p>
                )}
                {errors.bukti_pembayaran && (
                  <p className="mt-1 text-xs font-semibold text-brandred dark:text-amber">
                    {errors.bukti_pembayaran.message}
                  </p>
                )}

                {buktiPembayaranPreview && (
                  <div className="mt-2 p-2.5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/20 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={buktiPembayaranPreview}
                        alt="Pratinjau bukti pembayaran QRIS"
                        className="w-14 h-14 object-cover rounded border border-pine/25 shrink-0"
                      />
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-brandgreen dark:text-amber">
                          Bukti pembayaran QRIS siap dikirim
                        </span>
                        <span className="block text-[11px] text-pine/70 dark:text-offwhite/70 truncate">
                          Tercantum otomatis pada invoice pesanan Anda
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setValue('bukti_pembayaran', '', { shouldValidate: true })
                      }
                      className="px-2.5 py-1 rounded border border-brandred text-brandred dark:border-amber dark:text-amber text-xs font-bold shrink-0"
                    >
                      Hapus
                    </button>
                  </div>
                )}
              </div>

              {/* Catatan Tambahan */}
              <div>
                <label
                  htmlFor="checkout-catatan"
                  className="block text-xs font-bold uppercase mb-1"
                >
                  Catatan tambahan (opsional)
                </label>
                <textarea
                  id="checkout-catatan"
                  rows={2}
                  placeholder="Jam rencana pengambilan atau catatan lain untuk petugas..."
                  {...register('catatan')}
                  className="w-full px-3 py-2 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/30 dark:border-offwhite/30 text-xs sm:text-sm"
                />
              </div>
            </form>

            {/* Footer Tombol Aksi Modal (Tetap Terlihat di Bawah) */}
            <div className="shrink-0 px-3.5 pt-3.5 pb-20 sm:p-4 bg-offwhite-card dark:bg-pine-surface border-t border-pine/15 dark:border-offwhite/15 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(false)}
                className="min-h-[42px] px-4 py-2 rounded border border-pine/30 dark:border-offwhite/30 text-xs sm:text-sm font-semibold"
              >
                Kembali ke keranjang
              </button>
              <button
                type="submit"
                form="form-checkout-pesanan"
                disabled={isSubmitting || uploadingImage}
                className="min-h-[44px] px-6 py-2.5 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine font-heading font-extrabold uppercase text-lg tracking-wide disabled:opacity-50"
              >
                {isSubmitting ? 'Memproses pesanan & invoice...' : 'Kirim pesanan & terbitkan invoice'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
