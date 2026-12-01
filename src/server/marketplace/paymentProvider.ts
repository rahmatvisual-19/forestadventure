import crypto from 'crypto';

export interface CreatePaymentInput {
  orderCode: string;
  grossAmount: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  method?: string;
}

export interface CreatePaymentResult {
  provider: 'midtrans' | 'mock';
  providerRef: string;
  snapToken: string;
  paymentUrl: string;
  rawPayload: Record<string, unknown>;
}

export interface WebhookVerifyInput {
  orderId: string;
  statusCode: string;
  grossAmount: string;
  signatureKey: string;
}

export interface PaymentProvider {
  readonly name: 'midtrans' | 'mock';
  createTransaction(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  verifyWebhookSignature(input: WebhookVerifyInput): boolean;
  createWebhookSignature(orderId: string, statusCode: string, grossAmount: string): string;
}

/**
 * Implementasi MockPaymentProvider untuk pengembangan lokal & pengujian otomatis
 * ketika kredensial Midtrans belum diisi.
 */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock' as const;
  private webhookSecret: string;

  constructor(secret: string = process.env.PAYMENT_WEBHOOK_SECRET || 'mp-mock-webhook-secret-dev') {
    this.webhookSecret = secret;
  }

  async createTransaction(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const providerRef = `MOCK-${input.orderCode}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const snapToken = `mock-snap-${crypto.randomBytes(12).toString('hex')}`;
    const paymentUrl = `/marketplace?pay_order=${encodeURIComponent(input.orderCode)}&ref=${encodeURIComponent(providerRef)}`;

    return {
      provider: 'mock',
      providerRef,
      snapToken,
      paymentUrl,
      rawPayload: {
        mode: 'mock_sandbox',
        order_code: input.orderCode,
        gross_amount: input.grossAmount,
        method: input.method || 'VIRTUAL_ACCOUNT',
        snap_token: snapToken,
        payment_url: paymentUrl,
        created_at: new Date().toISOString(),
      },
    };
  }

  createWebhookSignature(orderId: string, statusCode: string, grossAmount: string): string {
    return crypto
      .createHmac('sha256', this.webhookSecret)
      .update(`${orderId}${statusCode}${grossAmount}`)
      .digest('hex');
  }

  verifyWebhookSignature(input: WebhookVerifyInput): boolean {
    const expected = this.createWebhookSignature(
      input.orderId,
      input.statusCode,
      String(input.grossAmount)
    );
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(input.signatureKey || ''), 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
}

/**
 * Implementasi Midtrans Snap (mode Sandbox secara default).
 */
export class MidtransSnapProvider implements PaymentProvider {
  readonly name = 'midtrans' as const;
  private serverKey: string;
  private isProduction: boolean;

  constructor(serverKey: string, isProduction: boolean = false) {
    this.serverKey = serverKey;
    this.isProduction = isProduction;
  }

  async createTransaction(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const endpoint = this.isProduction
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

    const authHeader = Buffer.from(`${this.serverKey}:`).toString('base64');
    const body = {
      transaction_details: {
        order_id: input.orderCode,
        gross_amount: input.grossAmount,
      },
      customer_details: {
        first_name: input.customerName,
        email: input.customerEmail,
        phone: input.customerPhone,
      },
    };

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = (await response.json().catch(() => ({}))) as Record<string, any>;
    if (!response.ok || !data.token) {
      throw new Error(data.error_messages?.[0] || 'Gagal membuat transaksi Midtrans Snap.');
    }

    return {
      provider: 'midtrans',
      providerRef: input.orderCode,
      snapToken: String(data.token),
      paymentUrl: String(data.redirect_url || ''),
      rawPayload: data,
    };
  }

  createWebhookSignature(orderId: string, statusCode: string, grossAmount: string): string {
    return crypto
      .createHash('sha512')
      .update(`${orderId}${statusCode}${grossAmount}${this.serverKey}`)
      .digest('hex');
  }

  verifyWebhookSignature(input: WebhookVerifyInput): boolean {
    const expected = this.createWebhookSignature(
      input.orderId,
      input.statusCode,
      String(input.grossAmount)
    );
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(input.signatureKey || ''), 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
}

export function getPaymentProvider(): PaymentProvider {
  const providerPref = (process.env.PAYMENT_PROVIDER || 'mock').toLowerCase();
  const midtransKey = (process.env.MIDTRANS_SERVER_KEY || '').trim();
  if (providerPref === 'midtrans' && midtransKey.length > 0) {
    return new MidtransSnapProvider(midtransKey, process.env.MIDTRANS_IS_PRODUCTION === 'true');
  }
  return new MockPaymentProvider();
}
