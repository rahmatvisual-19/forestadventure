import { prisma } from '../db';
import { comparePassword, hashPassword } from '../auth';
import { ApiError, signMpToken } from './middleware';
import { CrudAction, parseStoredPagePermissionsMap } from '../../shared/permissions';

async function canManageAllMarketplaceProducts(
  userId?: number,
  actorRole?: string,
  action: CrudAction = 'read'
): Promise<boolean> {
  if (!userId) return actorRole === 'admin';
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, aktif: true, akses_halaman: true },
  });
  if (!u || !u.aktif) return false;
  const map = parseStoredPagePermissionsMap(u.akses_halaman, u.role);
  return Boolean(map.jual_beli?.includes(action));
}
import {
  COURIER_OPTIONS,
  calculatePaymentExpiresAt,
  calculateSellerOrderTotals,
  canTransitionMpOrderStatus,
  createUniqueSlug,
  generateMpOrderCode,
  isOrderPaymentExpired,
  sanitizeText,
} from './rules';
import { getPaymentProvider } from './paymentProvider';
import { getStorageProvider, MAX_IMAGES_PER_PRODUCT, UploadedFilePayload } from './storage';

// ============================================================================
// AUTH MARKETPLACE
// ============================================================================

export async function registerMpUser(input: {
  nama: string;
  email: string;
  password: string;
  no_hp: string;
  role: 'buyer' | 'seller';
}) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new ApiError(409, 'Email sudah terdaftar. Silakan masuk atau gunakan email lain.');
  }

  const password_hash = await hashPassword(input.password);
  const user = await prisma.user.create({
    data: {
      nama: sanitizeText(input.nama),
      email,
      password_hash,
      no_hp: sanitizeText(input.no_hp),
      role: input.role || 'seller',
      aktif: true,
    },
  });

  const token = signMpToken({
    id: user.id,
    nama: user.nama,
    email: user.email,
    role: user.role,
  });

  return {
    token,
    user: {
      id: user.id,
      nama: user.nama,
      email: user.email,
      no_hp: user.no_hp,
      role: user.role,
    },
  };
}

export async function loginMpUser(input: { email: string; password: string }) {
  const email = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.aktif) {
    throw new ApiError(401, 'Email atau kata sandi salah.');
  }
  const ok = await comparePassword(input.password, user.password_hash);
  if (!ok) {
    throw new ApiError(401, 'Email atau kata sandi salah.');
  }

  const token = signMpToken({
    id: user.id,
    nama: user.nama,
    email: user.email,
    role: user.role,
  });

  return {
    token,
    user: {
      id: user.id,
      nama: user.nama,
      email: user.email,
      no_hp: user.no_hp,
      role: user.role,
    },
  };
}

export async function getMpUserProfile(userId: number) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, nama: true, email: true, no_hp: true, role: true, dibuat_pada: true },
  });
  if (!user) throw new ApiError(404, 'Pengguna tidak ditemukan.');
  return user;
}

// ============================================================================
// KATEGORI & ALAMAT
// ============================================================================

export async function listMpCategories() {
  return prisma.mpCategory.findMany({
    orderBy: { nama: 'asc' },
    include: {
      _count: {
        select: {
          products: {
            where: { deleted_at: null, status: 'AKTIF' },
          },
        },
      },
    },
  });
}

export async function listMpAddresses(userId: number) {
  return prisma.mpAddress.findMany({
    where: { user_id: userId },
    orderBy: [{ is_default: 'desc' }, { id: 'desc' }],
  });
}

export async function createMpAddress(
  userId: number,
  input: {
    penerima: string;
    no_hp: string;
    alamat: string;
    kota: string;
    provinsi: string;
    kode_pos: string;
    is_default?: boolean;
  }
) {
  return prisma.$transaction(async (tx) => {
    if (input.is_default) {
      await tx.mpAddress.updateMany({
        where: { user_id: userId },
        data: { is_default: false },
      });
    }
    return tx.mpAddress.create({
      data: {
        user_id: userId,
        penerima: sanitizeText(input.penerima),
        no_hp: sanitizeText(input.no_hp),
        alamat: sanitizeText(input.alamat),
        kota: sanitizeText(input.kota),
        provinsi: sanitizeText(input.provinsi),
        kode_pos: sanitizeText(input.kode_pos),
        is_default: Boolean(input.is_default),
      },
    });
  });
}

// ============================================================================
// PRODUK
// ============================================================================

function computeRatingStats(reviews: Array<{ rating: number }>) {
  if (!reviews || reviews.length === 0) {
    return { rating_avg: 0, review_count: 0 };
  }
  const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
  return {
    rating_avg: Math.round((sum / reviews.length) * 10) / 10,
    review_count: reviews.length,
  };
}

