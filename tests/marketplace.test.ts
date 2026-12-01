import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/server/app';
import { prisma } from '../src/server/db';
import { runMarketplaceSeed } from '../prisma/seedMarketplace';
import {
  calculateSellerOrderTotals,
  canTransitionMpOrderStatus,
  isOrderPaymentExpired,
  sanitizeText,
} from '../src/server/marketplace/rules';
import { MockPaymentProvider } from '../src/server/marketplace/paymentProvider';

describe('Marketplace Unit Tests: Logika Bisnis Utama', () => {
  it('menghitung subtotal, ongkir, dan total pesanan per penjual dengan integer rupiah', () => {
    const res = calculateSellerOrderTotals(
      [
        { harga: 150000, qty: 2 },
        { harga: 75000, qty: 1 },
      ],
      'JNE_REG'
    );
    expect(res.subtotal).toBe(375000);
    expect(res.ongkir).toBe(18000);
    expect(res.total).toBe(393000);
    expect(() => calculateSellerOrderTotals([{ harga: 10000, qty: 1 }], 'INVALID_KURIR')).toThrow();
  });

  it('memvalidasi state machine transisi status sesuai peran (buyer/seller/system)', () => {
    // Hanya system/webhook yang bisa menandai DIBAYAR
    expect(canTransitionMpOrderStatus('MENUNGGU_PEMBAYARAN', 'DIBAYAR', 'system')).toBe(true);
    expect(canTransitionMpOrderStatus('MENUNGGU_PEMBAYARAN', 'DIBAYAR', 'buyer')).toBe(false);
    expect(canTransitionMpOrderStatus('MENUNGGU_PEMBAYARAN', 'DIBAYAR', 'seller')).toBe(false);

    // Penjual memproses & mengirim
    expect(canTransitionMpOrderStatus('DIBAYAR', 'DIPROSES', 'seller')).toBe(true);
    expect(canTransitionMpOrderStatus('DIBAYAR', 'DIPROSES', 'buyer')).toBe(false);
    expect(canTransitionMpOrderStatus('DIPROSES', 'DIKIRIM', 'seller')).toBe(true);
    expect(canTransitionMpOrderStatus('DIBAYAR', 'DIKIRIM', 'seller')).toBe(false);

    // Pembeli menyelesaikan pesanan yang sudah dikirim
    expect(canTransitionMpOrderStatus('DIKIRIM', 'SELESAI', 'buyer')).toBe(true);
    expect(canTransitionMpOrderStatus('DIKIRIM', 'SELESAI', 'seller')).toBe(false);
    expect(canTransitionMpOrderStatus('SELESAI', 'DIBATALKAN', 'buyer')).toBe(false);
  });

  it('mendeteksi pembayaran kedaluwarsa 24 jam dan membersihkan tag HTML (XSS)', () => {
    const past = new Date(Date.now() - 1000);
    const future = new Date(Date.now() + 60 * 60 * 1000);
    expect(isOrderPaymentExpired(past)).toBe(true);
    expect(isOrderPaymentExpired(future)).toBe(false);
    expect(sanitizeText('<script>alert(1)</script>Tenda <b>Bagus</b>')).toBe('alert(1)Tenda Bagus');
  });
});

