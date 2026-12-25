import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// In-memory rate limiter for SMS endpoint to prevent abuse
const smsRateBuckets = new Map<string, { count: number; resetAt: number }>();
const SMS_RATE_LIMIT = 10;
const SMS_RATE_WINDOW_MS = 5 * 60 * 1000;

function checkSmsRateLimit(key: string): boolean {
  const now = Date.now();
  const bucket = smsRateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    smsRateBuckets.set(key, { count: 1, resetAt: now + SMS_RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= SMS_RATE_LIMIT) {
    return false;
  }
  bucket.count += 1;
  return true;
}

// In-memory Eskiz.uz token cache (server-side only)
let cachedEskizToken: string | null = null;
let cachedEskizTokenExpiresAt = 0;

function normalizePhoneForEskiz(raw: string): string {
  return raw.replace(/[^\d]/g, '');
}

function formatSomServer(amount: number): string {
  return Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function sanitizeSmsText(input: string, maxLen: number): string {
  return input
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[‘’`ʼ]/g, "'")
    .trim()
    .slice(0, maxLen);
}

interface OrderSmsItem {
  productName: string;
  size: string;
  quantity: number;
}

interface OrderSmsPayload {
  orderCode: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  items: OrderSmsItem[];
  totalAmount: number;
}

function validateOrderSmsPayload(body: unknown): { ok: true; data: OrderSmsPayload } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Noto\'g\'ri so\'rov.' };
  }
  const b = body as Record<string, unknown>;
  const orderCode = typeof b.orderCode === 'string' ? sanitizeSmsText(b.orderCode, 16) : '';
  const customerName = typeof b.customerName === 'string' ? sanitizeSmsText(b.customerName, 100) : '';
  const customerPhone = typeof b.customerPhone === 'string' ? b.customerPhone.trim() : '';
  const customerAddress = typeof b.customerAddress === 'string' ? sanitizeSmsText(b.customerAddress, 300) : '';
  const totalAmount = typeof b.totalAmount === 'number' && Number.isFinite(b.totalAmount) ? Math.round(b.totalAmount) : 0;
  const rawItems = Array.isArray(b.items) ? b.items : [];

  if (!/^SNT-[A-Z0-9]{4,12}$/.test(orderCode)) {
    return { ok: false, error: 'Buyurtma raqami noto\'g\'ri.' };
  }
  if (customerName.length < 2) {
    return { ok: false, error: 'Xaridor ismi noto\'g\'ri.' };
  }
  if (!/^\+998[0-9]{9}$/.test(customerPhone)) {
    return { ok: false, error: 'Telefon raqami +998XXXXXXXXX formatida bo\'lishi kerak.' };
  }
  if (customerAddress.length < 5) {
    return { ok: false, error: 'Manzil juda qisqa.' };
  }
  if (totalAmount <= 0 || totalAmount > 500_000_000) {
    return { ok: false, error: 'Jami summa noto\'g\'ri.' };
  }
  if (rawItems.length < 1 || rawItems.length > 20) {
    return { ok: false, error: 'Mahsulotlar ro\'yxati noto\'g\'ri.' };
  }

  const items: OrderSmsItem[] = [];
  for (const item of rawItems) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Mahsulot ma\'lumoti noto\'g\'ri.' };
    }
    const rec = item as Record<string, unknown>;
    const productName = typeof rec.productName === 'string' ? sanitizeSmsText(rec.productName, 80) : '';
    const size = typeof rec.size === 'string' ? rec.size.trim() : '';
    const quantity = typeof rec.quantity === 'number' && Number.isInteger(rec.quantity) ? rec.quantity : 0;
    if (!productName || !['S', 'M', 'L', 'XL', 'XXL'].includes(size) || quantity < 1 || quantity > 50) {
      return { ok: false, error: 'Mahsulot razmeri yoki soni noto\'g\'ri.' };
    }
    items.push({ productName, size, quantity });
  }

  return {
    ok: true,
    data: { orderCode, customerName, customerPhone, customerAddress, items, totalAmount },
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 8000): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function getEskizToken(email: string, password: string, forceRefresh = false): Promise<string> {
  const now = Date.now();
  if (!forceRefresh && cachedEskizToken && now < cachedEskizTokenExpiresAt) {
    return cachedEskizToken;
  }

  const form = new FormData();
  form.append('email', email);
  form.append('password', password);

  const loginRes = await fetchWithTimeout('https://notify.eskiz.uz/api/auth/login', {
    method: 'POST',
    body: form,
  });

  if (!loginRes.ok) {
    const errText = await loginRes.text().catch(() => '');
    throw new Error(`Eskiz avtorizatsiya xatosi (${loginRes.status}): ${errText.slice(0, 140)}`);
  }

  const json = (await loginRes.json()) as { data?: { token?: string } };
  const token = json?.data?.token;
  if (!token) {
    throw new Error('Eskiz token olinmadi.');
  }

  cachedEskizToken = token;
  // Cache token for 20 days (Eskiz tokens normally last 30 days)
  cachedEskizTokenExpiresAt = now + 20 * 24 * 60 * 60 * 1000;
  return token;
}

async function sendEskizSms(
  mobilePhone: string,
  message: string,
  email: string,
  password: string,
  fromName: string,
): Promise<void> {
  const attempt = async (forceRefresh: boolean) => {
    const token = await getEskizToken(email, password, forceRefresh);
    const form = new FormData();
    form.append('mobile_phone', mobilePhone);
    form.append('message', message);
    form.append('from', fromName);

    const res = await fetchWithTimeout('https://notify.eskiz.uz/api/message/sms/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: form,
    });
    return res;
  };

  let res = await attempt(false);
  if (res.status === 401) {
    res = await attempt(true);
  }

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Eskiz SMS yuborish xatosi (${res.status}): ${errBody.slice(0, 180)}`);
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // Lightweight endpoint to check if Eskiz SMS secrets are configured (never leaks secret values)
  app.get('/api/sms/health', (_req: Request, res: Response) => {
    const configured = Boolean(
      process.env.ESKIZ_EMAIL?.trim() &&
        process.env.ESKIZ_PASSWORD?.trim() &&
        process.env.SHOP_PHONE?.trim(),
    );
    res.json({ configured });
  });

  // Extensible payment provider registry (ready to plug in Click / Payme later)
  app.get('/api/payments/providers', (_req: Request, res: Response) => {
    res.json({
      providers: [
        { id: 'card_transfer', label: "Karta orqali o'tkazma (chek bilan)", enabled: true },
        { id: 'click', label: 'Click', enabled: false },
        { id: 'payme', label: 'Payme', enabled: false },
      ],
    });
  });

  // Send SMS alert to shop owner phone via Eskiz.uz when a new order is placed
  app.post('/api/orders/notify-sms', async (req: Request, res: Response) => {
    const clientIp = (req.ip || req.socket.remoteAddress || 'unknown').toString();
    if (!checkSmsRateLimit(clientIp)) {
      res.status(429).json({
        sent: false,
        status: 'failed',
        error: "Juda ko'p SMS so'rov yuborildi. Birozdan keyin urinib ko'ring.",
      });
      return;
    }

    const validation = validateOrderSmsPayload(req.body);
    if (!validation.ok) {
      res.status(400).json({
        sent: false,
        status: 'failed',
        error: validation.error,
      });
      return;
    }

    const eskizEmail = process.env.ESKIZ_EMAIL?.trim() || '';
    const eskizPassword = process.env.ESKIZ_PASSWORD?.trim() || '';
    const shopPhoneRaw = process.env.SHOP_PHONE?.trim() || '';
    const eskizFrom = (process.env.ESKIZ_FROM?.trim() || '4546').slice(0, 11);

    if (!eskizEmail || !eskizPassword || !shopPhoneRaw) {
      res.json({
        sent: false,
        status: 'unconfigured',
        error: 'Eskiz.uz SMS sozlamalari (ESKIZ_EMAIL, ESKIZ_PASSWORD, SHOP_PHONE) Secrets ichida kiritilmagan.',
      });
      return;
    }

    const shopPhone = normalizePhoneForEskiz(shopPhoneRaw);
    if (!/^998\d{9}$/.test(shopPhone)) {
      res.json({
        sent: false,
        status: 'failed',
        error: "SHOP_PHONE noto'g'ri formatda. 998XXXXXXXXX ko'rinishida kiriting.",
      });
      return;
    }

    const { orderCode, customerName, customerPhone, customerAddress, items, totalAmount } = validation.data;
    const itemLines = items
      .map((i) => `${i.productName} (${i.size} x${i.quantity})`)
      .join(', ');

    const smsText = [
      `Sanetti - Yangi buyurtma #${orderCode}`,
      `Xaridor: ${customerName}`,
      `Tel: ${customerPhone}`,
      `Manzil: ${customerAddress}`,
      `Mahsulot: ${itemLines}`,
      `Jami: ${formatSomServer(totalAmount)} so'm`,
      `Iltimos, to'lov chekini tekshiring!`,
    ]
      .join('\n')
      .slice(0, 600);

    try {
      await sendEskizSms(shopPhone, smsText, eskizEmail, eskizPassword, eskizFrom);
      res.json({ sent: true, status: 'sent', error: '' });
    } catch (err) {
      const safeErr =
        err instanceof Error
          ? err.message.slice(0, 320)
          : "SMS yuborishda noma'lum xatolik yuz berdi.";
      console.error('SMS notify error:', safeErr);
      res.json({ sent: false, status: 'failed', error: safeErr });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sanetti server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Sanetti server:', err);
  process.exit(1);
});