export async function listMpProducts(
  query: {
    q?: string;
    category?: string;
    minPrice?: number;
    maxPrice?: number;
    condition?: 'BARU' | 'BEKAS';
    location?: string;
    sort: 'terbaru' | 'harga_terendah' | 'harga_tertinggi' | 'terpopuler';
    page: number;
    limit: number;
    sellerId?: number;
    includeInactive?: 'true' | 'false';
  },
  currentUserId?: number,
  currentUserRole?: string
) {
  const where: any = {
    deleted_at: null,
  };

  // Pemilik sendiri atau staf dengan izin halaman 'jual_beli' boleh melihat produk nonaktif/habis
  const hasMpAdmin = await canManageAllMarketplaceProducts(currentUserId, currentUserRole);
  const allowInactive =
    query.includeInactive === 'true' &&
    (hasMpAdmin ||
      (query.sellerId !== undefined &&
        currentUserId !== undefined &&
        query.sellerId === currentUserId));

  if (!allowInactive) {
    where.status = 'AKTIF';
  }

  if (query.sellerId) {
    where.seller_id = query.sellerId;
  }

  if (query.q) {
    const qClean = sanitizeText(query.q);
    where.OR = [
      { nama: { contains: qClean } },
      { deskripsi: { contains: qClean } },
      { lokasi: { contains: qClean } },
    ];
  }

  if (query.category) {
    const asNum = Number(query.category);
    if (Number.isInteger(asNum) && asNum > 0) {
      where.category_id = asNum;
    } else {
      where.category = { slug: query.category.trim().toLowerCase() };
    }
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    where.harga = {};
    if (query.minPrice !== undefined) where.harga.gte = query.minPrice;
    if (query.maxPrice !== undefined) where.harga.lte = query.maxPrice;
  }

  if (query.condition) {
    where.kondisi = query.condition;
  }

  if (query.location) {
    where.lokasi = { contains: sanitizeText(query.location) };
  }

  let orderBy: any = { created_at: 'desc' };
  if (query.sort === 'harga_terendah') orderBy = { harga: 'asc' };
  else if (query.sort === 'harga_tertinggi') orderBy = { harga: 'desc' };
  else if (query.sort === 'terpopuler') orderBy = [{ terjual: 'desc' }, { created_at: 'desc' }];

  const skip = (query.page - 1) * query.limit;

  const [total, rows, favRows] = await Promise.all([
    prisma.mpProduct.count({ where }),
    prisma.mpProduct.findMany({
      where,
      orderBy,
      skip,
      take: query.limit,
      include: {
        category: true,
        seller: { select: { id: true, nama: true, no_hp: true } },
        images: { orderBy: { urutan: 'asc' } },
        reviews: { select: { rating: true } },
      },
    }),
    currentUserId
      ? prisma.mpFavorite.findMany({
          where: { user_id: currentUserId },
          select: { product_id: true },
        })
      : Promise.resolve([]),
  ]);

  const favSet = new Set(favRows.map((f) => f.product_id));

  const items = rows.map((p) => {
    const stats = computeRatingStats(p.reviews);
    return {
      id: p.id,
      seller_id: p.seller_id,
      category_id: p.category_id,
      nama: p.nama,
      slug: p.slug,
      deskripsi: p.deskripsi,
      harga: p.harga,
      stok: p.stok,
      kondisi: p.kondisi,
      lokasi: p.lokasi,
      status: p.status,
      terjual: p.terjual,
      created_at: p.created_at,
      updated_at: p.updated_at,
      category: p.category,
      seller: p.seller,
      images: p.images,
      rating_avg: stats.rating_avg,
      review_count: stats.review_count,
      is_favorite: favSet.has(p.id),
    };
  });

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getMpProductDetail(productId: number, currentUserId?: number) {
  const product = await prisma.mpProduct.findFirst({
    where: { id: productId, deleted_at: null },
    include: {
      category: true,
      seller: { select: { id: true, nama: true, no_hp: true, dibuat_pada: true } },
      images: { orderBy: { urutan: 'asc' } },
      reviews: {
        orderBy: { created_at: 'desc' },
        include: {
          reviewer: { select: { id: true, nama: true } },
        },
      },
    },
  });

  if (!product) {
    throw new ApiError(404, 'Produk tidak ditemukan.');
  }

  const fav = currentUserId
    ? await prisma.mpFavorite.findUnique({
        where: { user_id_product_id: { user_id: currentUserId, product_id: product.id } },
      })
    : null;

  const stats = computeRatingStats(product.reviews);

  return {
    ...product,
    rating_avg: stats.rating_avg,
    review_count: stats.review_count,
    is_favorite: Boolean(fav),
  };
}

export async function createMpProduct(
  sellerId: number,
  input: {
    nama: string;
    deskripsi: string;
    category_id: number;
    harga: number;
    stok: number;
    kondisi: 'BARU' | 'BEKAS';
    lokasi: string;
    status?: 'AKTIF' | 'NONAKTIF' | 'HABIS';
  }
) {
  const category = await prisma.mpCategory.findUnique({ where: { id: input.category_id } });
  if (!category) {
    throw new ApiError(400, 'Kategori produk tidak ditemukan.');
  }

  const finalStatus = input.stok === 0 ? 'HABIS' : input.status || 'AKTIF';

  return prisma.mpProduct.create({
    data: {
      seller_id: sellerId,
      category_id: input.category_id,
      nama: sanitizeText(input.nama),
      slug: createUniqueSlug(input.nama),
      deskripsi: sanitizeText(input.deskripsi),
      harga: input.harga,
      stok: input.stok,
      kondisi: input.kondisi,
      lokasi: sanitizeText(input.lokasi),
      status: finalStatus,
    },
    include: {
      category: true,
      images: { orderBy: { urutan: 'asc' } },
      seller: { select: { id: true, nama: true, no_hp: true } },
    },
  });
}

export async function updateMpProduct(
  sellerId: number,
  productId: number,
  input: Partial<{
    nama: string;
    deskripsi: string;
    category_id: number;
    harga: number;
    stok: number;
    kondisi: 'BARU' | 'BEKAS';
    lokasi: string;
    status: 'AKTIF' | 'NONAKTIF' | 'HABIS';
  }>,
  actorRole?: string
) {
  const existing = await prisma.mpProduct.findFirst({
    where: { id: productId, deleted_at: null },
  });
  if (!existing) {
    throw new ApiError(404, 'Produk tidak ditemukan.');
  }
  if (existing.seller_id !== sellerId && !(await canManageAllMarketplaceProducts(sellerId, actorRole, 'update'))) {
    throw new ApiError(403, 'Anda tidak memiliki izin mengubah produk milik penjual lain.');
  }

  if (input.category_id !== undefined) {
    const category = await prisma.mpCategory.findUnique({ where: { id: input.category_id } });
    if (!category) throw new ApiError(400, 'Kategori produk tidak ditemukan.');
  }

  const nextStok = input.stok !== undefined ? input.stok : existing.stok;
  let nextStatus = input.status !== undefined ? input.status : existing.status;
  if (nextStok === 0 && nextStatus === 'AKTIF') {
    nextStatus = 'HABIS';
  }

  return prisma.mpProduct.update({
    where: { id: productId },
    data: {
      ...(input.nama !== undefined ? { nama: sanitizeText(input.nama) } : {}),
      ...(input.deskripsi !== undefined ? { deskripsi: sanitizeText(input.deskripsi) } : {}),
      ...(input.category_id !== undefined ? { category_id: input.category_id } : {}),
      ...(input.harga !== undefined ? { harga: input.harga } : {}),
      ...(input.stok !== undefined ? { stok: input.stok } : {}),
      ...(input.kondisi !== undefined ? { kondisi: input.kondisi } : {}),
      ...(input.lokasi !== undefined ? { lokasi: sanitizeText(input.lokasi) } : {}),
      status: nextStatus,
    },
    include: {
      category: true,
      images: { orderBy: { urutan: 'asc' } },
      seller: { select: { id: true, nama: true, no_hp: true } },
    },
  });
}

export async function softDeleteMpProduct(
  sellerId: number,
  productId: number,
  actorRole?: string
) {
  const existing = await prisma.mpProduct.findFirst({
    where: { id: productId, deleted_at: null },
  });
  if (!existing) {
    throw new ApiError(404, 'Produk tidak ditemukan.');
  }
  if (existing.seller_id !== sellerId && !(await canManageAllMarketplaceProducts(sellerId, actorRole, 'delete'))) {
    throw new ApiError(403, 'Anda tidak memiliki izin menghapus produk milik penjual lain.');
  }

  await prisma.$transaction([
    prisma.mpProduct.update({
      where: { id: productId },
      data: { deleted_at: new Date(), status: 'NONAKTIF' },
    }),
    prisma.mpCartItem.deleteMany({ where: { product_id: productId } }),
  ]);

  return { deleted: true, id: productId };
}

export async function uploadMpProductImages(
  sellerId: number,
  productId: number,
  files: UploadedFilePayload[],
  actorRole?: string
) {
  const product = await prisma.mpProduct.findFirst({
    where: { id: productId, deleted_at: null },
    include: { images: { orderBy: { urutan: 'asc' } } },
  });
  if (!product) {
    throw new ApiError(404, 'Produk tidak ditemukan.');
  }
  if (product.seller_id !== sellerId && !(await canManageAllMarketplaceProducts(sellerId, actorRole, 'update'))) {
    throw new ApiError(403, 'Anda tidak memiliki izin mengunggah foto untuk produk ini.');
  }
  if (!files || files.length === 0) {
    throw new ApiError(400, 'Pilih minimal 1 file gambar untuk diunggah.');
  }
  if (product.images.length + files.length > MAX_IMAGES_PER_PRODUCT) {
    throw new ApiError(
      400,
      `Maksimal ${MAX_IMAGES_PER_PRODUCT} foto per produk. Saat ini sudah ada ${product.images.length} foto.`
    );
  }

  const storage = getStorageProvider();
  const startOrder = product.images.length;
  const created = [];

  for (let i = 0; i < files.length; i++) {
    const saved = await storage.saveImage(files[i]);
    const row = await prisma.mpProductImage.create({
      data: {
        product_id: productId,
        url: saved.url,
        urutan: startOrder + i,
      },
    });
    created.push(row);
  }

  return created;
}

// ============================================================================
// KERANJANG
// ============================================================================

export async function getMpCart(userId: number) {
  const rows = await prisma.mpCartItem.findMany({
    where: { user_id: userId },
    orderBy: { id: 'asc' },
    include: {
      product: {
        include: {
          seller: { select: { id: true, nama: true } },
          images: { orderBy: { urutan: 'asc' }, take: 1 },
        },
      },
    },
  });

  // Kelompokkan per penjual untuk mempermudah tampilan subtotal per penjual
  const sellerMap = new Map<
    number,
    {
      seller: { id: number; nama: string };
      items: Array<{
        id: number;
        product_id: number;
        qty: number;
        subtotal: number;
        product: {
          id: number;
          nama: string;
          harga: number;
          stok: number;
          kondisi: string;
          lokasi: string;
          status: string;
          image_url: string | null;
        };
      }>;
      subtotal: number;
    }
  >();

  let grandTotal = 0;
  let totalItems = 0;

  for (const row of rows) {
    if (row.product.deleted_at) continue;
    const lineSubtotal = row.product.harga * row.qty;
    grandTotal += lineSubtotal;
    totalItems += row.qty;

    let group = sellerMap.get(row.product.seller_id);
    if (!group) {
      group = {
        seller: row.product.seller,
        items: [],
        subtotal: 0,
      };
      sellerMap.set(row.product.seller_id, group);
    }

    group.subtotal += lineSubtotal;
    group.items.push({
      id: row.id,
      product_id: row.product_id,
      qty: row.qty,
      subtotal: lineSubtotal,
      product: {
        id: row.product.id,
        nama: row.product.nama,
        harga: row.product.harga,
        stok: row.product.stok,
        kondisi: row.product.kondisi,
        lokasi: row.product.lokasi,
        status: row.product.status,
        image_url: row.product.images[0]?.url || null,
      },
    });
  }

  return {
    groups: Array.from(sellerMap.values()),
    total_items: totalItems,
    subtotal_all: grandTotal,
    couriers: COURIER_OPTIONS,
  };
}

export async function addMpCartItem(userId: number, productId: number, qty: number) {
  const product = await prisma.mpProduct.findFirst({
    where: { id: productId, deleted_at: null },
  });
  if (!product) {
    throw new ApiError(404, 'Produk tidak ditemukan.');
  }
  if (product.seller_id === userId) {
    throw new ApiError(400, 'Anda tidak dapat membeli barang milik Anda sendiri.');
  }
  if (product.status !== 'AKTIF' || product.stok <= 0) {
    throw new ApiError(400, 'Produk sedang tidak tersedia atau stok habis.');
  }

  const existing = await prisma.mpCartItem.findUnique({
    where: { user_id_product_id: { user_id: userId, product_id: productId } },
  });

  const nextQty = (existing?.qty || 0) + qty;
  if (nextQty > product.stok) {
    throw new ApiError(
      400,
      `Jumlah melebihi stok tersedia (${product.stok} unit tersisa untuk ${product.nama}).`
    );
  }

  if (existing) {
    return prisma.mpCartItem.update({
      where: { id: existing.id },
      data: { qty: nextQty },
    });
  }

  return prisma.mpCartItem.create({
    data: {
      user_id: userId,
      product_id: productId,
      qty: nextQty,
    },
  });
}

export async function updateMpCartItem(userId: number, cartItemId: number, qty: number) {
  const item = await prisma.mpCartItem.findUnique({
    where: { id: cartItemId },
    include: { product: true },
  });
  if (!item || item.user_id !== userId) {
    throw new ApiError(404, 'Item keranjang tidak ditemukan.');
  }
  if (item.product.deleted_at || item.product.status !== 'AKTIF') {
    throw new ApiError(400, 'Produk sudah tidak aktif.');
  }
  if (qty > item.product.stok) {
    throw new ApiError(400, `Stok ${item.product.nama} hanya tersisa ${item.product.stok} unit.`);
  }

  return prisma.mpCartItem.update({
    where: { id: cartItemId },
    data: { qty },
  });
}

export async function removeMpCartItem(userId: number, cartItemId: number) {
  const item = await prisma.mpCartItem.findUnique({ where: { id: cartItemId } });
  if (!item || item.user_id !== userId) {
    throw new ApiError(404, 'Item keranjang tidak ditemukan.');
  }
  await prisma.mpCartItem.delete({ where: { id: cartItemId } });
  return { deleted: true, id: cartItemId };
}

// ============================================================================
// PESANAN, STOK ATOMIK & EXPIRY 24 JAM
// ============================================================================

async function restoreOrderStockTx(tx: any, orderId: number) {
  const items = await tx.mpOrderItem.findMany({ where: { order_id: orderId } });
  for (const oi of items) {
    const updated = await tx.mpProduct.update({
      where: { id: oi.product_id },
      data: { stok: { increment: oi.qty } },
    });
    if (updated.status === 'HABIS' && updated.stok > 0 && !updated.deleted_at) {
      await tx.mpProduct.update({
        where: { id: oi.product_id },
        data: { status: 'AKTIF' },
      });
    }
  }
}

/**
 * Kedaluwarsa otomatis setelah 24 jam untuk pesanan MENUNGGU_PEMBAYARAN + pengembalian stok atomik.
 */
export async function expireOverdueMpOrders() {
  const now = new Date();
  const overdue = await prisma.mpOrder.findMany({
    where: {
      status: 'MENUNGGU_PEMBAYARAN',
      expires_at: { lte: now },
    },
    select: { id: true },
  });

  for (const ord of overdue) {
    await prisma.$transaction(async (tx) => {
      const changed = await tx.mpOrder.updateMany({
        where: { id: ord.id, status: 'MENUNGGU_PEMBAYARAN' },
        data: { status: 'DIBATALKAN', payment_status: 'EXPIRED' },
      });
      if (changed.count > 0) {
        await tx.mpPayment.updateMany({
          where: { order_id: ord.id, status: 'PENDING' },
          data: { status: 'EXPIRED' },
        });
        await restoreOrderStockTx(tx, ord.id);
      }
    });
  }
}

export async function checkoutMpOrders(
  buyerId: number,
  input: {
    alamat_id?: number;
    alamat?: {
      penerima: string;
      no_hp: string;
      alamat: string;
      kota: string;
      provinsi: string;
      kode_pos: string;
      is_default?: boolean;
    };
    kurir: string;
    metode_pembayaran?: string;
    direct_item?: { product_id: number; qty: number };
  }
) {
  await expireOverdueMpOrders();

  // Resolusi alamat pengiriman (snapshot)
  let addressSnapshot: Record<string, string>;
  if (input.alamat_id) {
    const addr = await prisma.mpAddress.findFirst({
      where: { id: input.alamat_id, user_id: buyerId },
    });
    if (!addr) {
      throw new ApiError(404, 'Alamat pengiriman tidak ditemukan.');
    }
    addressSnapshot = {
      penerima: addr.penerima,
      no_hp: addr.no_hp,
      alamat: addr.alamat,
      kota: addr.kota,
      provinsi: addr.provinsi,
      kode_pos: addr.kode_pos,
    };
  } else if (input.alamat) {
    const saved = await createMpAddress(buyerId, input.alamat);
    addressSnapshot = {
      penerima: saved.penerima,
      no_hp: saved.no_hp,
      alamat: saved.alamat,
      kota: saved.kota,
      provinsi: saved.provinsi,
      kode_pos: saved.kode_pos,
    };
  } else {
    throw new ApiError(400, 'Alamat pengiriman wajib dipilih atau diisi.');
  }

  const createdOrders = await prisma.$transaction(async (tx) => {
    // Ambil sumber item: direct_item ("Beli Sekarang") atau isi keranjang
    let lineEntries: Array<{ product_id: number; qty: number }> = [];
    if (input.direct_item) {
      lineEntries = [input.direct_item];
    } else {
      const cartRows = await tx.mpCartItem.findMany({
        where: { user_id: buyerId },
        orderBy: { id: 'asc' },
      });
      lineEntries = cartRows.map((c) => ({ product_id: c.product_id, qty: c.qty }));
    }

    if (lineEntries.length === 0) {
      throw new ApiError(400, 'Keranjang belanja masih kosong.');
    }

    const products = await tx.mpProduct.findMany({
      where: { id: { in: lineEntries.map((e) => e.product_id) }, deleted_at: null },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    // Kelompokkan per penjual
    const groupedBySeller = new Map<
      number,
      Array<{ product: (typeof products)[number]; qty: number }>
    >();

    for (const entry of lineEntries) {
      const prod = productMap.get(entry.product_id);
      if (!prod || prod.status !== 'AKTIF') {
        throw new ApiError(400, 'Salah satu produk tidak ditemukan atau sudah tidak aktif.');
      }
      if (prod.seller_id === buyerId) {
        throw new ApiError(400, `Anda tidak dapat membeli barang milik sendiri (${prod.nama}).`);
      }
      if (entry.qty < 1 || entry.qty > prod.stok) {
        throw new ApiError(
          400,
          `Stok ${prod.nama} tidak mencukupi (tersedia ${prod.stok}, diminta ${entry.qty}).`
        );
      }

      const list = groupedBySeller.get(prod.seller_id) || [];
      list.push({ product: prod, qty: entry.qty });
      groupedBySeller.set(prod.seller_id, list);
    }

    const ordersOut = [];
    const expiresAt = calculatePaymentExpiresAt();

    for (const [sellerId, sellerItems] of groupedBySeller.entries()) {
      // Kurangi stok secara atomik untuk mencegah overselling
      for (const si of sellerItems) {
        const dec = await tx.mpProduct.updateMany({
          where: {
            id: si.product.id,
            status: 'AKTIF',
            deleted_at: null,
            stok: { gte: si.qty },
          },
          data: {
            stok: { decrement: si.qty },
          },
        });
        if (dec.count === 0) {
          throw new ApiError(
            409,
            `Stok ${si.product.nama} baru saja habis atau berubah. Silakan muat ulang keranjang.`
          );
        }
        const after = await tx.mpProduct.findUnique({
          where: { id: si.product.id },
          select: { stok: true },
        });
        if (after && after.stok === 0) {
          await tx.mpProduct.update({
            where: { id: si.product.id },
            data: { status: 'HABIS' },
          });
        }
      }

      const totals = calculateSellerOrderTotals(
        sellerItems.map((si) => ({ harga: si.product.harga, qty: si.qty })),
        input.kurir
      );

      const created = await tx.mpOrder.create({
        data: {
          kode_order: generateMpOrderCode(),
          buyer_id: buyerId,
          seller_id: sellerId,
          alamat_snapshot: JSON.stringify(addressSnapshot),
          kurir: `${totals.kurir.nama} (${totals.kurir.kode})`,
          ongkir: totals.ongkir,
          subtotal: totals.subtotal,
          total: totals.total,
          status: 'MENUNGGU_PEMBAYARAN',
          payment_status: 'PENDING',
          expires_at: expiresAt,
          items: {
            create: sellerItems.map((si) => ({
              product_id: si.product.id,
              nama_snapshot: si.product.nama,
              harga_snapshot: si.product.harga,
              qty: si.qty,
            })),
          },
        },
        include: {
          items: true,
          seller: { select: { id: true, nama: true, no_hp: true } },
          buyer: { select: { id: true, nama: true, email: true, no_hp: true } },
        },
      });

      ordersOut.push(created);
    }

    if (!input.direct_item) {
      await tx.mpCartItem.deleteMany({ where: { user_id: buyerId } });
    }

    return ordersOut;
  });

  return createdOrders.map((o) => ({
    ...o,
    alamat: JSON.parse(o.alamat_snapshot),
  }));
}

export async function listMpOrders(userId: number, role: 'buyer' | 'seller') {
  await expireOverdueMpOrders();

  const where = role === 'seller' ? { seller_id: userId } : { buyer_id: userId };
  const orders = await prisma.mpOrder.findMany({
    where,
    orderBy: { created_at: 'desc' },
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              images: { orderBy: { urutan: 'asc' }, take: 1 },
            },
          },
        },
      },
      buyer: { select: { id: true, nama: true, no_hp: true } },
      seller: { select: { id: true, nama: true, no_hp: true } },
      payment: true,
      reviews: { select: { id: true, product_id: true, rating: true, komentar: true } },
    },
  });

  return orders.map((o) => ({
    ...o,
    alamat: JSON.parse(o.alamat_snapshot),
  }));
}