describe('Marketplace Integration Tests: Alur Utama End-to-End', () => {
  let sellerToken = '';
  let buyerToken = '';
  let categoryId = 0;

  beforeAll(async () => {
    await runMarketplaceSeed();

    const sellerLogin = await request(app)
      .post('/api/marketplace/auth/login')
      .send({ email: 'penjual1@campmarket.id', password: 'marketplace123' });
    expect(sellerLogin.status).toBe(200);
    sellerToken = sellerLogin.body.data.token;

    const buyerLogin = await request(app)
      .post('/api/marketplace/auth/login')
      .send({ email: 'pembeli@campmarket.id', password: 'marketplace123' });
    expect(buyerLogin.status).toBe(200);
    buyerToken = buyerLogin.body.data.token;

    const catRes = await request(app).get('/api/marketplace/categories');
    expect(catRes.status).toBe(200);
    expect(catRes.body.data.length).toBeGreaterThanOrEqual(5);
    categoryId = catRes.body.data[0].id;
  });

  it('menjalankan alur lengkap: buat produk -> keranjang -> checkout (pengurangan stok atomik) -> webhook pembayaran idempoten -> diproses -> dikirim -> selesai -> ulasan', async () => {
    // 1. Penjual membuat produk baru
    const createProd = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({
        nama: 'Kompor Uji Integrasi Titanium',
        deskripsi: 'Kompor uji integrasi untuk pengujian transaksi end-to-end marketplace.',
        category_id: categoryId,
        harga: 200000,
        stok: 5,
        kondisi: 'BARU',
        lokasi: 'Malang',
      });
    expect(createProd.status).toBe(201);
    const product = createProd.body.data;
    expect(product.stok).toBe(5);

    // 2. Penjual dilarang membeli produk miliknya sendiri
    const selfCart = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ product_id: product.id, qty: 1 });
    expect(selfCart.status).toBe(400);
    expect(selfCart.body.success).toBe(false);

    // 3. Pembeli menambahkan produk ke keranjang
    const addCart = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ product_id: product.id, qty: 2 });
    expect(addCart.status).toBe(201);

    // 4. Pembeli checkout dari keranjang
    const checkoutRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${buyerToken}`)
      .set('X-Marketplace', '1')
      .send({
        kurir: 'JNE_REG',
        metode_pembayaran: 'VIRTUAL_ACCOUNT',
        alamat: {
          penerima: 'Dika Pendaki',
          no_hp: '081234500003',
          alamat: 'Jl. Soekarno Hatta No. 10',
          kota: 'Malang',
          provinsi: 'Jawa Timur',
          kode_pos: '65141',
        },
      });
    expect(checkoutRes.status).toBe(201);
    expect(checkoutRes.body.data.length).toBe(1);
    const order = checkoutRes.body.data[0];
    expect(order.subtotal).toBe(400000);
    expect(order.ongkir).toBe(18000);
    expect(order.total).toBe(418000);
    expect(order.status).toBe('MENUNGGU_PEMBAYARAN');

    // Pastikan stok berkurang atomik dari 5 menjadi 3
    const prodAfterCheckout = await prisma.mpProduct.findUniqueOrThrow({ where: { id: product.id } });
    expect(prodAfterCheckout.stok).toBe(3);

    // 5. Buat transaksi pembayaran
    const payCreate = await request(app)
      .post('/api/payments/create')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ order_id: order.id });
    expect(payCreate.status).toBe(201);
    expect(payCreate.body.data.snap_token).toBeTruthy();

    // 6. Webhook pembayaran (signature salah ditolak 401)
    const badWebhook = await request(app).post('/api/payments/webhook').send({
      order_id: order.kode_order,
      transaction_status: 'settlement',
      gross_amount: String(order.total),
      status_code: '200',
      signature_key: 'invalid-signature',
    });
    expect(badWebhook.status).toBe(401);

    // Webhook pembayaran valid -> status jadi DIBAYAR
    const mockProvider = new MockPaymentProvider();
    const validSig = mockProvider.createWebhookSignature(order.kode_order, '200', String(order.total));
    const okWebhook = await request(app).post('/api/payments/webhook').send({
      order_id: order.kode_order,
      transaction_status: 'settlement',
      gross_amount: String(order.total),
      status_code: '200',
      signature_key: validSig,
    });
    expect(okWebhook.status).toBe(200);
    expect(okWebhook.body.data.status).toBe('DIBAYAR');

    // Panggilan webhook kedua harus idempoten
    const repeatWebhook = await request(app).post('/api/payments/webhook').send({
      order_id: order.kode_order,
      transaction_status: 'settlement',
      gross_amount: String(order.total),
      status_code: '200',
      signature_key: validSig,
    });
    expect(repeatWebhook.status).toBe(200);
    expect(repeatWebhook.body.data.idempotent).toBe(true);

    // 7. Penjual memproses & mengirim dengan nomor resi
    const procRes = await request(app)
      .patch(`/api/orders/${order.id}/status`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ status: 'DIPROSES' });
    expect(procRes.status).toBe(200);
    expect(procRes.body.data.status).toBe('DIPROSES');

    const shipNoResi = await request(app)
      .patch(`/api/orders/${order.id}/status`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ status: 'DIKIRIM' });
    expect(shipNoResi.status).toBe(400);

    const shipRes = await request(app)
      .patch(`/api/orders/${order.id}/status`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ status: 'DIKIRIM', no_resi: 'JNE-MLG-99887766' });
    expect(shipRes.status).toBe(200);
    expect(shipRes.body.data.status).toBe('DIKIRIM');
    expect(shipRes.body.data.no_resi).toBe('JNE-MLG-99887766');

    // 8. Pembeli konfirmasi barang diterima -> SELESAI
    const finishRes = await request(app)
      .patch(`/api/orders/${order.id}/status`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ status: 'SELESAI' });
    expect(finishRes.status).toBe(200);
    expect(finishRes.body.data.status).toBe('SELESAI');

    // 9. Pembeli memberi ulasan (1 ulasan per pesanan)
    const revRes = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        order_id: order.id,
        rating: 5,
        komentar: 'Barang sesuai deskripsi, pengiriman sangat cepat!',
      });
    expect(revRes.status).toBe(201);

    const dupRevRes = await request(app)
      .post(`/api/products/${product.id}/reviews`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        order_id: order.id,
        rating: 4,
        komentar: 'Ulasan kedua harus ditolak',
      });
    expect(dupRevRes.status).toBe(409);

    // Bersihkan produk uji (soft delete)
    const delRes = await request(app)
      .delete(`/api/products/${product.id}`)
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(delRes.status).toBe(200);
  });

  it('mengembalikan stok secara atomik saat pesanan dibatalkan oleh pembeli', async () => {
    const prod = await prisma.mpProduct.findFirstOrThrow({
      where: { slug: 'flysheet-ultralight-3x4-meter-waterproof' },
    });
    const initialStock = prod.stok;

    const checkoutRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${buyerToken}`)
      .set('X-Marketplace', '1')
      .send({
        kurir: 'SICEPAT',
        direct_item: { product_id: prod.id, qty: 2 },
        alamat: {
          penerima: 'Dika Pendaki',
          no_hp: '081234500003',
          alamat: 'Jl. Veteran No. 18',
          kota: 'Malang',
          provinsi: 'Jawa Timur',
          kode_pos: '65145',
        },
      });
    expect(checkoutRes.status).toBe(201);
    const ord = checkoutRes.body.data[0];

    const afterDec = await prisma.mpProduct.findUniqueOrThrow({ where: { id: prod.id } });
    expect(afterDec.stok).toBe(initialStock - 2);

    const cancelRes = await request(app)
      .post(`/api/orders/${ord.id}/cancel`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('DIBATALKAN');

    const afterRestore = await prisma.mpProduct.findUniqueOrThrow({ where: { id: prod.id } });
    expect(afterRestore.stok).toBe(initialStock);
  });
});
