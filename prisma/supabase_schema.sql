-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "items" (
    "id" SERIAL NOT NULL,
    "nama" TEXT NOT NULL,
    "kategori" TEXT NOT NULL,
    "harga_per_hari" INTEGER NOT NULL,
    "harga_hari_2" INTEGER,
    "harga_hari_3_dst" INTEGER,
    "stok_total" INTEGER NOT NULL,
    "kondisi" TEXT NOT NULL DEFAULT 'Baik',
    "deskripsi" TEXT NOT NULL,
    "foto_url" TEXT NOT NULL DEFAULT '',
    "aktif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" SERIAL NOT NULL,
    "nama" TEXT NOT NULL,
    "whatsapp" TEXT NOT NULL,
    "catatan_internal" TEXT NOT NULL DEFAULT '',
    "dibuat_pada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" SERIAL NOT NULL,
    "kode" TEXT NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "tanggal_ambil" TEXT NOT NULL,
    "tanggal_kembali" TEXT NOT NULL,
    "durasi_hari" INTEGER NOT NULL,
    "subtotal" INTEGER NOT NULL,
    "deposit" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'MENUNGGU_KONFIRMASI',
    "alasan_penolakan" TEXT,
    "metode_penerimaan" TEXT NOT NULL DEFAULT 'AMBIL_DI_TOKO',
    "alamat_pengantaran" TEXT,
    "jenis_jaminan" TEXT NOT NULL DEFAULT 'KTP Asli',
    "opsi_pembayaran" TEXT NOT NULL DEFAULT 'QRIS',
    "bukti_pembayaran" TEXT NOT NULL DEFAULT '',
    "setuju_sk" BOOLEAN NOT NULL DEFAULT false,
    "setuju_sk_pada" TIMESTAMP(3),
    "catatan" TEXT,
    "direspons_oleh" INTEGER,
    "direspons_pada" TIMESTAMP(3),
    "dibuat_pada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" SERIAL NOT NULL,
    "order_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "qty" INTEGER NOT NULL,
    "harga_satuan" INTEGER NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_logs" (
    "id" SERIAL NOT NULL,
    "order_id" INTEGER NOT NULL,
    "user_id" INTEGER,
    "aksi" TEXT NOT NULL,
    "dari_status" TEXT,
    "ke_status" TEXT,
    "catatan" TEXT,
    "waktu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" SERIAL NOT NULL,
    "nomor" TEXT NOT NULL,
    "order_id" INTEGER NOT NULL,
    "token_publik" TEXT NOT NULL,
    "tanggal_terbit" TEXT NOT NULL,
    "jatuh_tempo" TEXT NOT NULL,
    "subtotal" INTEGER NOT NULL,
    "biaya_antar" INTEGER NOT NULL DEFAULT 0,
    "diskon" INTEGER NOT NULL DEFAULT 0,
    "deposit" INTEGER NOT NULL DEFAULT 0,
    "denda" INTEGER NOT NULL DEFAULT 0,
    "biaya_kerusakan" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL,
    "status_pembayaran" TEXT NOT NULL DEFAULT 'BELUM_DIBAYAR',
    "status_deposit" TEXT NOT NULL DEFAULT 'DITAHAN',
    "potongan_deposit" INTEGER NOT NULL DEFAULT 0,
    "alasan_potongan_deposit" TEXT,
    "jenis" TEXT NOT NULL DEFAULT 'UTAMA',
    "revisi_ke" INTEGER NOT NULL DEFAULT 0,
    "catatan_revisi" TEXT,
    "dibuat_oleh" INTEGER,
    "dibuat_pada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_items" (
    "id" SERIAL NOT NULL,
    "invoice_id" INTEGER NOT NULL,
    "deskripsi" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "harga_satuan" INTEGER NOT NULL,
    "jumlah_hari" INTEGER NOT NULL,
    "jumlah" INTEGER NOT NULL,

    CONSTRAINT "invoice_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" SERIAL NOT NULL,
    "invoice_id" INTEGER NOT NULL,
    "tanggal" TEXT NOT NULL,
    "nominal" INTEGER NOT NULL,
    "metode" TEXT NOT NULL,
    "bukti_bayar" TEXT NOT NULL DEFAULT '',
    "catatan" TEXT,
    "dicatat_oleh" INTEGER,
    "dibuat_pada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "returns" (
    "id" SERIAL NOT NULL,
    "order_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "qty" INTEGER NOT NULL,
    "tanggal_kembali_aktual" TEXT NOT NULL,
    "kondisi" TEXT NOT NULL,
    "catatan" TEXT,
    "denda" INTEGER NOT NULL DEFAULT 0,
    "biaya_kerusakan" INTEGER NOT NULL DEFAULT 0,
    "dibuat_pada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "nama" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'petugas',
    "no_hp" TEXT NOT NULL DEFAULT '',
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "dibuat_pada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "kunci" TEXT NOT NULL,
    "nilai" TEXT NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("kunci")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" SERIAL NOT NULL,
    "nama" TEXT NOT NULL,
    "urutan" INTEGER NOT NULL DEFAULT 0,
    "dibuat_pada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mp_categories" (
    "id" SERIAL NOT NULL,
    "nama" TEXT NOT NULL,
    "slug" TEXT NOT NULL,

    CONSTRAINT "mp_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mp_addresses" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "penerima" TEXT NOT NULL,
    "no_hp" TEXT NOT NULL,
    "alamat" TEXT NOT NULL,
    "kota" TEXT NOT NULL,
    "provinsi" TEXT NOT NULL,
    "kode_pos" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "mp_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mp_products" (
    "id" SERIAL NOT NULL,
    "seller_id" INTEGER NOT NULL,
    "category_id" INTEGER NOT NULL,
    "nama" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "deskripsi" TEXT NOT NULL,
    "harga" INTEGER NOT NULL,
    "stok" INTEGER NOT NULL DEFAULT 0,
    "kondisi" TEXT NOT NULL DEFAULT 'BARU',
    "lokasi" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'AKTIF',
    "terjual" INTEGER NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mp_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mp_product_images" (
    "id" SERIAL NOT NULL,
    "product_id" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "urutan" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "mp_product_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mp_cart_items" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "mp_cart_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mp_orders" (
    "id" SERIAL NOT NULL,
    "kode_order" TEXT NOT NULL,
    "buyer_id" INTEGER NOT NULL,
    "seller_id" INTEGER NOT NULL,
    "alamat_snapshot" TEXT NOT NULL,
    "kurir" TEXT NOT NULL,
    "ongkir" INTEGER NOT NULL,
    "subtotal" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'MENUNGGU_PEMBAYARAN',
    "no_resi" TEXT,
    "payment_status" TEXT NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mp_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mp_order_items" (
    "id" SERIAL NOT NULL,
    "order_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "nama_snapshot" TEXT NOT NULL,
    "harga_snapshot" INTEGER NOT NULL,
    "qty" INTEGER NOT NULL,

    CONSTRAINT "mp_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mp_payments" (
    "id" SERIAL NOT NULL,
    "order_id" INTEGER NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_ref" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "raw_payload" TEXT NOT NULL DEFAULT '{}',
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mp_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mp_reviews" (
    "id" SERIAL NOT NULL,
    "order_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "reviewer_id" INTEGER NOT NULL,
    "rating" INTEGER NOT NULL,
    "komentar" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mp_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mp_favorites" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mp_favorites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "orders_kode_key" ON "orders"("kode");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_nomor_key" ON "invoices"("nomor");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_token_publik_key" ON "invoices"("token_publik");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "categories_nama_key" ON "categories"("nama");

-- CreateIndex
CREATE UNIQUE INDEX "mp_categories_nama_key" ON "mp_categories"("nama");

-- CreateIndex
CREATE UNIQUE INDEX "mp_categories_slug_key" ON "mp_categories"("slug");

-- CreateIndex
CREATE INDEX "mp_addresses_user_id_idx" ON "mp_addresses"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "mp_products_slug_key" ON "mp_products"("slug");

-- CreateIndex
CREATE INDEX "mp_products_nama_idx" ON "mp_products"("nama");

-- CreateIndex
CREATE INDEX "mp_products_category_id_idx" ON "mp_products"("category_id");

-- CreateIndex
CREATE INDEX "mp_products_harga_idx" ON "mp_products"("harga");

-- CreateIndex
CREATE INDEX "mp_products_seller_id_idx" ON "mp_products"("seller_id");

-- CreateIndex
CREATE INDEX "mp_products_status_idx" ON "mp_products"("status");

-- CreateIndex
CREATE INDEX "mp_products_kondisi_idx" ON "mp_products"("kondisi");

-- CreateIndex
CREATE INDEX "mp_products_lokasi_idx" ON "mp_products"("lokasi");

-- CreateIndex
CREATE INDEX "mp_product_images_product_id_idx" ON "mp_product_images"("product_id");

-- CreateIndex
CREATE INDEX "mp_cart_items_user_id_idx" ON "mp_cart_items"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "mp_cart_items_user_id_product_id_key" ON "mp_cart_items"("user_id", "product_id");

-- CreateIndex
CREATE UNIQUE INDEX "mp_orders_kode_order_key" ON "mp_orders"("kode_order");

-- CreateIndex
CREATE INDEX "mp_orders_buyer_id_idx" ON "mp_orders"("buyer_id");

-- CreateIndex
CREATE INDEX "mp_orders_seller_id_idx" ON "mp_orders"("seller_id");

-- CreateIndex
CREATE INDEX "mp_orders_status_idx" ON "mp_orders"("status");

-- CreateIndex
CREATE INDEX "mp_order_items_order_id_idx" ON "mp_order_items"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "mp_payments_order_id_key" ON "mp_payments"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "mp_payments_provider_ref_key" ON "mp_payments"("provider_ref");

-- CreateIndex
CREATE INDEX "mp_reviews_product_id_idx" ON "mp_reviews"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "mp_reviews_order_id_product_id_reviewer_id_key" ON "mp_reviews"("order_id", "product_id", "reviewer_id");

-- CreateIndex
CREATE INDEX "mp_favorites_user_id_idx" ON "mp_favorites"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "mp_favorites_user_id_product_id_key" ON "mp_favorites"("user_id", "product_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_direspons_oleh_fkey" FOREIGN KEY ("direspons_oleh") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_logs" ADD CONSTRAINT "order_logs_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_logs" ADD CONSTRAINT "order_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_dibuat_oleh_fkey" FOREIGN KEY ("dibuat_oleh") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_dicatat_oleh_fkey" FOREIGN KEY ("dicatat_oleh") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_addresses" ADD CONSTRAINT "mp_addresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_products" ADD CONSTRAINT "mp_products_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_products" ADD CONSTRAINT "mp_products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "mp_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_product_images" ADD CONSTRAINT "mp_product_images_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "mp_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_cart_items" ADD CONSTRAINT "mp_cart_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_cart_items" ADD CONSTRAINT "mp_cart_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "mp_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_orders" ADD CONSTRAINT "mp_orders_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_orders" ADD CONSTRAINT "mp_orders_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_order_items" ADD CONSTRAINT "mp_order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "mp_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_order_items" ADD CONSTRAINT "mp_order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "mp_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_payments" ADD CONSTRAINT "mp_payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "mp_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_reviews" ADD CONSTRAINT "mp_reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "mp_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_reviews" ADD CONSTRAINT "mp_reviews_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "mp_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_reviews" ADD CONSTRAINT "mp_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_favorites" ADD CONSTRAINT "mp_favorites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mp_favorites" ADD CONSTRAINT "mp_favorites_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "mp_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