export async function getMpOrderDetail(userId: number, orderId: number) {
  await expireOverdueMpOrders();

  const order = await prisma.mpOrder.findUnique({
    where: { id: orderId },
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              images: { orderBy: { urutan: 'asc' }, take: 1 },
            },
          },
        },
      },
      buyer: { select: { id: true, nama: true, email: true, no_hp: true } },
      seller: { select: { id: true, nama: true, no_hp: true } },
      payment: true,
      reviews: true,
    },
  });

  if (!order) {
    throw new ApiError(404, 'Pesanan tidak ditemukan.');
  }
  if (order.buyer_id !== userId && order.seller_id !== userId) {
    throw new ApiError(403, 'Anda tidak memiliki izin melihat pesanan ini.');
  }

  return {
    ...order,
    alamat: JSON.parse(order.alamat_snapshot),
  };
}

export async function updateMpOrderStatus(
  userId: number,
  orderId: number,
  nextStatus: string,
  noResi?: string
) {
  await expireOverdueMpOrders();

  const order = await prisma.mpOrder.findUnique({
    where: { id: orderId },
    include: { items: true },
  });
  if (!order) {
    throw new ApiError(404, 'Pesanan tidak ditemukan.');
  }

  let actorRole: 'buyer' | 'seller' | null = null;
  if (order.seller_id === userId) actorRole = 'seller';
  else if (order.buyer_id === userId) actorRole = 'buyer';

  if (!actorRole) {
    throw new ApiError(403, 'Anda tidak memiliki izin mengubah status pesanan ini.');
  }

  if (!canTransitionMpOrderStatus(order.status, nextStatus, actorRole)) {
    throw new ApiError(
      400,
      `Transisi status dari ${order.status} ke ${nextStatus} tidak diizinkan untuk peran ${actorRole}.`
    );
  }

  if (nextStatus === 'DIKIRIM' && (!noResi || noResi.trim().length < 4)) {
    throw new ApiError(400, 'Nomor resi pengiriman wajib diisi saat mengirim pesanan.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.mpOrder.update({
      where: { id: orderId },
      data: {
        status: nextStatus,
        ...(nextStatus === 'DIKIRIM' ? { no_resi: sanitizeText(noResi!) } : {}),
      },
      include: {
        items: true,
        payment: true,
        buyer: { select: { id: true, nama: true, no_hp: true } },
        seller: { select: { id: true, nama: true, no_hp: true } },
      },
    });

    if (nextStatus === 'DIBATALKAN') {
      await restoreOrderStockTx(tx, orderId);
    }

    if (nextStatus === 'SELESAI') {
      for (const oi of order.items) {
        await tx.mpProduct.update({
          where: { id: oi.product_id },
          data: { terjual: { increment: oi.qty } },
        });
      }
    }

    return row;
  });

  return {
    ...updated,
    alamat: JSON.parse(updated.alamat_snapshot),
  };
}

