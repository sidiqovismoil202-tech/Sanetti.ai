import { useCallback, useEffect, useRef, useState } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CreditCard,
  Eye,
  ImagePlus,
  LogOut,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { ADMIN_EMAIL, auth, googleProvider, isVerifiedAdminUser } from '../lib/firebase';
import { compressImageFile, formatFileSize } from '../lib/imageCompression';
import {
  approveOrderPayment,
  checkSmsHealth,
  deleteProduct,
  getPaymentSettings,
  getReceiptAdmin,
  listAllProductsAdmin,
  listOrdersAdmin,
  rejectOrderPayment,
  retryOrderSms,
  savePaymentSettings,
  saveProductWithImage,
  seedInitialCatalog,
  toggleProductActive,
  updateOrderStatusAdmin,
  updateProductPrice,
} from '../lib/storeService';
import {
  CATEGORY_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  SIZES,
  SMS_STATUS_LABELS,
  type Order,
  type OrderStatus,
  type Product,
  type ProductCategory,
  type ProductSizes,
  type StorePaymentSettings,
  VALIDATION,
  formatCardDisplay,
  formatSom,
  formatTimestamp,
} from '../types';
import { SafeImage } from './SafeImage';

interface AdminPanelProps {
  user: User | null;
  authReady: boolean;
  onCatalogChanged: () => void;
  onPaymentSettingsChanged: (next: StorePaymentSettings) => void;
}

type AdminTab = 'orders' | 'products' | 'payment';

const EMPTY_SIZES: ProductSizes = { S: 0, M: 0, L: 0, XL: 0, XXL: 0 };

function extractUserMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    if (err.message.trim().startsWith('{')) {
      return "Ruxsat yo'q yoki ma'lumot noto'g'ri formatda. Admin sifatida kirganingizni tekshiring.";
    }
    return err.message;
  }
  return fallback;
}

