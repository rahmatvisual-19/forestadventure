import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  addDaysToDateString,
  calculateDeposit,
  calculateDurationDays,
  calculateOrderSubtotal,
  getTodayDateString,
} from '../../shared/businessRules';
import { CartItem, CatalogItemDTO } from '../../shared/types';

const CART_STORAGE_KEY = 'atc_cart_items_v1';
const DATES_STORAGE_KEY = 'atc_rental_dates_v1';
const JAMINAN_STORAGE_KEY = 'atc_jenis_jaminan_v1';
const DELIVERY_STORAGE_KEY = 'atc_delivery_pref_v1';

export type MetodePenerimaan = 'AMBIL_DI_TOKO' | 'ANTAR_KE_LOKASI';

export const JAMINAN_OPTIONS = [
  'KTP Asli',
  'SIM A / C Asli',
  'Paspor Asli',
  'Kartu Pelajar / KTM + KK Asli',
] as const;

export type JenisJaminan = (typeof JAMINAN_OPTIONS)[number];

interface CartContextValue {
  today: string;
  tanggalAmbil: string;
  tanggalKembali: string;
  durasiHari: number;
  persentaseDeposit: number;
  setPersentaseDeposit: (n: number) => void;
  handleTanggalAmbilChange: (newAmbil: string) => void;
  handleTanggalKembaliChange: (newKembali: string) => void;
  handleDurasiChange: (days: number) => void;
  cart: CartItem[];
  totalCartItems: number;
  subtotalNormal: number;
  subtotalSewa: number;
  totalHematDiskon: number;
  depositNominal: number;
  totalBayarSaatAmbil: number;
  jenisJaminan: string;
  setJenisJaminan: (doc: string) => void;
  metodePenerimaan: MetodePenerimaan;
  setMetodePenerimaan: (m: MetodePenerimaan) => void;
  alamatPengantaran: string;
  setAlamatPengantaran: (addr: string) => void;
  addToCart: (item: CatalogItemDTO) => void;
  updateCartQty: (itemId: number, delta: number) => void;
  setCartItemQty: (itemId: number, qty: number) => void;
  removeCartItem: (itemId: number) => void;
  replaceCartItem: (oldItemId: number, newItem: CatalogItemDTO) => void;
  syncCartStock: (items: CatalogItemDTO[]) => void;
  clearCart: () => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  isCheckoutOpen: boolean;
  setIsCheckoutOpen: (open: boolean) => void;
  createdOrderSuccess: any | null;
  setCreatedOrderSuccess: (order: any | null) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const today = useMemo(() => getTodayDateString(), []);
  const defaultAmbil = useMemo(() => addDaysToDateString(today, 1), [today]);
  const defaultKembali = useMemo(() => addDaysToDateString(today, 4), [today]);