export async function cancelMpOrder(userId: number, orderId: number) {
  return updateMpOrderStatus(userId, orderId, 'DIBATALKAN');
}

// ============================================================================
// PEMBAYARAN & WEBHOOK IDEMPOTEN
// ============================================================================

export async function createMpPayment(
  userId: number,
  orderId: number,
  metodePembayaran: string = 'VIRTUAL_ACCOUNT'
) {
  await expireOverdueMpOrders();

  const order = await prisma.mpOrder.findUnique({
    where: { id: orderId },
    include: {
      buyer: { select: { id: true, nama: true, email: true, no_hp: true } },
      payment: true,
    },
  });

  if (!order) throw new ApiError(404, 'Pesanan tidak ditemukan.');
  if (order.buyer_id !== userId) {
    throw new ApiError(403, 'Hanya pembeli yang dapat membuat transaksi pembayaran pesanan ini.');
  }
  if (order.status !== 'MENUNGGU_PEMBAYARAN') {
    throw new ApiError(400, `Pesanan berstatus ${order.status} tidak dapat dibayar lagi.`);
  }
  if (isOrderPaymentExpired(order.expires_at)) {
    await expireOverdueMpOrders();
    throw new ApiError(400, 'Batas waktu pembayaran (24 jam) telah berakhir.');
  }

  // Jika sudah ada transaksi PENDING, kembalikan payload sebelumnya
  if (order.payment && order.payment.status === 'PENDING') {
    const parsed = JSON.parse(order.payment.raw_payload || '{}');
    return {
      payment: order.payment,
      order_code: order.kode_order,
      gross_amount: order.total,
      provider: order.payment.provider,
      snap_token: parsed.snap_token || '',
      payment_url: parsed.payment_url || '',
    };
  }

  const provider = getPaymentProvider();
  const txRes = await provider.createTransaction({
    orderCode: order.kode_order,
    grossAmount: order.total,
    customerName: order.buyer.nama,
    customerEmail: order.buyer.email,
    customerPhone: order.buyer.no_hp || '081234567890',
    method: metodePembayaran,
  });

  const payment = await prisma.mpPayment.upsert({
    where: { order_id: order.id },
    update: {
      provider: txRes.provider,
      provider_ref: txRes.providerRef,
      status: 'PENDING',
      raw_payload: JSON.stringify(txRes.rawPayload),
    },
    create: {
      order_id: order.id,
      provider: txRes.provider,
      provider_ref: txRes.providerRef,
      status: 'PENDING',
      raw_payload: JSON.stringify(txRes.rawPayload),
    },
  });

  return {
    payment,
    order_code: order.kode_order,
    gross_amount: order.total,
    provider: txRes.provider,
    snap_token: txRes.snapToken,
    payment_url: txRes.paymentUrl,
  };
}

