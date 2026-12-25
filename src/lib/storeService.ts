import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError } from './firebase';
import { SEED_PRODUCTS } from './seedProducts';
import {
  type Order,
  type OrderItem,
  type OrderStatus,
  type PaymentStatus,
  type Product,
  type ProductCategory,
  type ProductSizes,
  type SmsStatus,
  type StorePaymentSettings,
  OperationType,
  VALIDATION,
  generateDocId,
  generateOrderCode,
} from '../types';

const productImageCache = new Map<string, string>();

function normalizeSizes(raw: Partial<ProductSizes> | undefined): ProductSizes {
  const clamp = (val: unknown) => {
    const n = Math.floor(Number(val));
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(VALIDATION.SIZE_STOCK_MAX, n);
  };
  return {
    S: clamp(raw?.S),
    M: clamp(raw?.M),
    L: clamp(raw?.L),
    XL: clamp(raw?.XL),
    XXL: clamp(raw?.XXL),
  };
}

function getTimeMillis(value: unknown): number {
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export async function listPublicProducts(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), where('active', '==', true), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Product, 'id'>),
    }));
    return items.sort((a, b) => getTimeMillis(b.createdAt) - getTimeMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllProductsAdmin(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Product, 'id'>),
    }));
    return items.sort((a, b) => getTimeMillis(b.createdAt) - getTimeMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getProductImage(productId: string): Promise<string | null> {
  if (productImageCache.has(productId)) {
    return productImageCache.get(productId) || null;
  }
  const path = `productImages/${productId}`;
  try {
    const snap = await getDoc(doc(db, 'productImages', productId));
    if (!snap.exists()) return null;
    const data = snap.data() as { imageData?: string };
    if (typeof data.imageData === 'string') {
      productImageCache.set(productId, data.imageData);
      return data.imageData;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function seedInitialCatalog(): Promise<number> {
  const path = 'products';
  try {
    const batch = writeBatch(db);
    let count = 0;
    for (const item of SEED_PRODUCTS) {
      const ref = doc(db, 'products', item.id);
      batch.set(ref, {
        name: item.name,
        category: item.category,
        price: item.price,
        description: item.description,
        imageUrl: item.imageUrl,
        hasCustomImage: false,
        sizes: normalizeSizes(item.sizes),
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }
    await batch.commit();
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface SaveProductInput {
  id?: string;
  name: string;
  category: ProductCategory;
  price: number;
  description: string;
  imageUrl: string;
  sizes: ProductSizes;
  active: boolean;
  uploadedImage?: {
    dataUrl: string;
    mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  } | null;
  existingHasCustomImage?: boolean;
}

export async function saveProductWithImage(input: SaveProductInput): Promise<string> {
  const name = input.name.trim().slice(0, VALIDATION.PRODUCT_NAME_MAX);
  const description = input.description.trim().slice(0, VALIDATION.PRODUCT_DESC_MAX);
  const price = Math.round(Number(input.price));
  const category: ProductCategory = input.category === 'kurtka' ? 'kurtka' : 'koylak';

  if (name.length < VALIDATION.PRODUCT_NAME_MIN) {
    throw new Error("Mahsulot nomi kamida 2 ta belgidan iborat bo'lishi kerak.");
  }
  if (!Number.isFinite(price) || price <= 0 || price > VALIDATION.PRODUCT_PRICE_MAX) {
    throw new Error("Narxni to'g'ri kiriting (so'mda musbat son).");
  }

  const productId = input.id && VALIDATION.ID_PATTERN.test(input.id) ? input.id : generateDocId('prd');
  const hasCustomImage = Boolean(input.uploadedImage || input.existingHasCustomImage);
  const imageUrl = input.uploadedImage ? '' : input.imageUrl.trim().slice(0, VALIDATION.IMAGE_URL_MAX);

  if (!hasCustomImage && !imageUrl) {
    throw new Error('Mahsulot rasmini yuklang.');
  }

  const batch = writeBatch(db);
  const productRef = doc(db, 'products', productId);
  const sizes = normalizeSizes(input.sizes);

  if (input.id) {
    batch.update(productRef, {
      name,
      category,
      price,
      description,
      imageUrl,
      hasCustomImage,
      sizes,
      active: Boolean(input.active),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(productRef, {
      name,
      category,
      price,
      description,
      imageUrl,
      hasCustomImage,
      sizes,
      active: Boolean(input.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (input.uploadedImage) {
    const imgRef = doc(db, 'productImages', productId);
    batch.set(imgRef, {
      productId,
      imageData: input.uploadedImage.dataUrl,
      mimeType: input.uploadedImage.mimeType,
      updatedAt: serverTimestamp(),
    });
    productImageCache.set(productId, input.uploadedImage.dataUrl);
  }

  try {
    await batch.commit();
    return productId;
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, `products/${productId}`);
  }
}

export async function updateProductPrice(productId: string, price: number): Promise<void> {
  const cleanPrice = Math.round(Number(price));
  if (!Number.isFinite(cleanPrice) || cleanPrice <= 0 || cleanPrice > VALIDATION.PRODUCT_PRICE_MAX) {
    throw new Error("Narxni to'g'ri kiriting.");
  }
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      price: cleanPrice,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleProductActive(productId: string, active: boolean): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProduct(productId: string, hasCustomImage: boolean): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
    if (hasCustomImage) {
      await deleteDoc(doc(db, 'productImages', productId));
      productImageCache.delete(productId);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getPaymentSettings(): Promise<StorePaymentSettings | null> {
  const path = 'storeSettings/payment';
  try {
    const snap = await getDoc(doc(db, 'storeSettings', 'payment'));
    if (!snap.exists()) return null;
    const data = snap.data() as StorePaymentSettings;
    return {
      cardNumber: data.cardNumber || '',
      cardHolder: data.cardHolder || '',
      bankName: data.bankName || '',
      updatedAt: data.updatedAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePaymentSettings(input: {
  cardNumber: string;
  cardHolder: string;
  bankName: string;
}): Promise<void> {
  const cardNumber = input.cardNumber.replace(/[^\d ]/g, '').trim().slice(0, 23);
  const digitsOnly = cardNumber.replace(/\D/g, '');
  const cardHolder = input.cardHolder.trim().slice(0, VALIDATION.CARD_HOLDER_MAX);
  const bankName = input.bankName.trim().slice(0, VALIDATION.BANK_NAME_MAX);

  if (digitsOnly.length !== 16 || !VALIDATION.CARD_NUMBER_PATTERN.test(cardNumber)) {
    throw new Error("Karta raqami 16 ta raqamdan iborat bo'lishi kerak.");
  }
  if (cardHolder.length < VALIDATION.CARD_HOLDER_MIN) {
    throw new Error("Karta egasining ismini to'liq kiriting.");
  }

  const path = 'storeSettings/payment';
  try {
    await setDoc(doc(db, 'storeSettings', 'payment'), {
      cardNumber,
      cardHolder,
      bankName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface PlaceOrderInput {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  items: OrderItem[];
  totalAmount: number;
  receiptImageData: string;
  receiptMimeType: 'image/jpeg' | 'image/webp' | 'image/png';
}

export interface PlaceOrderResult {
  orderId: string;
  orderCode: string;
  smsStatus: SmsStatus;
  smsError: string;
}

async function notifyOrderSms(payload: {
  orderCode: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  items: OrderItem[];
  totalAmount: number;
}): Promise<{ status: SmsStatus; error: string }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch('/api/orders/notify-sms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderCode: payload.orderCode,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        customerAddress: payload.customerAddress,
        items: payload.items.map((i) => ({
          productName: i.productName,
          size: i.size,
          quantity: i.quantity,
        })),
        totalAmount: payload.totalAmount,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const data = (await res.json().catch(() => null)) as {
      sent?: boolean;
      status?: SmsStatus;
      error?: string;
    } | null;

    if (!data) {
      return { status: 'failed', error: 'SMS serveridan javob olinmadi.' };
    }
    if (data.sent && data.status === 'sent') {
      return { status: 'sent', error: '' };
    }
    return {
      status: data.status === 'unconfigured' ? 'unconfigured' : 'failed',
      error: (data.error || "SMS yuborishda xatolik.").slice(0, VALIDATION.SMS_ERROR_MAX),
    };
  } catch (err) {
    return {
      status: 'failed',
      error: (err instanceof Error ? err.message : "SMS serverga ulanib bo'lmadi.").slice(
        0,
        VALIDATION.SMS_ERROR_MAX,
      ),
    };
  }
}

export async function placeOrderWithReceipt(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  const customerName = input.customerName.trim().slice(0, VALIDATION.CUSTOMER_NAME_MAX);
  const customerPhone = input.customerPhone.trim();
  const customerAddress = input.customerAddress.trim().slice(0, VALIDATION.ADDRESS_MAX);
  const totalAmount = Math.round(Number(input.totalAmount));

  if (customerName.length < VALIDATION.CUSTOMER_NAME_MIN) {
    throw new Error('Ismingizni kiriting.');
  }
  if (!VALIDATION.PHONE_PATTERN.test(customerPhone)) {
    throw new Error("Telefon raqamini +998901234567 formatida kiriting.");
  }
  if (customerAddress.length < VALIDATION.ADDRESS_MIN) {
    throw new Error("Yetkazib berish manzilini to'liqroq kiriting.");
  }
  if (!input.items.length || input.items.length > VALIDATION.MAX_ORDER_ITEMS) {
    throw new Error("Savatchadagi mahsulotlar ro'yxati noto'g'ri.");
  }
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    throw new Error("Buyurtma summasi noto'g'ri.");
  }
  if (!input.receiptImageData || input.receiptImageData.length < 50 || input.receiptImageData.length > VALIDATION.IMAGE_DATA_MAX) {
    throw new Error("To'lov cheki rasmini yuklash majburiy.");
  }

  const orderId = generateDocId('ord');
  const orderCode = generateOrderCode();

  const cleanItems: OrderItem[] = input.items.map((item) => ({
    productId: item.productId,
    productName: item.productName.trim().slice(0, VALIDATION.PRODUCT_NAME_MAX),
    size: item.size,
    quantity: Math.max(1, Math.min(VALIDATION.MAX_ITEM_QTY, Math.round(item.quantity))),
    unitPrice: Math.max(1, Math.round(item.unitPrice)),
  }));

  // Call SMS endpoint first (never blocks saving the order even if SMS fails)
  const smsResult = await notifyOrderSms({
    orderCode,
    customerName,
    customerPhone,
    customerAddress,
    items: cleanItems,
    totalAmount,
  });

  // Atomically write both order & receipt (enforced by Firestore rules existsAfter)
  const batch = writeBatch(db);
  batch.set(doc(db, 'orders', orderId), {
    orderCode,
    customerName,
    customerPhone,
    customerAddress,
    items: cleanItems,
    totalAmount,
    orderStatus: 'yangi',
    paymentStatus: 'tekshirilmoqda',
    paymentProvider: 'card_transfer',
    paymentTransactionId: '',
    hasReceipt: true,
    smsStatus: smsResult.status,
    smsError: smsResult.error.slice(0, VALIDATION.SMS_ERROR_MAX),
    stockDeducted: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'receipts', orderId), {
    orderId,
    imageData: input.receiptImageData,
    mimeType: input.receiptMimeType,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      orderId,
      orderCode,
      smsStatus: smsResult.status,
      smsError: smsResult.error,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }
}

export async function listOrdersAdmin(): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Order, 'id'>),
    }));
    return items.sort((a, b) => getTimeMillis(b.createdAt) - getTimeMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getReceiptAdmin(orderId: string): Promise<string | null> {
  const path = `receipts/${orderId}`;
  try {
    const snap = await getDoc(doc(db, 'receipts', orderId));
    if (!snap.exists()) return null;
    const data = snap.data() as { imageData?: string };
    return typeof data.imageData === 'string' ? data.imageData : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function approveOrderPayment(order: Order): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', order.id);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('Buyurtma topilmadi.');
      }
      const current = orderSnap.data() as Omit<Order, 'id'>;
      const shouldDeduct = !current.stockDeducted;

      // Aggregate quantities per productId first so each product doc is read once
      const deltasByProduct = new Map<string, Partial<ProductSizes>>();
      if (shouldDeduct) {
        for (const item of current.items) {
          const prev = deltasByProduct.get(item.productId) || {};
          prev[item.size] = (prev[item.size] || 0) + item.quantity;
          deltasByProduct.set(item.productId, prev);
        }
      }

      const productSnapshots = new Map<string, ProductSizes>();
      for (const productId of deltasByProduct.keys()) {
        const pSnap = await tx.get(doc(db, 'products', productId));
        if (pSnap.exists()) {
          const pData = pSnap.data() as { sizes?: ProductSizes };
          productSnapshots.set(productId, normalizeSizes(pData.sizes));
        }
      }

      // Apply stock updates
      for (const [productId, deltas] of deltasByProduct.entries()) {
        const existingSizes = productSnapshots.get(productId);
        if (!existingSizes) continue;
        const nextSizes: ProductSizes = { ...existingSizes };
        (['S', 'M', 'L', 'XL', 'XXL'] as const).forEach((sz) => {
          const dec = deltas[sz] || 0;
          if (dec > 0) {
            nextSizes[sz] = Math.max(0, nextSizes[sz] - dec);
          }
        });
        tx.update(doc(db, 'products', productId), {
          sizes: nextSizes,
          updatedAt: serverTimestamp(),
        });
      }

      const nextOrderStatus: OrderStatus =
        current.orderStatus === 'yangi' || current.orderStatus === 'bekor_qilindi'
          ? 'tasdiqlandi'
          : current.orderStatus;

      tx.update(orderRef, {
        paymentStatus: 'tolandi' as PaymentStatus,
        orderStatus: nextOrderStatus,
        stockDeducted: true,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rejectOrderPayment(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      paymentStatus: 'kelmadi' as PaymentStatus,
      orderStatus: 'bekor_qilindi' as OrderStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrderStatusAdmin(orderId: string, orderStatus: OrderStatus): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      orderStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function retryOrderSms(order: Order): Promise<{ status: SmsStatus; error: string }> {
  const result = await notifyOrderSms({
    orderCode: order.orderCode,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerAddress: order.customerAddress,
    items: order.items,
    totalAmount: order.totalAmount,
  });
  const path = `orders/${order.id}`;
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      smsStatus: result.status,
      smsError: result.error.slice(0, VALIDATION.SMS_ERROR_MAX),
      updatedAt: serverTimestamp(),
    });
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function checkSmsHealth(): Promise<boolean> {
  try {
    const res = await fetch('/api/sms/health');
    if (!res.ok) return false;
    const data = (await res.json()) as { configured?: boolean };
    return Boolean(data.configured);
  } catch {
    return false;
  }
}
