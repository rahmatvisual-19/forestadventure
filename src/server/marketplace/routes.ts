import { Router, Request, Response, NextFunction } from 'express';
import {
  ApiError,
  handleMpRouteError,
  mpAuthLimiter,
  mpCheckoutLimiter,
  mpUploadLimiter,
  optionalMpAuth,
  requireMpAuth,
  requireSellerRole,
} from './middleware';
import { productImageUpload } from './storage';
import {
  mpAddressSchema,
  mpCartAddSchema,
  mpCartPatchSchema,
  mpCheckoutSchema,
  mpLoginSchema,
  mpOrderStatusSchema,
  mpPaymentCreateSchema,
  mpPaymentWebhookSchema,
  mpProductCreateSchema,
  mpProductQuerySchema,
  mpProductUpdateSchema,
  mpRegisterSchema,
  mpReviewCreateSchema,
} from './validation';
import {
  addMpCartItem,
  addMpFavorite,
  cancelMpOrder,
  checkoutMpOrders,
  createMpAddress,
  createMpPayment,
  createMpProduct,
  createMpReview,
  getMpCart,
  getMpOrderDetail,
  getMpProductDetail,
  getMpUserProfile,
  handleMpPaymentWebhook,
  listMpAddresses,
  listMpCategories,
  listMpFavorites,
  listMpOrders,
  listMpProducts,
  loginMpUser,
  registerMpUser,
  removeMpCartItem,
  removeMpFavorite,
  simulateMockPaymentSettlement,
  softDeleteMpProduct,
  updateMpCartItem,
  updateMpOrderStatus,
  updateMpProduct,
  uploadMpProductImages,
} from './service';

export const marketplaceRouter = Router();

function parsePositiveId(raw: string | string[] | undefined, label: string = 'ID'): number {
  const val = Array.isArray(raw) ? raw[0] : raw;
  const num = Number(val);
  if (!Number.isInteger(num) || num <= 0) {
    throw new ApiError(400, `${label} tidak valid.`);
  }
  return num;
}

// ============================================================================
// AUTH MARKETPLACE
// ============================================================================