export async function handleMpPaymentWebhook(payload: {
  order_id: string;
  provider_ref?: string;
  transaction_status: 'settlement' | 'capture' | 'pending' | 'expire' | 'cancel' | 'deny';
  gross_amount: string | number;
  status_code: string;
  signature_key: string;
}) {
  const provider = getPaymentProvider();
  const isValid = provider.verifyWebhookSignature({
    orderId: payload.order_id,
    statusCode: payload.status_code,
    grossAmount: String(payload.gross_amount),
    signatureKey: payload.signature_key,
  });

  if (!isValid) {
    throw new ApiError(401, 'Signature webhook pembayaran tidak valid.');
  }

  const order = await prisma.mpOrder.findUnique({
    where: { kode_order: payload.order_id },
    include: { payment: true },
  });
  if (!order) {
    throw new ApiError(404, 'Pesanan tidak ditemukan untuk notifikasi pembayaran ini.');
  }

  // Idempoten: bila sudah dibayar atau dibatalkan, balas sukses tanpa proses ulang
  if (order.payment_status === 'PAID' || order.status === 'DIBATALKAN') {
    return {
      idempotent: true,
      order_id: order.id,
      kode_order: order.kode_order,
      status: order.status,
      payment_status: order.payment_status,
    };
  }

  const isPaid = payload.transaction_status === 'settlement' || payload.transaction_status === 'capture';
  const isFailed =
    payload.transaction_status === 'expire' ||
    payload.transaction_status === 'cancel' ||
    payload.transaction_status === 'deny';

  const result = await prisma.$transaction(async (tx) => {
    if (isPaid) {
      const updatedOrder = await tx.mpOrder.update({
        where: { id: order.id },
        data: {
          status: 'DIBAYAR',
          payment_status: 'PAID',
        },
      });
      await tx.mpPayment.upsert({
        where: { order_id: order.id },
        update: {
          status: 'PAID',
          paid_at: new Date(),
          raw_payload: JSON.stringify(payload),
        },
        create: {
          order_id: order.id,
          provider: provider.name,
          provider_ref: payload.provider_ref || `${provider.name.toUpperCase()}-${order.kode_order}`,
          status: 'PAID',
          paid_at: new Date(),
          raw_payload: JSON.stringify(payload),
        },
      });
      return updatedOrder;
    }

    if (isFailed) {
      const changed = await tx.mpOrder.updateMany({
        where: { id: order.id, status: 'MENUNGGU_PEMBAYARAN' },
        data: {
          status: 'DIBATALKAN',
          payment_status: payload.transaction_status === 'expire' ? 'EXPIRED' : 'FAILED',
        },
      });
      if (changed.count > 0) {
        await restoreOrderStockTx(tx, order.id);
      }
      await tx.mpPayment.updateMany({
        where: { order_id: order.id },
        data: {
          status: payload.transaction_status === 'expire' ? 'EXPIRED' : 'FAILED',
          raw_payload: JSON.stringify(payload),
        },
      });
      return tx.mpOrder.findUniqueOrThrow({ where: { id: order.id } });
    }

    return order;
  });

  return {
    idempotent: false,
    order_id: result.id,
    kode_order: result.kode_order,
    status: result.status,
    payment_status: result.payment_status,
  };
}

