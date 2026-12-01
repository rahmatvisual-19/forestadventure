# DESIGN.md: Adventure Time Camp (ERP-CAMP-2026)

> Reading this as: E-commerce catalog and operational ERP/CRM web app for outdoor camping equipment rental customers and internal staff (owner, admin, field officer), in a bold utilitarian outdoor retail style (nike.com catalog clarity meets outdoor pine aesthetic), dial `ENERGY 2 / RHYTHM 2 / MOTION 1`.

## 1. Identitas & Karakter Brand
- **Nama Usaha**: Adventure Time Camp
- **Kode Proyek**: ERP-CAMP-2026
- **Kepribadian**: Tegas, jujur, fungsional, dan siap pakai di lapangan. Mengutamakan kejelasan ketersediaan stok per tanggal dan kecepatan pemesanan tanpa ornamen yang mengganggu.
- **Dial**: `ENERGY 2 / RHYTHM 2 / MOTION 1`

## 2. Palet Warna (Maksimal 3 Warna Inti + 1 Aksen + Semantik Status)
- **Pine (`#12291c`)**: Warna utama brand, hero surface, navigasi utama, dan tombol aksi primer. Memberikan karakter hutan pinus pegunungan dan kontras tinggi di atas off-white.
- **Off-White (`#f5f6f1`)**: Warna latar utama mode terang dan teks utama di atas permukaan pine. Lebih hangat dan nyaman di mata dibanding putih murni.
- **Amber (`#f2b01e`)**: Satu aksen terarah untuk penanda stok menipis (`<= 3`), badge perhatian, dan sorotan fokus penting.
- **Hijau Semantik (`#2e7d46`)**: Status tersedia, pesanan dikonfirmasi, selesai, dan pembayaran lunas.
- **Merah Semantik (`#b3341f`)**: Status stok habis (`0`), pesanan ditolak/terlambat, bentrok jadwal, dan pesan validasi error.
- **Mode Gelap**: Mengikuti `prefers-color-scheme: dark` secara otomatis dengan dukungan tombol pengalih tema (Terang / Gelap / Sistem) menggunakan permukaan pine gelap `#0b1911` dan kartu `#132a1d`.

## 3. Tipografi
- **Judul & Angka Utama (`Barlow Condensed`)**: Uppercase, tebal (`700`/`800`), ukuran sangat besar pada hero dan judul bagian untuk menciptakan hierarki katalog olahraga/outdoor yang tegas seperti referensi nike.com.
- **Isi & Data Tabel (`Inter`)**: Ukuran proporsional, keterbacaan tinggi pada layar 360 px hingga desktop, dengan `tabular-nums` pada seluruh nominal Rupiah, kuantitas, dan tanggal agar sejajar di tabel dan ringkasan biaya.

## 4. Alasan Keputusan Visual (R-31)
- **Mengapa warna ini?** Kombinasi Pine `#12291c` dan Off-White `#f5f6f1` mencerminkan nuansa alam terbuka sekaligus menjaga rasio kontras di atas standar WCAG AA (>12:1 untuk teks utama), sedangkan Amber `#f2b01e` dikhususkan untuk sinyal stok menipis dan fokus aksi.
- **Mengapa tata letak ini?** Menggabungkan hero ringkas dengan bar filter tanggal sticky dan grid katalog langsung di halaman utama agar pelanggan dapat memeriksa stok tanggal sewa dan memesan dalam satu alur tanpa berpindah halaman.
- **Mengapa tipografi ini?** `Barlow Condensed` uppercase memberikan ketegasan visual khas ritel perlengkapan aktivitas luar ruang, sementara `Inter` menjaga kejelasan baca pada form checkout, tabel admin, dan dokumen invoice A4.
- **Mengapa jarak/spasi ini?** Halaman pelanggan memakai ruang kosong struktural yang lega untuk memisahkan hero, filter sticky, dan grid produk, sedangkan panel admin memakai kepadatan tinggi agar 6-8 kolom tabel pesanan dan rincian biaya terbaca dalam satu layar.
- **Mengapa menggunakan kartu?** Kartu produk di katalog memisahkan foto/ikon SVG alat, badge stok per tanggal, harga harian, dan tombol tambah secara konsisten di layar 360 px (1 kolom) hingga desktop (3-4 kolom).
- **Mengapa ilustrasi/ikon ini?** Siluet pegunungan berlapis SVG pada hero memperkuat tema perkemahan tanpa membebani waktu muat, dan ilustrasi lini SVG khusus per kategori alat (tenda, carrier, sleeping bag, kompor, headlamp, kursi) memastikan setiap kartu produk memiliki representasi visual nyata yang relevan.
- **Mengapa gerak/animasi ini (`MOTION 1`)?** Transisi hanya digunakan pada drawer keranjang slide-in dan perubahan state hover/fokus untuk memandu perhatian pengguna, serta dinonaktifkan sepenuhnya ketika `prefers-reduced-motion: reduce` aktif.