marketplaceRouter.post('/marketplace/auth/register', mpAuthLimiter, async (req, res) => {
  try {
    const parsed = mpRegisterSchema.parse(req.body);
    const data = await registerMpUser(parsed);
    res.status(201).json({ success: true, data });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.post('/marketplace/auth/login', mpAuthLimiter, async (req, res) => {
  try {
    const parsed = mpLoginSchema.parse(req.body);
    const data = await loginMpUser(parsed);
    res.json({ success: true, data });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.get('/marketplace/auth/me', requireMpAuth, async (req, res) => {
  try {
    const user = await getMpUserProfile(req.mpUser!.id);
    res.json({ success: true, data: user });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

// ============================================================================
// KATEGORI & ALAMAT
// ============================================================================

marketplaceRouter.get('/marketplace/categories', async (_req, res) => {
  try {
    const categories = await listMpCategories();
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300');
    res.setHeader('Netlify-CDN-Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    res.json({ success: true, data: categories });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

// Mendukung GET /api/categories?scope=marketplace tanpa mengganggu endpoint kategori sewa
marketplaceRouter.get('/categories', async (req: Request, res: Response, next: NextFunction) => {
  if (req.query.scope !== 'marketplace') {
    next();
    return;
  }
  try {
    const categories = await listMpCategories();
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300');
    res.setHeader('Netlify-CDN-Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    res.json({ success: true, data: categories });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.get('/marketplace/addresses', requireMpAuth, async (req, res) => {
  try {
    const addresses = await listMpAddresses(req.mpUser!.id);
    res.json({ success: true, data: addresses });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.post('/marketplace/addresses', requireMpAuth, async (req, res) => {
  try {
    const parsed = mpAddressSchema.parse(req.body);
    const address = await createMpAddress(req.mpUser!.id, parsed);
    res.status(201).json({ success: true, data: address });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

// ============================================================================
// PRODUK (/api/products)
// ============================================================================

marketplaceRouter.get('/products', optionalMpAuth, async (req, res) => {
  try {
    const query = mpProductQuerySchema.parse(req.query);
    const result = await listMpProducts(query, req.mpUser?.id, req.mpUser?.role);
    if (!req.mpUser) {
      res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30, stale-while-revalidate=120');
      res.setHeader('Netlify-CDN-Cache-Control', 'public, s-maxage=30, stale-while-revalidate=120');
    }
    res.json({ success: true, data: result });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.get('/products/:id', optionalMpAuth, async (req, res) => {
  try {
    const productId = parsePositiveId(req.params.id, 'ID produk');
    const product = await getMpProductDetail(productId, req.mpUser?.id);
    res.json({ success: true, data: product });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.post('/products', requireMpAuth, requireSellerRole, async (req, res) => {
  try {
    const parsed = mpProductCreateSchema.parse(req.body);
    const product = await createMpProduct(req.mpUser!.id, parsed);
    res.status(201).json({ success: true, data: product });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.put('/products/:id', requireMpAuth, requireSellerRole, async (req, res) => {
  try {
    const productId = parsePositiveId(req.params.id, 'ID produk');
    const parsed = mpProductUpdateSchema.parse(req.body);
    const product = await updateMpProduct(req.mpUser!.id, productId, parsed, req.mpUser!.role);
    res.json({ success: true, data: product });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.delete('/products/:id', requireMpAuth, requireSellerRole, async (req, res) => {
  try {
    const productId = parsePositiveId(req.params.id, 'ID produk');
    const result = await softDeleteMpProduct(req.mpUser!.id, productId, req.mpUser!.role);
    res.json({ success: true, data: result });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.post(
  '/products/:id/images',
  mpUploadLimiter,
  requireMpAuth,
  requireSellerRole,
  (req: Request, res: Response, next: NextFunction) => {
    productImageUpload.array('images', 5)(req, res, (err) => {
      if (err) {
        handleMpRouteError(err, res);
        return;
      }
      next();
    });
  },
  async (req, res) => {
    try {
      const productId = parsePositiveId(req.params.id, 'ID produk');
      const files = (req.files as Express.Multer.File[]) || [];
      const created = await uploadMpProductImages(
        req.mpUser!.id,
        productId,
        files,
        req.mpUser!.role
      );
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      handleMpRouteError(err, res);
    }
  }
);

marketplaceRouter.post('/products/:id/reviews', requireMpAuth, async (req, res) => {
  try {
    const productId = parsePositiveId(req.params.id, 'ID produk');
    const parsed = mpReviewCreateSchema.parse(req.body);
    const review = await createMpReview(
      req.mpUser!.id,
      productId,
      parsed.order_id,
      parsed.rating,
      parsed.komentar
    );
    res.status(201).json({ success: true, data: review });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

// ============================================================================
// KERANJANG (/api/cart)
// ============================================================================

marketplaceRouter.get('/cart', requireMpAuth, async (req, res) => {
  try {
    const cart = await getMpCart(req.mpUser!.id);
    res.json({ success: true, data: cart });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.post('/cart/items', requireMpAuth, async (req, res) => {
  try {
    const parsed = mpCartAddSchema.parse(req.body);
    const item = await addMpCartItem(req.mpUser!.id, parsed.product_id, parsed.qty);
    res.status(201).json({ success: true, data: item });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.patch('/cart/items/:id', requireMpAuth, async (req, res) => {
  try {
    const cartItemId = parsePositiveId(req.params.id, 'ID item keranjang');
    const parsed = mpCartPatchSchema.parse(req.body);
    const item = await updateMpCartItem(req.mpUser!.id, cartItemId, parsed.qty);
    res.json({ success: true, data: item });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.delete('/cart/items/:id', requireMpAuth, async (req, res) => {
  try {
    const cartItemId = parsePositiveId(req.params.id, 'ID item keranjang');
    const result = await removeMpCartItem(req.mpUser!.id, cartItemId);
    res.json({ success: true, data: result });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

// ============================================================================
// PESANAN (/api/orders — tetap kompatibel dengan POST /api/orders sewa)
// ============================================================================

function isMarketplaceOrderPayload(req: Request): boolean {
  if (req.headers['x-marketplace'] === '1') return true;
  const body = req.body || {};
  if (body.tanggal_ambil || body.tanggal_kembali) return false;
  return Boolean(body.kurir || body.alamat_id || body.alamat || body.direct_item);
}

marketplaceRouter.post(
  '/orders',
  (req: Request, res: Response, next: NextFunction) => {
    if (!isMarketplaceOrderPayload(req)) {
      next();
      return;
    }
    mpCheckoutLimiter(req, res, () => {
      requireMpAuth(req, res, async () => {
        try {
          const parsed = mpCheckoutSchema.parse(req.body);
          const orders = await checkoutMpOrders(req.mpUser!.id, parsed);
          res.status(201).json({ success: true, data: orders });
        } catch (err) {
          handleMpRouteError(err, res);
        }
      });
    });
  }
);

marketplaceRouter.get('/orders', requireMpAuth, async (req, res) => {
  try {
    const role = req.query.role === 'seller' ? 'seller' : 'buyer';
    const orders = await listMpOrders(req.mpUser!.id, role);
    res.json({ success: true, data: orders });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.get('/orders/:id', (req: Request, res: Response, next: NextFunction) => {
  // Jangan tangkap /api/orders/check milik sistem sewa eksisting
  if (req.params.id === 'check') {
    next();
    return;
  }
  requireMpAuth(req, res, async () => {
    try {
      const orderId = parsePositiveId(req.params.id, 'ID pesanan');
      const order = await getMpOrderDetail(req.mpUser!.id, orderId);
      res.json({ success: true, data: order });
    } catch (err) {
      handleMpRouteError(err, res);
    }
  });
});

marketplaceRouter.patch('/orders/:id/status', requireMpAuth, async (req, res) => {
  try {
    const orderId = parsePositiveId(req.params.id, 'ID pesanan');
    const parsed = mpOrderStatusSchema.parse(req.body);
    const updated = await updateMpOrderStatus(
      req.mpUser!.id,
      orderId,
      parsed.status,
      parsed.no_resi
    );
    res.json({ success: true, data: updated });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.post('/orders/:id/cancel', requireMpAuth, async (req, res) => {
  try {
    const orderId = parsePositiveId(req.params.id, 'ID pesanan');
    const updated = await cancelMpOrder(req.mpUser!.id, orderId);
    res.json({ success: true, data: updated });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

// ============================================================================
// PEMBAYARAN (/api/payments)
// ============================================================================

marketplaceRouter.post('/payments/create', requireMpAuth, async (req, res) => {
  try {
    const parsed = mpPaymentCreateSchema.parse(req.body);
    const data = await createMpPayment(req.mpUser!.id, parsed.order_id, parsed.metode_pembayaran);
    res.status(201).json({ success: true, data });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.post('/payments/webhook', async (req, res) => {
  try {
    const parsed = mpPaymentWebhookSchema.parse(req.body);
    const data = await handleMpPaymentWebhook(parsed);
    res.json({ success: true, data });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.post('/payments/mock-pay', requireMpAuth, async (req, res) => {
  try {
    const orderId = parsePositiveId(String(req.body?.order_id || ''), 'ID pesanan');
    const data = await simulateMockPaymentSettlement(req.mpUser!.id, orderId);
    res.json({ success: true, data });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

// ============================================================================
// FAVORIT / WISHLIST (/api/favorites)
// ============================================================================

marketplaceRouter.get('/favorites', requireMpAuth, async (req, res) => {
  try {
    const favorites = await listMpFavorites(req.mpUser!.id);
    res.json({ success: true, data: favorites });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.post('/favorites/:productId', requireMpAuth, async (req, res) => {
  try {
    const productId = parsePositiveId(req.params.productId, 'ID produk');
    const data = await addMpFavorite(req.mpUser!.id, productId);
    res.status(201).json({ success: true, data });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});

marketplaceRouter.delete('/favorites/:productId', requireMpAuth, async (req, res) => {
  try {
    const productId = parsePositiveId(req.params.productId, 'ID produk');
    const data = await removeMpFavorite(req.mpUser!.id, productId);
    res.json({ success: true, data });
  } catch (err) {
    handleMpRouteError(err, res);
  }
});