/**
 * Helper sandbox lokal (hanya aktif di mode MockPaymentProvider) untuk menyimulasikan
 * callback webhook pembayaran berhasil langsung dari tombol UI sandbox.
 */
export async function simulateMockPaymentSettlement(userId: number, orderId: number) {
  const provider = getPaymentProvider();
  if (provider.name !== 'mock') {
    throw new ApiError(400, 'Simulasi pembayaran hanya tersedia pada mode mock sandbox.');
  }

  const order = await prisma.mpOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new ApiError(404, 'Pesanan tidak ditemukan.');
  if (order.buyer_id !== userId) {
    throw new ApiError(403, 'Hanya pembeli yang dapat menyimulasikan pembayaran pesanan ini.');
  }

  const grossAmount = String(order.total);
  const statusCode = '200';
  const signatureKey = provider.createWebhookSignature(order.kode_order, statusCode, grossAmount);

  return handleMpPaymentWebhook({
    order_id: order.kode_order,
    transaction_status: 'settlement',
    gross_amount: grossAmount,
    status_code: statusCode,
    signature_key: signatureKey,
  });
}

// ============================================================================
// ULASAN & FAVORIT
// ============================================================================

export async function createMpReview(
  userId: number,
  productId: number,
  orderId: number,
  rating: number,
  komentar: string
) {
  const order = await prisma.mpOrder.findUnique({
    where: { id: orderId },
    include: { items: true },
  });
  if (!order) {
    throw new ApiError(404, 'Pesanan tidak ditemukan.');
  }
  if (order.buyer_id !== userId) {
    throw new ApiError(403, 'Hanya pembeli pesanan ini yang dapat memberikan ulasan.');
  }
  if (order.status !== 'SELESAI') {
    throw new ApiError(400, 'Ulasan hanya dapat diberikan setelah pesanan berstatus SELESAI.');
  }
  const hasProduct = order.items.some((i) => i.product_id === productId);
  if (!hasProduct) {
    throw new ApiError(400, 'Produk ini tidak termasuk dalam pesanan tersebut.');
  }

  const existing = await prisma.mpReview.findUnique({
    where: {
      order_id_product_id_reviewer_id: {
        order_id: orderId,
        product_id: productId,
        reviewer_id: userId,
      },
    },
  });
  if (existing) {
    throw new ApiError(409, 'Anda sudah memberikan ulasan untuk produk ini pada pesanan tersebut.');
  }

  return prisma.mpReview.create({
    data: {
      order_id: orderId,
      product_id: productId,
      reviewer_id: userId,
      rating,
      komentar: sanitizeText(komentar),
    },
    include: {
      reviewer: { select: { id: true, nama: true } },
    },
  });
}

