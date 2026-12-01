# Forest Adventure Design System

Dokumen ini menjadi acuan visual dan komponen untuk seluruh halaman sisi pembeli di Forest Adventure (sewa & jual beli perlengkapan camping).

## 1. Arah Brand & Design Read
- **Design Read:** Etalase sewa & jual beli alat camping untuk pendaki dan pegiat alam Indonesia, dengan bahasa visual buku panduan ekspedisi yang tangguh, hangat, dan jujur.
- **Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 1`
  - **ENERGY 2 (Seimbang):** kontras tegas antara hijau hutan pekat dan aksen mustard api unggun, tanpa kilau neon atau gradien berlebihan.
  - **RHYTHM 2 (Terstruktur dengan variasi terukur):** komposisi bagian mengikuti kebutuhan konten (hero editorial, strip ringkas, grid produk, langkah sewa).
  - **MOTION 1 (Halus & fungsional):** transisi 200-360 ms (`ease-out`) hanya pada interaksi, toast, dan modal; menghormati `prefers-reduced-motion`.
- **Alasan Keputusan Utama (R-31):**
  - **Warna:** Hijau hutan (`#12291c`) membangun identitas alam dan kepercayaan; mustard hangat (`#f2b01e`) memisahkan CTA utama secara jelas; krem hangat (`#f7f5ef`) menjaga kenyamanan baca di layar luar ruangan.
  - **Tipografi:** `Barlow Condensed` (600, 700, 800) memberi karakter tajuk poster outdoor yang tegas; `Plus Jakarta Sans` (400, 500, 600, 700) memberi keterbacaan tinggi untuk deskripsi dan angka harga Bahasa Indonesia tanpa jatuh ke default Inter/Roboto.
  - **Radius:** Hirarki radius 3 tingkat (`6px` tombol/input, `10px` kartu, `14px` modal/drawer) dan pill hanya untuk badge status/penghitung.
  - **Shadow:** Maksimal 3 tingkat halus (`--shadow-sm`, `--shadow-md`, `--shadow-lg`) agar kartu tetap menapak dan hanya elemen melayang/modal yang terangkat.
  - **Ikon:** Satu set SVG konsisten (`lucide-react` stroke 2px), tanpa emoji sebagai ikon UI.

## 2. Verifikasi Kontras WCAG AA (Dihitung via `contrast-check.py`)

| Pasangan Warna (Teks di atas Latar) | Rasio | Teks Biasa (4.5:1) | Teks Besar (3.0:1) |
|---|---|---|---|
| `#12291c` di `#f7f5ef` (Teks utama Light) | 14.17:1 | PASS | PASS |
| `#525b52` di `#f7f5ef` (Teks sekunder Light) | 6.47:1 | PASS | PASS |
| `#12291c` di `#f2b01e` (CTA Utama Amber) | 8.09:1 | PASS | PASS |
| `#f7f5ef` di `#12291c` (Navbar & Tombol Pine) | 14.17:1 | PASS | PASS |
| `#f7f5ef` di `#0b1911` (Teks utama Dark) | 16.59:1 | PASS | PASS |
| `#c4cbc2` di `#183524` (Teks sekunder Dark) | 8.05:1 | PASS | PASS |
| `#ffffff` di `#25663b` (Badge Tersedia / Sukses) | 6.90:1 | PASS | PASS |
| `#ffffff` di `#b3341f` (Badge Habis / Error) | 6.13:1 | PASS | PASS |
| `#f2b01e` di `#12291c` (Tautan aktif di Navbar) | 8.09:1 | PASS | PASS |

## 3. Arsitektur Token 3 Lapis (`src/client/styles/design-tokens.css`)
1. **Primitive (`--primitive-*`)**: nilai mentah warna, font, ukuran fluid (`clamp()`), spacing 4/8 px, radius, shadow, z-index, durasi motion.
2. **Semantic (`--surface-*`, `--text-*`, `--accent-*`, `--status-*`, `--border-*`)**: memetakan peran warna untuk Light Mode dan `.dark` Mode.
3. **Component (`--comp-*`)**: tinggi tap target tombol (`44px`), radius kartu, latar input, warna navbar dan footer.

## 4. Pustaka Komponen Bersama (`src/client/components/ui/`)
- **`Button`**: varian `primary` (amber), `secondary` (pine), `ghost`, `danger`; ukuran `sm`/`md`/`lg` (semua tap target >= 44px pada `md`/`lg`); state `loading` dan `disabled`.
- **`Badge`**: varian `sewa`, `beli`, `bekas`, `tersedia`, `terbatas`, `habis`, `netral`.
- **`InputField`**: input + `<label htmlFor>` terhubung + helper text + pesan error dengan `aria-invalid` & `aria-describedby`.
- **`Stepper`**: kontrol `-` / nilai / `+` dengan `min`, `max`, dan tap target 44x44 px.
- **`ToastProvider` / `useToast`**: notifikasi ringan (`aria-live="polite"`) untuk aksi keranjang/salin/simpan.
- **`Skeleton`**: `SkeletonCard` & `SkeletonLine` untuk state loading yang tidak melompat (CLS < 0.1).
- **`EmptyState`**: state kosong/error informatif lengkap dengan penyebab dan tombol aksi berikutnya.
- **`Breadcrumb`**: navigasi jejak halaman dalam (`/katalog`, `/marketplace`, `/cek-pesanan`).
- **`FloatingWhatsApp`**: tombol WhatsApp melayang dengan label teks `"Chat WhatsApp"`, tersembunyi otomatis saat drawer keranjang atau modal checkout terbuka agar tidak mengalihkan fokus.

## 5. Standar Lintas Halaman
- **Skip to content**: tautan `"Lewati ke konten utama"` di paling atas `CustomerShell` menuju `<main id="konten-utama">`.
- **Keyboard & Focus**: seluruh elemen interaktif memiliki `:focus-visible` kontras tinggi (`2px solid #f2b01e`), dialog/modal dapat ditutup dengan tombol `Escape`.
- **Responsive Mobile-First**: tanpa scroll horizontal di 360-1440 px, tap target >= 44x44 px, jarak bawah aman terhadap watermark Netlify.
- **SEO Dasar**: `lang="id"`, meta description, canonical, Open Graph (`og:locale="id_ID"`), Twitter Card, dan favicon lengkap di `index.html`.
