export type ProductCategory = 'koylak' | 'kurtka';

export type SizeKey = 'S' | 'M' | 'L' | 'XL' | 'XXL';

export const SIZES: SizeKey[] = ['S', 'M', 'L', 'XL', 'XXL'];

export type OrderStatus = 'yangi' | 'tasdiqlandi' | 'yetkazildi' | 'bekor_qilindi';

export type PaymentStatus = 'tekshirilmoqda' | 'tolandi' | 'kelmadi';

export type PaymentProvider = 'card_transfer' | 'click' | 'payme';

export type SmsStatus = 'sent' | 'failed' | 'unconfigured' | 'pending';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

// Validation constants synced verbatim with firebase-blueprint.json & firestore.rules
export const VALIDATION = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  PRODUCT_NAME_MIN: 2,
  PRODUCT_NAME_MAX: 100,
  PRODUCT_PRICE_MAX: 100_000_000,
  PRODUCT_DESC_MAX: 1200,
  IMAGE_URL_MAX: 500,
  IMAGE_DATA_MAX: 450_000,
  SIZE_STOCK_MAX: 10_000,
  CARD_NUMBER_PATTERN: /^[0-9 ]{16,23}$/,
  CARD_HOLDER_MIN: 2,
  CARD_HOLDER_MAX: 100,
  BANK_NAME_MAX: 60,
  ORDER_CODE_PATTERN: /^SNT-[A-Z0-9]{4,12}$/,
  CUSTOMER_NAME_MIN: 2,
  CUSTOMER_NAME_MAX: 100,
  PHONE_PATTERN: /^\+998[0-9]{9}$/,
  ADDRESS_MIN: 5,
  ADDRESS_MAX: 300,
  SMS_ERROR_MAX: 400,
  MAX_ORDER_ITEMS: 20,
  MAX_ITEM_QTY: 50,
} as const;

export interface ProductSizes {
  S: number;
  M: number;
  L: number;
  XL: number;
  XXL: number;
}

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  price: number;
  description: string;
  imageUrl: string;
  hasCustomImage: boolean;
  sizes: ProductSizes;
  active: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface StorePaymentSettings {
  cardNumber: string;
  cardHolder: string;
  bankName: string;
  updatedAt?: unknown;
}

export interface OrderItem {
  productId: string;
  productName: string;
  size: SizeKey;
  quantity: number;
  unitPrice: number;
}

export interface Order {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  items: OrderItem[];
  totalAmount: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentProvider: PaymentProvider;
  paymentTransactionId: string;
  hasReceipt: boolean;
  smsStatus: SmsStatus;
  smsError: string;
  stockDeducted: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface CartItem {
  productId: string;
  productName: string;
  category: ProductCategory;
  size: SizeKey;
  quantity: number;
  unitPrice: number;
  maxStock: number;
  imageUrl: string;
  hasCustomImage: boolean;
}

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  koylak: "Ko'ylak",
  kurtka: 'Kurtka',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  yangi: 'Yangi',
  tasdiqlandi: 'Tasdiqlandi',
  yetkazildi: 'Yetkazildi',
  bekor_qilindi: 'Bekor qilindi',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  tekshirilmoqda: 'Tekshirilmoqda',
  tolandi: "To'landi",
  kelmadi: 'Kelmadi',
};

export const SMS_STATUS_LABELS: Record<SmsStatus, string> = {
  sent: 'SMS yuborildi',
  failed: 'SMS xato',
  unconfigured: 'SMS sozlanmagan',
  pending: 'SMS kutilmoqda',
};

export function formatSom(amount: number): string {
  return `${Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so'm`;
}

export function formatCardDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function normalizeUzPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '+998';
  if (digits.startsWith('998')) {
    return `+${digits.slice(0, 12)}`;
  }
  return `+998${digits.slice(0, 9)}`;
}

export function generateOrderCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SNT-${suffix}`;
}

export function generateDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function formatTimestamp(value: unknown): string {
  if (!value) return '—';
  let date: Date | null = null;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    date = (value as { toDate: () => Date }).toDate();
  } else if (value instanceof Date) {
    date = value;
  }
  if (!date || Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}.${mm}.${yyyy} ${hh}:${min}`;
}