export async function listMpFavorites(userId: number) {
  const rows = await prisma.mpFavorite.findMany({
    where: { user_id: userId },
    orderBy: { created_at: 'desc' },
    include: {
      product: {
        include: {
          category: true,
          seller: { select: { id: true, nama: true, no_hp: true } },
          images: { orderBy: { urutan: 'asc' } },
          reviews: { select: { rating: true } },
        },
      },
    },
  });

  return rows
    .filter((r) => !r.product.deleted_at)
    .map((r) => {
      const stats = computeRatingStats(r.product.reviews);
      return {
        ...r.product,
        rating_avg: stats.rating_avg,
        review_count: stats.review_count,
        is_favorite: true,
      };
    });
}

export async function addMpFavorite(userId: number, productId: number) {
  const product = await prisma.mpProduct.findFirst({
    where: { id: productId, deleted_at: null },
  });
  if (!product) throw new ApiError(404, 'Produk tidak ditemukan.');

  await prisma.mpFavorite.upsert({
    where: { user_id_product_id: { user_id: userId, product_id: productId } },
    update: {},
    create: { user_id: userId, product_id: productId },
  });
  return { favorited: true, product_id: productId };
}

export async function removeMpFavorite(userId: number, productId: number) {
  await prisma.mpFavorite.deleteMany({
    where: { user_id: userId, product_id: productId },
  });
  return { favorited: false, product_id: productId };
}