  const [tanggalAmbil, setTanggalAmbil] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(DATES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.ambil && parsed.ambil >= today) return parsed.ambil;
      }
    } catch {
      // Abaikan
    }
    return defaultAmbil;
  });

  const [tanggalKembali, setTanggalKembali] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(DATES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.kembali && parsed.kembali > tanggalAmbil) return parsed.kembali;
      }
    } catch {
      // Abaikan
    }
    return defaultKembali;
  });

  const [persentaseDeposit, setPersentaseDeposit] = useState<number>(0);

  const [jenisJaminan, setJenisJaminan] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(JAMINAN_STORAGE_KEY);
      if (saved && saved.trim()) return saved;
    } catch {
      // Abaikan
    }
    return JAMINAN_OPTIONS[0];
  });

  useEffect(() => {
    try {
      localStorage.setItem(JAMINAN_STORAGE_KEY, jenisJaminan);
    } catch {
      // Abaikan
    }
  }, [jenisJaminan]);

  const [metodePenerimaan, setMetodePenerimaan] = useState<MetodePenerimaan>(() => {
    try {
      const raw = localStorage.getItem(DELIVERY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.metode === 'ANTAR_KE_LOKASI' || parsed.metode === 'AMBIL_DI_TOKO') {
          return parsed.metode;
        }
      }
    } catch {
      // Abaikan
    }
    return 'AMBIL_DI_TOKO';
  });

  const [alamatPengantaran, setAlamatPengantaran] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(DELIVERY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.alamat === 'string') return parsed.alamat;
      }
    } catch {
      // Abaikan
    }
    return '';
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        DELIVERY_STORAGE_KEY,
        JSON.stringify({ metode: metodePenerimaan, alamat: alamatPengantaran })
      );
    } catch {
      // Abaikan
    }
  }, [metodePenerimaan, alamatPengantaran]);

  const handleTanggalAmbilChange = (newAmbil: string) => {
    const currentDuration = calculateDurationDays(tanggalAmbil, tanggalKembali);
    setTanggalAmbil(newAmbil);
    if (tanggalKembali <= newAmbil) {
      setTanggalKembali(addDaysToDateString(newAmbil, Math.max(1, currentDuration)));
    }
  };

  const handleTanggalKembaliChange = (newKembali: string) => {
    if (newKembali <= tanggalAmbil) {
      setTanggalKembali(addDaysToDateString(tanggalAmbil, 1));
    } else {
      setTanggalKembali(newKembali);
    }
  };

  const handleDurasiChange = (days: number) => {
    const clamped = Math.max(1, Math.min(30, Math.floor(days)));
    setTanggalKembali(addDaysToDateString(tanggalAmbil, clamped));
  };

  useEffect(() => {
    try {
      localStorage.setItem(
        DATES_STORAGE_KEY,
        JSON.stringify({ ambil: tanggalAmbil, kembali: tanggalKembali })
      );
    } catch {
      // Abaikan
    }
  }, [tanggalAmbil, tanggalKembali]);

  const durasiHari = useMemo(() => {
    try {
      return calculateDurationDays(tanggalAmbil, tanggalKembali);
    } catch {
      return 1;
    }
  }, [tanggalAmbil, tanggalKembali]);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [createdOrderSuccess, setCreatedOrderSuccess] = useState<any | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Abaikan
    }
  }, [cart]);

  const addToCart = (item: CatalogItemDTO) => {
    if (item.stok_tersedia <= 0) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.item_id === item.id);
      if (existing) {
        if (existing.qty >= item.stok_tersedia) return prev;
        return prev.map((c) =>
          c.item_id === item.id
            ? { ...c, qty: c.qty + 1, stok_tersedia: item.stok_tersedia }
            : c
        );
      }
      return [
        ...prev,
        {
          item_id: item.id,
          nama: item.nama,
          kategori: item.kategori,
          harga_per_hari: item.harga_per_hari,
          harga_hari_2: item.harga_hari_2 ?? null,
          harga_hari_3_dst: item.harga_hari_3_dst ?? null,
          qty: 1,
          stok_tersedia: item.stok_tersedia,
        },
      ];
    });
  };

  const updateCartQty = (itemId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.item_id !== itemId) return c;
          const nextQty = Math.min(c.stok_tersedia, c.qty + delta);
          return { ...c, qty: nextQty };
        })
        .filter((c) => c.qty > 0)
    );
  };

  const setCartItemQty = (itemId: number, qty: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.item_id !== itemId) return c;
          if (qty <= 0) return { ...c, qty: 0 };
          const clamped = Math.max(1, Math.min(c.stok_tersedia, Math.round(qty)));
          return { ...c, qty: clamped };
        })
        .filter((c) => c.qty > 0)
    );
  };

  const removeCartItem = (itemId: number) => {
    setCart((prev) => prev.filter((c) => c.item_id !== itemId));
  };

  const replaceCartItem = (oldItemId: number, newItem: CatalogItemDTO) => {
    if (oldItemId === newItem.id || newItem.stok_tersedia <= 0) return;
    setCart((prev) => {
      const oldEntry = prev.find((c) => c.item_id === oldItemId);
      const oldQty = oldEntry?.qty || 1;
      const targetExists = prev.find((c) => c.item_id === newItem.id);

      if (targetExists) {
        return prev
          .filter((c) => c.item_id !== oldItemId)
          .map((c) =>
            c.item_id === newItem.id
              ? {
                ...c,
                nama: newItem.nama,
                kategori: newItem.kategori,
                harga_per_hari: newItem.harga_per_hari,
                harga_hari_2: newItem.harga_hari_2 ?? null,
                harga_hari_3_dst: newItem.harga_hari_3_dst ?? null,
                stok_tersedia: newItem.stok_tersedia,
                qty: Math.min(newItem.stok_tersedia, c.qty + oldQty),
              }
              : c
          );
      }

      return prev.map((c) =>
        c.item_id === oldItemId
          ? {
            item_id: newItem.id,
            nama: newItem.nama,
            kategori: newItem.kategori,
            harga_per_hari: newItem.harga_per_hari,
            harga_hari_2: newItem.harga_hari_2 ?? null,
            harga_hari_3_dst: newItem.harga_hari_3_dst ?? null,
            stok_tersedia: newItem.stok_tersedia,
            qty: Math.min(newItem.stok_tersedia, Math.max(1, oldQty)),
          }
          : c
      );
    });
  };

  const syncCartStock = useCallback((items: CatalogItemDTO[]) => {
    if (!items || items.length === 0) return;
    const byId = new Map(items.map((i) => [i.id, i]));
    const byName = new Map(items.map((i) => [i.nama.trim().toLowerCase(), i]));

    setCart((prev) => {
      if (prev.length === 0) return prev;
      const merged = new Map<number, CartItem>();
      for (const c of prev) {
        const matched = byId.get(c.item_id) ?? byName.get(c.nama.trim().toLowerCase());
        if (!matched) continue;
        const maxStock = Math.max(0, matched.stok_tersedia);
        if (maxStock <= 0) continue;
        const existing = merged.get(matched.id);
        const nextQty = Math.min(maxStock, (existing ? existing.qty : 0) + Math.max(1, c.qty));
        merged.set(matched.id, {
          item_id: matched.id,
          nama: matched.nama,
          kategori: matched.kategori,
          harga_per_hari: matched.harga_per_hari,
          harga_hari_2: matched.harga_hari_2 ?? null,
          harga_hari_3_dst: matched.harga_hari_3_dst ?? null,
          qty: nextQty,
          stok_tersedia: maxStock,
        });
      }

      const next = Array.from(merged.values());
      const unchanged =
        next.length === prev.length &&
        next.every(
          (n, idx) =>
            n.item_id === prev[idx].item_id &&
            n.nama === prev[idx].nama &&
            n.kategori === prev[idx].kategori &&
            n.harga_per_hari === prev[idx].harga_per_hari &&
            (n.harga_hari_2 ?? null) === (prev[idx].harga_hari_2 ?? null) &&
            (n.harga_hari_3_dst ?? null) === (prev[idx].harga_hari_3_dst ?? null) &&
            n.qty === prev[idx].qty &&
            n.stok_tersedia === prev[idx].stok_tersedia
        );
      return unchanged ? prev : next;
    });
  }, []);

  const clearCart = () => {
    setCart([]);
    setAlamatPengantaran('');
    setMetodePenerimaan('AMBIL_DI_TOKO');
  };

  const totalCartItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty, 0),
    [cart]
  );

  const subtotalNormal = useMemo(
    () => cart.reduce((sum, item) => sum + item.harga_per_hari * item.qty * durasiHari, 0),
    [cart, durasiHari]
  );

  const subtotalSewa = useMemo(() => {
    if (cart.length === 0) return 0;
    return calculateOrderSubtotal(
      cart.map((c) => ({
        harga_per_hari: c.harga_per_hari,
        harga_hari_2: c.harga_hari_2,
        harga_hari_3_dst: c.harga_hari_3_dst,
        qty: c.qty,
      })),
      durasiHari
    );
  }, [cart, durasiHari]);

  const totalHematDiskon = Math.max(0, subtotalNormal - subtotalSewa);

  const depositNominal = 0;

  const totalBayarSaatAmbil = subtotalSewa;

  return (
    <CartContext.Provider
      value={{
        today,
        tanggalAmbil,
        tanggalKembali,
        durasiHari,
        persentaseDeposit,
        setPersentaseDeposit,
        handleTanggalAmbilChange,
        handleTanggalKembaliChange,
        handleDurasiChange,
        cart,
        totalCartItems,
        subtotalNormal,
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
        addToCart,
        updateCartQty,
        setCartItemQty,
        removeCartItem,
        replaceCartItem,
        syncCartStock,
        clearCart,
        isCartOpen,
        setIsCartOpen,
        isCheckoutOpen,
        setIsCheckoutOpen,
        createdOrderSuccess,
        setCreatedOrderSuccess,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart harus digunakan di dalam CartProvider');
  }
  return ctx;
}