export function AdminPanel({
  user,
  authReady,
  onCatalogChanged,
  onPaymentSettingsChanged,
}: AdminPanelProps) {
  const isAdmin = isVerifiedAdminUser(user);

  const [tab, setTab] = useState<AdminTab>('orders');
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [smsConfigured, setSmsConfigured] = useState<boolean | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Receipt modal
  const [receiptModal, setReceiptModal] = useState<{
    orderCode: string;
    loading: boolean;
    imageData: string | null;
    error: string;
  } | null>(null);

  // Product form modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState<ProductCategory>('koylak');
  const [pPrice, setPPrice] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pSizes, setPSizes] = useState<ProductSizes>({ ...EMPTY_SIZES });
  const [pActive, setPActive] = useState(true);
  const [pImageUrl, setPImageUrl] = useState('');
  const [pUploaded, setPUploaded] = useState<{
    dataUrl: string;
    mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
    sizeBytes: number;
    originalSizeBytes: number;
  } | null>(null);
  const [pCompressing, setPCompressing] = useState(false);
  const [pSaving, setPSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Inline quick price edit & delete confirm
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Payment card form
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [bankName, setBankName] = useState('Uzcard / Humo');
  const [savingCard, setSavingCard] = useState(false);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingData(true);
    try {
      const [ordList, prodList, smsOk] = await Promise.all([
        listOrdersAdmin(),
        listAllProductsAdmin(),
        checkSmsHealth(),
      ]);
      setOrders(ordList);
      setProducts(prodList);
      setSmsConfigured(smsOk);

      const drafts: Record<string, string> = {};
      for (const p of prodList) {
        drafts[p.id] = String(p.price);
      }
      setPriceDrafts(drafts);
    } catch (err) {
      setNotice({
        type: 'err',
        text: extractUserMessage(err, "Ma'lumotlarni yuklashda xatolik."),
      });
    } finally {
      setLoadingData(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadAdminData();
    }
  }, [authReady, isAdmin, loadAdminData]);

  // Also prefill current payment card values from Firestore
  useEffect(() => {
    if (!authReady || !isAdmin) return;
    getPaymentSettings()
      .then((settings) => {
        if (settings) {
          setCardNumber(formatCardDisplay(settings.cardNumber));
          setCardHolder(settings.cardHolder);
          setBankName(settings.bankName || 'Uzcard / Humo');
        }
      })
      .catch(() => undefined);
  }, [authReady, isAdmin]);

  const handleGoogleLogin = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('popup-closed')
          ? 'Kirish oynasi yopildi. Qayta urinib ko\'ring.'
          : extractUserMessage(err, "Google orqali kirib bo'lmadi.");
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setOrders([]);
    setProducts([]);
  };

  const openNewProductForm = () => {
    setEditingProduct(null);
    setPName('');
    setPCategory('koylak');
    setPPrice('');
    setPDesc('');
    setPSizes({ S: 2, M: 5, L: 5, XL: 3, XXL: 1 });
    setPActive(true);
    setPImageUrl('');
    setPUploaded(null);
    setProductFormOpen(true);
  };

  const openEditProductForm = (product: Product) => {
    setEditingProduct(product);
    setPName(product.name);
    setPCategory(product.category);
    setPPrice(String(product.price));
    setPDesc(product.description);
    setPSizes({ ...product.sizes });
    setPActive(product.active);
    setPImageUrl(product.imageUrl);
    setPUploaded(null);
    setProductFormOpen(true);
  };

  const handleProductImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPCompressing(true);
    setNotice(null);
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 960,
        initialQuality: 0.8,
      });
      setPUploaded(compressed);
    } catch (err) {
      setNotice({
        type: 'err',
        text: extractUserMessage(err, "Rasmni siqib bo'lmadi."),
      });
    } finally {
      setPCompressing(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const parsedPrice = Number(pPrice.replace(/\s+/g, ''));
    if (!editingProduct && !pUploaded && !pImageUrl.trim()) {
      setNotice({ type: 'err', text: 'Telefondan mahsulot rasmini yuklang.' });
      return;
    }

    setPSaving(true);
    try {
      await saveProductWithImage({
        id: editingProduct?.id,
        name: pName,
        category: pCategory,
        price: parsedPrice,
        description: pDesc,
        imageUrl: pImageUrl,
        sizes: pSizes,
        active: pActive,
        uploadedImage: pUploaded
          ? { dataUrl: pUploaded.dataUrl, mimeType: pUploaded.mimeType }
          : null,
        existingHasCustomImage: editingProduct?.hasCustomImage ?? false,
      });
      setProductFormOpen(false);
      setNotice({
        type: 'ok',
        text: editingProduct ? 'Mahsulot yangilandi.' : 'Yangi mahsulot qo\'shildi.',
      });
      await loadAdminData();
      onCatalogChanged();
    } catch (err) {
      setNotice({
        type: 'err',
        text: extractUserMessage(err, "Mahsulotni saqlab bo'lmadi."),
      });
    } finally {
      setPSaving(false);
    }
  };

  const handleQuickPriceSave = async (product: Product) => {
    const raw = (priceDrafts[product.id] || '').replace(/\s+/g, '');
    const nextPrice = Number(raw);
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      setNotice({ type: 'err', text: "Narxni to'g'ri kiriting." });
      return;
    }
    setBusyId(product.id);
    try {
      await updateProductPrice(product.id, nextPrice);
      setNotice({ type: 'ok', text: `${product.name} narxi yangilandi.` });
      await loadAdminData();
      onCatalogChanged();
    } catch (err) {
      setNotice({ type: 'err', text: extractUserMessage(err, "Narxni yangilab bo'lmadi.") });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (product: Product) => {
    setBusyId(product.id);
    try {
      await toggleProductActive(product.id, !product.active);
      await loadAdminData();
      onCatalogChanged();
    } catch (err) {
      setNotice({ type: 'err', text: extractUserMessage(err, "Holatni o'zgartirib bo'lmadi.") });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    setBusyId(product.id);
    try {
      await deleteProduct(product.id, product.hasCustomImage);
      setConfirmDeleteId(null);
      setNotice({ type: 'ok', text: 'Mahsulot o\'chirildi.' });
      await loadAdminData();
      onCatalogChanged();
    } catch (err) {
      setNotice({ type: 'err', text: extractUserMessage(err, "Mahsulotni o'chirib bo'lmadi.") });
    } finally {
      setBusyId(null);
    }
  };

  const handleSeedCatalog = async () => {
    setSeeding(true);
    setNotice(null);
    try {
      const count = await seedInitialCatalog();
      setNotice({
        type: 'ok',
        text: `${count} ta boshlang'ich ko'ylak va kurtka qo'shildi.`,
      });
      await loadAdminData();
      onCatalogChanged();
    } catch (err) {
      setNotice({
        type: 'err',
        text: extractUserMessage(err, "Katalogni to'ldirib bo'lmadi."),
      });
    } finally {
      setSeeding(false);
    }
  };

  const handleOpenReceipt = async (order: Order) => {
    setReceiptModal({
      orderCode: order.orderCode,
      loading: true,
      imageData: null,
      error: '',
    });
    try {
      const dataUrl = await getReceiptAdmin(order.id);
      if (!dataUrl) {
        setReceiptModal({
          orderCode: order.orderCode,
          loading: false,
          imageData: null,
          error: 'Chek rasmi topilmadi.',
        });
      } else {
        setReceiptModal({
          orderCode: order.orderCode,
          loading: false,
          imageData: dataUrl,
          error: '',
        });
      }
    } catch (err) {
      setReceiptModal({
        orderCode: order.orderCode,
        loading: false,
        imageData: null,
        error: extractUserMessage(err, "Chekni yuklab bo'lmadi."),
      });
    }
  };

  const handleApprovePayment = async (order: Order) => {
    setBusyId(order.id);
    setNotice(null);
    try {
      await approveOrderPayment(order);
      setNotice({
        type: 'ok',
        text: `#${order.orderCode} to'lov tasdiqlandi va ombor qoldig'i yangilandi.`,
      });
      await loadAdminData();
      onCatalogChanged();
    } catch (err) {
      setNotice({
        type: 'err',
        text: extractUserMessage(err, "To'lovni tasdiqlab bo'lmadi."),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectPayment = async (order: Order) => {
    setBusyId(order.id);
    setNotice(null);
    try {
      await rejectOrderPayment(order.id);
      setNotice({
        type: 'ok',
        text: `#${order.orderCode}: To'lov kelmadi deb belgilandi.`,
      });
      await loadAdminData();
    } catch (err) {
      setNotice({
        type: 'err',
        text: extractUserMessage(err, "Holatni yangilab bo'lmadi."),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleOrderStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    setBusyId(orderId);
    setNotice(null);
    try {
      await updateOrderStatusAdmin(orderId, nextStatus);
      setNotice({ type: 'ok', text: 'Buyurtma holati yangilandi.' });
      await loadAdminData();
    } catch (err) {
      setNotice({
        type: 'err',
        text: extractUserMessage(err, "Buyurtma holatini yangilab bo'lmadi."),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRetrySms = async (order: Order) => {
    setBusyId(order.id);
    setNotice(null);
    try {
      const result = await retryOrderSms(order);
      if (result.status === 'sent') {
        setNotice({ type: 'ok', text: `#${order.orderCode} bo'yicha SMS qayta yuborildi.` });
      } else {
        setNotice({ type: 'err', text: `SMS yuborilmadi: ${result.error}` });
      }
      await loadAdminData();
    } catch (err) {
      setNotice({
        type: 'err',
        text: extractUserMessage(err, "SMS qayta yuborishda xatolik."),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSavingCard(true);
    try {
      const formatted = formatCardDisplay(cardNumber);
      await savePaymentSettings({
        cardNumber: formatted,
        cardHolder: cardHolder.trim(),
        bankName: bankName.trim(),
      });
      setCardNumber(formatted);
      onPaymentSettingsChanged({
        cardNumber: formatted,
        cardHolder: cardHolder.trim(),
        bankName: bankName.trim(),
      });
      setNotice({ type: 'ok', text: "Do'kon karta ma'lumotlari saqlandi." });
    } catch (err) {
      setNotice({
        type: 'err',
        text: extractUserMessage(err, "Karta ma'lumotlarini saqlab bo'lmadi."),
      });
    } finally {
      setSavingCard(false);
    }
  };

  // Auth loading state
  if (!authReady) {
    return (
      <section className="max-w-lg mx-auto px-4 py-20 text-center">
        <p className="text-sm text-[#5A5D66]">Tekshirilmoqda...</p>
      </section>
    );
  }

  // Not signed in
  if (!user) {
    return (
      <section className="max-w-md mx-auto px-4 py-14 sm:py-24">
        <div className="bg-white border border-[#E2E3E7] rounded-2xl p-7 sm:p-9 text-center">
          <h1 className="font-display text-3xl font-semibold text-[#141416] mb-2">
            Sanetti Admin
          </h1>
          <p className="text-sm text-[#5A5D66] leading-relaxed mb-7">
            Faqat do'kon boshqaruvchisi Google akkaunti orqali kirishi mumkin.
          </p>
          {authError && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 text-left">
              {authError}
            </div>
          )}
          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogleLogin}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#141416] text-white text-sm font-medium hover:bg-[#2A2C32] disabled:bg-[#B4B7C0] transition-colors cursor-pointer"
          >
            {signingIn ? 'Kirilmoqda...' : 'Google bilan kirish'}
          </button>
        </div>
      </section>
    );
  }

  // Signed in, but NOT the authorized admin
  if (!isAdmin) {
    return (
      <section className="max-w-md mx-auto px-4 py-14 sm:py-24">
        <div className="bg-white border border-[#E2E3E7] rounded-2xl p-7 sm:p-9 text-center">
          <div className="w-12 h-12 mx-auto rounded-full bg-red-50 text-red-700 flex items-center justify-center mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-semibold text-[#141416] mb-2">Ruxsat berilmagan</h1>
          <p className="text-sm text-[#5A5D66] leading-relaxed mb-6">
            Siz <strong className="text-[#141416]">{user.email}</strong> akkaunti bilan kirdingiz. Admin panel faqat ruxsat etilgan do'kon boshqaruvchisi ({ADMIN_EMAIL}) uchun ochiq.
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#141416] text-white text-sm font-medium hover:bg-[#2A2C32] transition-colors cursor-pointer"
          >
            Chiqish va boshqa akkaunt tanlash
          </button>
        </div>
      </section>
    );
  }

  const pendingPaymentsCount = orders.filter((o) => o.paymentStatus === 'tekshirilmoqda').length;
  const totalRevenue = orders
    .filter((o) => o.paymentStatus === 'tolandi')
    .reduce((sum, o) => sum + o.totalAmount, 0);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 pb-24">
      {/* Top admin header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs text-[#5A5D66] mb-1">Sanetti · Boshqaruv paneli</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141416] leading-tight">
            Admin paneli
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAdminData()}
            disabled={loadingData}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#E2E3E7] text-xs sm:text-sm font-medium text-[#141416] hover:bg-[#EEEEF0] inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
            <span>Yangilash</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#E2E3E7] text-xs sm:text-sm font-medium text-[#5A5D66] hover:text-[#141416] hover:bg-[#EEEEF0] inline-flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Chiqish</span>
          </button>
        </div>
      </div>

      {/* KPI overview strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <div className="bg-white border border-[#E2E3E7] rounded-2xl p-4">
          <p className="text-xs text-[#5A5D66]">Jami buyurtmalar</p>
          <p className="text-2xl font-semibold text-[#141416] tabular-nums mt-1">
            {orders.length}
          </p>
        </div>
        <div className="bg-white border border-[#E2E3E7] rounded-2xl p-4">
          <p className="text-xs text-[#5A5D66]">Chek kutilmoqda</p>
          <p className="text-2xl font-semibold text-[#141416] tabular-nums mt-1">
            {pendingPaymentsCount}
          </p>
        </div>
        <div className="bg-white border border-[#E2E3E7] rounded-2xl p-4">
          <p className="text-xs text-[#5A5D66]">Tasdiqlangan tushum</p>
          <p className="text-xl sm:text-2xl font-semibold text-[#141416] tabular-nums mt-1 truncate">
            {formatSom(totalRevenue)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E3E7] rounded-2xl p-4">
          <p className="text-xs text-[#5A5D66]">Mahsulotlar</p>
          <p className="text-2xl font-semibold text-[#141416] tabular-nums mt-1">
            {products.length}
          </p>
        </div>
      </div>

      {/* Segmented tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#EEEEF0] rounded-xl mb-6 overflow-x-auto max-w-full">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors inline-flex items-center gap-2 cursor-pointer ${
            tab === 'orders' ? 'bg-white text-[#141416] shadow-xs' : 'text-[#5A5D66] hover:text-[#141416]'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Buyurtmalar ({orders.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('products')}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors inline-flex items-center gap-2 cursor-pointer ${
            tab === 'products' ? 'bg-white text-[#141416] shadow-xs' : 'text-[#5A5D66] hover:text-[#141416]'
          }`}
        >
          <span>Mahsulotlar ({products.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('payment')}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors inline-flex items-center gap-2 cursor-pointer ${
            tab === 'payment' ? 'bg-white text-[#141416] shadow-xs' : 'text-[#5A5D66] hover:text-[#141416]'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>To'lov kartasi</span>
        </button>
      </div>

      {/* Feedback banner */}
      {notice && (
        <div
          className={`mb-5 p-3.5 rounded-xl border flex items-start justify-between gap-3 text-sm ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {notice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Yopish"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: ORDERS */}
      {tab === 'orders' && (
        <div className="space-y-4">
          {loadingData && orders.length === 0 ? (
            <div className="bg-white border border-[#E2E3E7] rounded-2xl p-10 text-center text-sm text-[#5A5D66]">
              Buyurtmalar yuklanmoqda...
            </div>
          ) : orders.length === 0 ? (
            <div className="bg-white border border-[#E2E3E7] rounded-2xl p-10 text-center">
              <p className="text-base font-medium text-[#141416] mb-1">Hozircha buyurtmalar yo'q</p>
              <p className="text-sm text-[#5A5D66]">
                Xaridorlar buyurtma berganda bu yerda chek va barcha ma'lumotlari bilan chiqadi.
              </p>
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="bg-white border border-[#E2E3E7] rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-[#E2E3E7]">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <h3 className="text-base font-semibold text-[#141416] tabular-nums">
                        #{order.orderCode}
                      </h3>
                      <span className="text-xs text-[#5A5D66] tabular-nums">
                        {formatTimestamp(order.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-[#141416] mt-1 font-medium">
                      {order.customerName} ·{' '}
                      <a
                        href={`tel:${order.customerPhone}`}
                        className="tabular-nums underline decoration-[#C7CAD2] underline-offset-2"
                      >
                        {order.customerPhone}
                      </a>
                    </p>
                    <p className="text-xs text-[#5A5D66] mt-0.5">{order.customerAddress}</p>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <p className="text-lg font-semibold text-[#141416] tabular-nums">
                      {formatSom(order.totalAmount)}
                    </p>
                    <div className="text-xs text-[#5A5D66] mt-1 space-y-0.5">
                      <p>
                        Buyurtma holati:{' '}
                        <strong className="text-[#141416]">
                          {ORDER_STATUS_LABELS[order.orderStatus]}
                        </strong>
                      </p>
                      <p>
                        To'lov holati:{' '}
                        <strong
                          className={
                            order.paymentStatus === 'tolandi'
                              ? 'text-emerald-700'
                              : order.paymentStatus === 'kelmadi'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }
                        >
                          {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                        </strong>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-1 text-sm">
                  {order.items.map((item, idx) => (
                    <div
                      key={`${order.id}_${idx}`}
                      className="flex items-center justify-between gap-2 text-[#141416]"
                    >
                      <span>
                        {item.productName} · Razmer {item.size} × {item.quantity}
                      </span>
                      <span className="tabular-nums text-[#5A5D66]">
                        {formatSom(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* SMS tracking row */}
                <div
                  className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    order.smsStatus === 'sent'
                      ? 'bg-[#F7F7F8] border-[#E2E3E7] text-[#5A5D66]'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <div className="space-y-0.5">
                    <p className="font-medium">
                      SMS holati: {SMS_STATUS_LABELS[order.smsStatus]}
                    </p>
                    {order.smsError && (
                      <p className="text-[11px] leading-snug opacity-90">{order.smsError}</p>
                    )}
                  </div>
                  {order.smsStatus !== 'sent' && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => void handleRetrySms(order)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-medium hover:bg-amber-100 whitespace-nowrap self-start sm:self-center cursor-pointer"
                    >
                      Qayta SMS yuborish
                    </button>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleOpenReceipt(order)}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F7F7F8] border border-[#D6D8DE] text-xs sm:text-sm font-medium text-[#141416] hover:bg-[#EEEEF0] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Chekni ko'rish</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyId === order.id || order.paymentStatus === 'tolandi'}
                      onClick={() => void handleApprovePayment(order)}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs sm:text-sm font-medium hover:bg-emerald-800 disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>To'lov tasdiqlandi</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyId === order.id || order.paymentStatus === 'kelmadi'}
                      onClick={() => void handleRejectPayment(order)}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-red-200 text-red-700 text-xs sm:text-sm font-medium hover:bg-red-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                    >
                      To'lov kelmadi
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={`status-${order.id}`}
                      className="text-xs text-[#5A5D66] whitespace-nowrap"
                    >
                      Holat:
                    </label>
                    <select
                      id={`status-${order.id}`}
                      disabled={busyId === order.id}
                      value={order.orderStatus}
                      onChange={(e) =>
                        void handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                      }
                      className="min-h-[42px] px-3 rounded-xl border border-[#D6D8DE] bg-white text-xs sm:text-sm text-[#141416] focus:outline-none focus:border-[#141416]"
                    >
                      <option value="yangi">Yangi</option>
                      <option value="tasdiqlandi">Tasdiqlandi</option>
                      <option value="yetkazildi">Yetkazildi</option>
                      <option value="bekor_qilindi">Bekor qilindi</option>
                    </select>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2: PRODUCTS */}
      {tab === 'products' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#5A5D66]">
              Do'konda faqat erkaklar ko'ylagi va kurtkasi qo'shiladi.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {products.length === 0 && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void handleSeedCatalog()}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-[#D6D8DE] text-sm font-medium text-[#141416] hover:bg-[#EEEEF0] cursor-pointer"
                >
                  {seeding ? "Yuklanmoqda..." : "Namuna katalog qo'shish (5 ta)"}
                </button>
              )}
              <button
                type="button"
                onClick={openNewProductForm}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#141416] text-white text-sm font-medium hover:bg-[#2A2C32] inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Mahsulot qo'shish</span>
              </button>
            </div>
          </div>

          {products.length === 0 ? (
            <div className="bg-white border border-[#E2E3E7] rounded-2xl p-10 text-center">
              <p className="text-base font-medium text-[#141416] mb-1">
                Hali mahsulot qo'shilmagan
              </p>
              <p className="text-sm text-[#5A5D66] mb-5">
                Yuqoridagi tugma bilan 5 ta tayyor Sanetti modelini yuklashingiz yoki o'zingiz telefondan rasm bilan qo'shishingiz mumkin.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {products.map((product) => (
                <div
                  key={product.id}
                  className="bg-white border border-[#E2E3E7] rounded-2xl p-4 flex flex-col sm:flex-row gap-4"
                >
                  <div className="w-20 h-24 rounded-xl overflow-hidden bg-[#EEEEF0] shrink-0">
                    <SafeImage
                      productId={product.id}
                      imageUrl={product.imageUrl}
                      hasCustomImage={product.hasCustomImage}
                      alt={product.name}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs text-[#5A5D66]">
                          {CATEGORY_LABELS[product.category]} ·{' '}
                          {product.active ? "Ko'rinadi" : 'Yashirilgan'}
                        </p>
                        <h3 className="text-base font-semibold text-[#141416]">
                          {product.name}
                        </h3>
                      </div>
                      <p className="text-sm font-semibold text-[#141416] tabular-nums">
                        {formatSom(product.price)}
                      </p>
                    </div>

                    <p className="text-xs text-[#5A5D66] tabular-nums">
                      Razmerlar:{' '}
                      {SIZES.map((s) => `${s}:${product.sizes?.[s] ?? 0}`).join(' · ')}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {/* Quick price edit */}
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1000}
                          step={1000}
                          aria-label={`${product.name} narxi`}
                          value={priceDrafts[product.id] ?? String(product.price)}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({
                              ...prev,
                              [product.id]: e.target.value,
                            }))
                          }
                          className="w-32 min-h-[38px] px-2.5 rounded-lg border border-[#D6D8DE] text-xs tabular-nums focus:outline-none focus:border-[#141416]"
                        />
                        <button
                          type="button"
                          disabled={busyId === product.id}
                          onClick={() => void handleQuickPriceSave(product)}
                          className="min-h-[38px] px-3 rounded-lg bg-[#F7F7F8] border border-[#D6D8DE] text-xs font-medium text-[#141416] hover:bg-[#EEEEF0] cursor-pointer"
                        >
                          Narxni saqlash
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditProductForm(product)}
                        className="min-h-[38px] px-3 rounded-lg bg-white border border-[#D6D8DE] text-xs font-medium text-[#141416] hover:bg-[#F7F7F8] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Tahrirlash</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyId === product.id}
                        onClick={() => void handleToggleActive(product)}
                        className="min-h-[38px] px-3 rounded-lg bg-white border border-[#D6D8DE] text-xs font-medium text-[#5A5D66] hover:text-[#141416] cursor-pointer"
                      >
                        {product.active ? 'Yashirish' : "Ko'rsatish"}
                      </button>

                      {confirmDeleteId === product.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === product.id}
                            onClick={() => void handleDeleteProduct(product)}
                            className="min-h-[38px] px-3 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 cursor-pointer"
                          >
                            Ha, o'chirish
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[38px] px-3 rounded-lg bg-white border border-[#D6D8DE] text-xs text-[#5A5D66] cursor-pointer"
                          >
                            Bekor
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(product.id)}
                          className="min-h-[38px] px-3 rounded-lg bg-white border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>O'chirish</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PAYMENT CARD & SMS INFO */}
      {tab === 'payment' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveCard}
            className="lg:col-span-7 bg-white border border-[#E2E3E7] rounded-2xl p-6 space-y-5"
          >
            <div>
              <h2 className="text-lg font-semibold text-[#141416]">
                Do'kon to'lov kartasi
              </h2>
              <p className="text-xs text-[#5A5D66] mt-1">
                Ushbu karta raqami va egasining ismi buyurtma berishda xaridorlarga ko'rsatiladi. Faqat admin o'zgartira oladi.
              </p>
            </div>

            <div>
              <label htmlFor="store-card-number" className="block text-xs font-medium text-[#5A5D66] mb-1.5">
                Karta raqami (16 ta raqam)
              </label>
              <input
                id="store-card-number"
                type="text"
                inputMode="numeric"
                required
                value={cardNumber}
                onChange={(e) => setCardNumber(formatCardDisplay(e.target.value))}
                placeholder="8600 0000 0000 0000"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D6D8DE] text-base font-medium tabular-nums tracking-wider focus:outline-none focus:border-[#141416]"
              />
            </div>

            <div>
              <label htmlFor="store-card-holder" className="block text-xs font-medium text-[#5A5D66] mb-1.5">
                Karta egasining ismi
              </label>
              <input
                id="store-card-holder"
                type="text"
                required
                maxLength={VALIDATION.CARD_HOLDER_MAX}
                value={cardHolder}
                onChange={(e) => setCardHolder(e.target.value)}
                placeholder="Masalan: ISMOIL SIDIQOV"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D6D8DE] text-sm focus:outline-none focus:border-[#141416]"
              />
            </div>

            <div>
              <label htmlFor="store-bank-name" className="block text-xs font-medium text-[#5A5D66] mb-1.5">
                Karta turi / Bank nomi (ixtiyoriy)
              </label>
              <input
                id="store-bank-name"
                type="text"
                maxLength={VALIDATION.BANK_NAME_MAX}
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Uzcard / Humo"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D6D8DE] text-sm focus:outline-none focus:border-[#141416]"
              />
            </div>

            <button
              type="submit"
              disabled={savingCard}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-[#141416] text-white text-sm font-medium hover:bg-[#2A2C32] disabled:opacity-60 cursor-pointer"
            >
              {savingCard ? 'Saqlanmoqda...' : "Karta ma'lumotlarini saqlash"}
            </button>
          </form>

          <div className="lg:col-span-5 bg-white border border-[#E2E3E7] rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-[#141416]">
              Eskiz.uz SMS xabarnoma
            </h2>
            <p className="text-sm text-[#5A5D66] leading-relaxed">
              Holati:{' '}
              <strong className={smsConfigured ? 'text-emerald-700' : 'text-amber-700'}>
                {smsConfigured === null
                  ? 'Tekshirilmoqda...'
                  : smsConfigured
                    ? 'Sozlangan (Secrets mavjud)'
                    : 'Hali sozlanmagan'}
              </strong>
            </p>
            <p className="text-xs text-[#5A5D66] leading-relaxed">
              Xavfsizlik uchun Eskiz.uz login, parol va do'kon telefon raqami faqat server Secrets bo'limida saqlanadi:
            </p>
            <ul className="text-xs text-[#141416] space-y-1.5 font-mono bg-[#F7F7F8] border border-[#E2E3E7] rounded-xl p-3.5">
              <li>ESKIZ_EMAIL</li>
              <li>ESKIZ_PASSWORD</li>
              <li>SHOP_PHONE (998XXXXXXXXX)</li>
              <li>ESKIZ_FROM (ixtiyoriy, 4546)</li>
            </ul>
            <p className="text-xs text-[#5A5D66] leading-relaxed">
              SMS ketmasa ham buyurtma Firebase'da saqlanadi va xato Buyurtmalar bo'limida ko'rinadi. Keyinchalik Click yoki Payme ulash uchun to'lov adapteri tayyorlab qo'yilgan.
            </p>
          </div>
        </div>
      )}

      {/* PRODUCT ADD/EDIT MODAL */}
      {productFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full sm:max-w-xl max-h-[92vh] rounded-t-3xl sm:rounded-2xl border border-[#E2E3E7] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E3E7] flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-[#141416]">
                {editingProduct ? 'Mahsulotni tahrirlash' : "Yangi mahsulot qo'shish"}
              </h3>
              <button
                type="button"
                onClick={() => setProductFormOpen(false)}
                className="w-9 h-9 rounded-lg hover:bg-[#F7F7F8] flex items-center justify-center cursor-pointer"
                aria-label="Yopish"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              id="admin-product-form"
              onSubmit={handleSaveProduct}
              className="flex-1 overflow-y-auto p-5 space-y-4"
            >
              {/* Phone image uploader */}
              <div>
                <label className="block text-xs font-medium text-[#5A5D66] mb-1.5">
                  Mahsulot rasmi (telefondan yuklash, avtomatik siqiladi)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleProductImageUpload}
                  className="hidden"
                />
                <div className="flex items-center gap-4">
                  <div className="w-20 h-24 rounded-xl overflow-hidden bg-[#EEEEF0] shrink-0 border border-[#E2E3E7]">
                    {pUploaded ? (
                      <img
                        src={pUploaded.dataUrl}
                        alt="Yangi rasm"
                        className="w-full h-full object-cover"
                      />
                    ) : editingProduct ? (
                      <SafeImage
                        productId={editingProduct.id}
                        imageUrl={editingProduct.imageUrl}
                        hasCustomImage={editingProduct.hasCustomImage}
                        alt={editingProduct.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#9094A0]">
                        <ImagePlus className="w-6 h-6" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <button
                      type="button"
                      disabled={pCompressing}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F7F7F8] border border-[#D6D8DE] text-xs sm:text-sm font-medium text-[#141416] hover:bg-[#EEEEF0] cursor-pointer"
                    >
                      {pCompressing
                        ? 'Rasm siqilmoqda...'
                        : pUploaded || editingProduct
                          ? 'Rasmni almashtirish'
                          : 'Rasm tanlash'}
                    </button>
                    {pUploaded && (
                      <p className="text-xs text-[#5A5D66] tabular-nums mt-1.5">
                        Siqildi: {formatFileSize(pUploaded.originalSizeBytes)} →{' '}
                        {formatFileSize(pUploaded.sizeBytes)}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="prd-name" className="block text-xs font-medium text-[#5A5D66] mb-1.5">
                  Mahsulot nomi
                </label>
                <input
                  id="prd-name"
                  type="text"
                  required
                  maxLength={VALIDATION.PRODUCT_NAME_MAX}
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="Masalan: Oq Oxford ko'ylak"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D6D8DE] text-sm focus:outline-none focus:border-[#141416]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prd-category" className="block text-xs font-medium text-[#5A5D66] mb-1.5">
                    Turi
                  </label>
                  <select
                    id="prd-category"
                    value={pCategory}
                    onChange={(e) => setPCategory(e.target.value as ProductCategory)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D6D8DE] bg-white text-sm focus:outline-none focus:border-[#141416]"
                  >
                    <option value="koylak">Ko'ylak</option>
                    <option value="kurtka">Kurtka</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="prd-price" className="block text-xs font-medium text-[#5A5D66] mb-1.5">
                    Narxi (so'mda)
                  </label>
                  <input
                    id="prd-price"
                    type="number"
                    required
                    min={1000}
                    max={VALIDATION.PRODUCT_PRICE_MAX}
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                    placeholder="350000"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D6D8DE] text-sm tabular-nums focus:outline-none focus:border-[#141416]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="prd-desc" className="block text-xs font-medium text-[#5A5D66] mb-1.5">
                  Tavsifi
                </label>
                <textarea
                  id="prd-desc"
                  rows={3}
                  maxLength={VALIDATION.PRODUCT_DESC_MAX}
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  placeholder="Mato turi, fasl va bichimi haqida qisqa ma'lumot"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D6D8DE] text-sm focus:outline-none focus:border-[#141416] resize-none"
                />
              </div>

              <div>
                <p className="text-xs font-medium text-[#5A5D66] mb-2">
                  Razmerlar bo'yicha soni (0 bo'lsa tugagan deb chiqadi)
                </p>
                <div className="grid grid-cols-5 gap-2">
                  {SIZES.map((sz) => (
                    <div key={sz}>
                      <label
                        htmlFor={`size-${sz}`}
                        className="block text-[11px] font-medium text-center text-[#5A5D66] mb-1"
                      >
                        {sz}
                      </label>
                      <input
                        id={`size-${sz}`}
                        type="number"
                        min={0}
                        max={VALIDATION.SIZE_STOCK_MAX}
                        value={pSizes[sz]}
                        onChange={(e) =>
                          setPSizes((prev) => ({
                            ...prev,
                            [sz]: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                          }))
                        }
                        className="w-full min-h-[42px] px-2 text-center rounded-xl border border-[#D6D8DE] text-sm tabular-nums focus:outline-none focus:border-[#141416]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-[#141416] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={pActive}
                  onChange={(e) => setPActive(e.target.checked)}
                  className="w-4 h-4 accent-[#141416]"
                />
                <span>Do'konda ko'rinsin</span>
              </label>
            </form>

            <div className="px-5 py-4 border-t border-[#E2E3E7] flex items-center justify-end gap-2 shrink-0 bg-white">
              <button
                type="button"
                onClick={() => setProductFormOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#D6D8DE] text-sm font-medium text-[#5A5D66] cursor-pointer"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                form="admin-product-form"
                disabled={pSaving || pCompressing}
                className="min-h-[44px] px-6 py-2 rounded-xl bg-[#141416] text-white text-sm font-medium hover:bg-[#2A2C32] disabled:opacity-60 cursor-pointer"
              >
                {pSaving ? 'Saqlanmoqda...' : 'Saqlash'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RECEIPT VIEWER MODAL (ADMIN ONLY) */}
      {receiptModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReceiptModal(null);
          }}
        >
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-[#E2E3E7]">
            <div className="px-5 py-4 border-b border-[#E2E3E7] flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#141416] tabular-nums">
                To'lov cheki · #{receiptModal.orderCode}
              </h3>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                aria-label="Yopish"
                className="w-9 h-9 rounded-lg hover:bg-[#F7F7F8] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-auto flex items-center justify-center bg-[#F7F7F8] min-h-[260px]">
              {receiptModal.loading ? (
                <p className="text-sm text-[#5A5D66]">Chek yuklanmoqda...</p>
              ) : receiptModal.error ? (
                <p className="text-sm text-red-700">{receiptModal.error}</p>
              ) : receiptModal.imageData ? (
                <img
                  src={receiptModal.imageData}
                  alt={`#${receiptModal.orderCode} chek rasmi`}
                  className="max-w-full max-h-[70vh] rounded-lg object-contain"
                />
              ) : null}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
