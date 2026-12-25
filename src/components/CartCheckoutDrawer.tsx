import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ImagePlus,
  Minus,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { compressImageFile, formatFileSize } from '../lib/imageCompression';
import { PAYMENT_PROVIDERS } from '../lib/payments';
import { placeOrderWithReceipt } from '../lib/storeService';
import {
  CATEGORY_LABELS,
  type CartItem,
  type StorePaymentSettings,
  VALIDATION,
  formatCardDisplay,
  formatSom,
  normalizeUzPhoneInput,
} from '../types';
import { SafeImage } from './SafeImage';

interface CartCheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (productId: string, size: CartItem['size'], delta: number) => void;
  onRemoveItem: (productId: string, size: CartItem['size']) => void;
  onClearCart: () => void;
  paymentSettings: StorePaymentSettings | null;
}

type DrawerStep = 'cart' | 'checkout' | 'success';

export function CartCheckoutDrawer({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  paymentSettings,
}: CartCheckoutDrawerProps) {
  const [step, setStep] = useState<DrawerStep>('cart');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('+998');
  const [customerAddress, setCustomerAddress] = useState('');
  const [receiptData, setReceiptData] = useState<{
    dataUrl: string;
    mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
    sizeBytes: number;
    originalSizeBytes: number;
  } | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [orderResult, setOrderResult] = useState<{
    orderCode: string;
    total: number;
    smsStatus: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (step === 'success') return;
    setError('');
  }, [open, step]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const totalAmount = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const cardConfigured = Boolean(
    paymentSettings?.cardNumber?.replace(/\D/g, '').length === 16 &&
      paymentSettings?.cardHolder?.trim(),
  );

  const handleCopyCard = async () => {
    if (!paymentSettings?.cardNumber) return;
    const digitsOnly = paymentSettings.cardNumber.replace(/\s/g, '');
    try {
      await navigator.clipboard.writeText(digitsOnly);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Karta raqamini qo'lda belgilab nusxalang.");
    }
  };

  const handleReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setCompressing(true);
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 1100,
        initialQuality: 0.78,
      });
      setReceiptData({
        dataUrl: compressed.dataUrl,
        mimeType: compressed.mimeType,
        sizeBytes: compressed.sizeBytes,
        originalSizeBytes: compressed.originalSizeBytes,
      });
    } catch (err) {
      setReceiptData(null);
      setError(err instanceof Error ? err.message : "Chek rasmini yuklab bo'lmadi.");
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!items.length) {
      setError('Savatcha bo\'sh.');
      return;
    }
    if (!cardConfigured) {
      setError("Do'kon karta raqami hali sozlanmagan. Iltimos, birozdan keyin urinib ko'ring.");
      return;
    }
    const cleanName = customerName.trim();
    const cleanAddress = customerAddress.trim();
    const cleanPhone = customerPhone.trim();

    if (cleanName.length < VALIDATION.CUSTOMER_NAME_MIN) {
      setError('Ismingizni kiriting.');
      return;
    }
    if (!VALIDATION.PHONE_PATTERN.test(cleanPhone)) {
      setError("Telefon raqamini to'liq kiriting: +998901234567");
      return;
    }
    if (cleanAddress.length < VALIDATION.ADDRESS_MIN) {
      setError("Yetkazib berish manzilini to'liq kiriting.");
      return;
    }
    if (!receiptData) {
      setError("To'lov cheki rasmini yuklang. Cheksiz buyurtma yuborilmaydi.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await placeOrderWithReceipt({
        customerName: cleanName,
        customerPhone: cleanPhone,
        customerAddress: cleanAddress,
        items: items.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          size: item.size,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
        totalAmount,
        receiptImageData: receiptData.dataUrl,
        receiptMimeType: receiptData.mimeType,
      });

      setOrderResult({
        orderCode: result.orderCode,
        total: totalAmount,
        smsStatus: result.smsStatus,
      });
      onClearCart();
      setCustomerName('');
      setCustomerPhone('+998');
      setCustomerAddress('');
      setReceiptData(null);
      setStep('success');
    } catch (err) {
      setError(
        err instanceof Error && err.message && !err.message.startsWith('{')
          ? err.message
          : "Buyurtmani yuborishda xatolik yuz berdi. Qayta urinib ko'ring.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    if (step === 'success') {
      setStep('cart');
      setOrderResult(null);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Savatcha va buyurtma"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="bg-white w-full sm:max-w-lg h-full flex flex-col border-l border-[#E2E3E7]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E3E7] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep('cart');
                }}
                aria-label="Savatchaga qaytish"
                className="w-9 h-9 -ml-2 rounded-lg hover:bg-[#F7F7F8] flex items-center justify-center text-[#141416] cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <h2 className="text-base font-semibold text-[#141416]">
              {step === 'cart'
                ? 'Savatcha'
                : step === 'checkout'
                  ? 'Buyurtma va to\'lov'
                  : 'Buyurtma qabul qilindi'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Yopish"
            className="w-10 h-10 -mr-2 rounded-lg hover:bg-[#F7F7F8] flex items-center justify-center text-[#5A5D66] hover:text-[#141416] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {step === 'cart' && (
            <>
              {items.length === 0 ? (
                <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-6">
                  <p className="text-base font-medium text-[#141416] mb-1.5">
                    Savatchangiz bo'sh
                  </p>
                  <p className="text-sm text-[#5A5D66] mb-6">
                    Ko'ylak yoki kurtka tanlab, razmerini savatchaga qo'shing.
                  </p>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#141416] text-white text-sm font-medium hover:bg-[#2A2C32] cursor-pointer"
                  >
                    Xaridni davom ettirish
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#E2E3E7]">
                  {items.map((item) => (
                    <div
                      key={`${item.productId}_${item.size}`}
                      className="py-4 first:pt-0 flex gap-4"
                    >
                      <div className="w-20 h-24 rounded-xl overflow-hidden bg-[#EEEEF0] shrink-0">
                        <SafeImage
                          productId={item.productId}
                          imageUrl={item.imageUrl}
                          hasCustomImage={item.hasCustomImage}
                          alt={item.productName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-semibold text-[#141416] line-clamp-2">
                              {item.productName}
                            </h3>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.productId, item.size)}
                              aria-label="O'chirish"
                              className="p-1.5 -mr-1.5 -mt-1 text-[#787B85] hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <p className="text-xs text-[#5A5D66] mt-0.5">
                            {CATEGORY_LABELS[item.category]} · Razmer: {item.size}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-3">
                          <div className="inline-flex items-center border border-[#E2E3E7] rounded-lg">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.productId, item.size, -1)}
                              aria-label="Kamaytirish"
                              className="w-9 h-9 flex items-center justify-center text-[#141416] hover:bg-[#F7F7F8] rounded-l-lg cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-sm font-medium tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={item.quantity >= item.maxStock}
                              onClick={() => onUpdateQty(item.productId, item.size, 1)}
                              aria-label="Ko'paytirish"
                              className="w-9 h-9 flex items-center justify-center text-[#141416] hover:bg-[#F7F7F8] disabled:text-[#B4B7C0] disabled:cursor-not-allowed rounded-r-lg cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <span className="text-sm font-semibold text-[#141416] tabular-nums">
                            {formatSom(item.unitPrice * item.quantity)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {step === 'checkout' && (
            <form id="sanetti-checkout-form" onSubmit={handleSubmitOrder} className="space-y-6">
              {/* Order items compact summary */}
              <div className="pb-4 border-b border-[#E2E3E7]">
                <p className="text-xs font-medium text-[#5A5D66] mb-2">Buyurtma tarkibi</p>
                <div className="space-y-1.5">
                  {items.map((item) => (
                    <div
                      key={`${item.productId}_${item.size}`}
                      className="flex items-center justify-between text-sm gap-3"
                    >
                      <span className="text-[#141416] truncate">
                        {item.productName} ({item.size} × {item.quantity})
                      </span>
                      <span className="text-[#141416] font-medium tabular-nums shrink-0">
                        {formatSom(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-3 mt-3 border-t border-[#E2E3E7]">
                  <span className="text-sm font-semibold text-[#141416]">Jami summa</span>
                  <span className="text-lg font-semibold text-[#141416] tabular-nums">
                    {formatSom(totalAmount)}
                  </span>
                </div>
              </div>

              {/* Customer info */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-[#141416]">1. Xaridor ma'lumotlari</h3>
                <div>
                  <label htmlFor="buyer-name" className="block text-xs font-medium text-[#5A5D66] mb-1.5">
                    Ismingiz
                  </label>
                  <input
                    id="buyer-name"
                    type="text"
                    required
                    maxLength={VALIDATION.CUSTOMER_NAME_MAX}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Masalan: Jasur Karimov"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D6D8DE] bg-white text-sm text-[#141416] placeholder:text-[#9094A0] focus:outline-none focus:border-[#141416]"
                  />
                </div>

                <div>
                  <label htmlFor="buyer-phone" className="block text-xs font-medium text-[#5A5D66] mb-1.5">
                    Telefon raqami (+998)
                  </label>
                  <input
                    id="buyer-phone"
                    type="tel"
                    required
                    inputMode="tel"
                    maxLength={13}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(normalizeUzPhoneInput(e.target.value))}
                    placeholder="+998901234567"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D6D8DE] bg-white text-sm text-[#141416] tabular-nums placeholder:text-[#9094A0] focus:outline-none focus:border-[#141416]"
                  />
                </div>

                <div>
                  <label htmlFor="buyer-address" className="block text-xs font-medium text-[#5A5D66] mb-1.5">
                    Yetkazib berish manzili
                  </label>
                  <textarea
                    id="buyer-address"
                    required
                    rows={2}
                    maxLength={VALIDATION.ADDRESS_MAX}
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="Shahar/tuman, ko'cha, uy va mo'ljal"
                    className="w-full px-3.5 py-3 rounded-xl border border-[#D6D8DE] bg-white text-sm text-[#141416] placeholder:text-[#9094A0] focus:outline-none focus:border-[#141416] resize-none"
                  />
                </div>
              </div>

              {/* Payment info: strictly card transfer only */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-[#141416]">2. Karta orqali to'lov</h3>

                <div className="bg-[#F7F7F8] border border-[#E2E3E7] rounded-2xl p-4 space-y-3">
                  {cardConfigured && paymentSettings ? (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs text-[#5A5D66]">
                            {paymentSettings.bankName || "Do'kon kartasi"}
                          </p>
                          <p className="text-lg font-semibold text-[#141416] tabular-nums tracking-wider mt-0.5">
                            {formatCardDisplay(paymentSettings.cardNumber)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyCard}
                          className="min-h-[40px] px-3 py-2 rounded-lg bg-white border border-[#D6D8DE] text-xs font-medium text-[#141416] hover:bg-[#EEEEF0] transition-colors inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          {copied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                              <span>Nusxalandi</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Raqamni nusxalash</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="pt-2 border-t border-[#E2E3E7] flex items-center justify-between text-sm">
                        <span className="text-[#5A5D66]">Karta egasi</span>
                        <span className="font-medium text-[#141416]">
                          {paymentSettings.cardHolder}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-[#5A5D66]">To'lov summasi</span>
                        <span className="font-semibold text-[#141416] tabular-nums">
                          {formatSom(totalAmount)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-[#5A5D66]">
                      Do'kon karta raqami hali admin tomonidan kiritilmagan. Admin paneli → To'lov kartasi bo'limidan qo'shing.
                    </p>
                  )}
                </div>

                {/* Security guarantee message */}
                <div className="flex items-start gap-2.5 text-xs text-[#5A5D66] leading-relaxed">
                  <ShieldCheck className="w-4 h-4 text-[#1C2434] shrink-0 mt-0.5" aria-hidden="true" />
                  <p>
                    Pulni o'z bank ilovangiz (Click, Payme va h.k.) orqali o'tkazing. <strong className="font-medium text-[#141416]">Sanetti hech qachon karta raqamingiz, amal muddati yoki SMS kodingizni so'ramaydi.</strong>
                  </p>
                </div>

                {/* Extensible payment method hint */}
                <div className="text-xs text-[#787B85] flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>Mavjud usul:</span>
                  {PAYMENT_PROVIDERS.map((p, idx) => (
                    <span key={p.id}>
                      <span className={p.enabled ? 'text-[#141416] font-medium' : ''}>
                        {p.label}
                      </span>
                      {idx < PAYMENT_PROVIDERS.length - 1 && <span className="ml-2">·</span>}
                    </span>
                  ))}
                </div>

                {/* Mandatory receipt upload */}
                <div>
                  <label className="block text-xs font-medium text-[#141416] mb-1.5">
                    3. To'lov cheki rasmi (majburiy)
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleReceiptChange}
                    className="hidden"
                  />

                  {receiptData ? (
                    <div className="border border-[#E2E3E7] rounded-xl p-3 flex items-center gap-3 bg-white">
                      <img
                        src={receiptData.dataUrl}
                        alt="To'lov cheki"
                        className="w-16 h-20 object-cover rounded-lg bg-[#EEEEF0] shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-[#141416]">Chek yuklandi</p>
                        <p className="text-xs text-[#5A5D66] tabular-nums mt-0.5">
                          Siqildi: {formatFileSize(receiptData.originalSizeBytes)} →{' '}
                          {formatFileSize(receiptData.sizeBytes)}
                        </p>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="text-xs font-medium text-[#141416] underline mt-2 cursor-pointer"
                        >
                          Boshqa rasm tanlash
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={compressing}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full min-h-[108px] px-4 py-5 rounded-xl border border-dashed border-[#C7CAD2] bg-[#F7F7F8] hover:bg-[#EEEEF0] transition-colors flex flex-col items-center justify-center text-center gap-2 cursor-pointer"
                    >
                      <ImagePlus className="w-6 h-6 text-[#5A5D66]" aria-hidden="true" />
                      <span className="text-sm font-medium text-[#141416]">
                        {compressing ? 'Rasm siqilmoqda...' : 'Chek rasmini yuklash'}
                      </span>
                      <span className="text-xs text-[#5A5D66]">
                        Galereyadan yoki skrinshotdan tanlang (avtomatik siqiladi)
                      </span>
                    </button>
                  )}
                  <p className="text-xs text-[#5A5D66] mt-1.5">
                    Chek rasmini faqat do'kon boshqaruvchisi ko'ra oladi.
                  </p>
                </div>
              </div>

              {error && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-red-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}
            </form>
          )}

          {step === 'success' && orderResult && (
            <div className="py-10 text-center space-y-5">
              <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h3 className="font-display text-3xl font-semibold text-[#141416] mb-2">
                  Rahmat!
                </h3>
                <p className="text-sm text-[#5A5D66] leading-relaxed max-w-sm mx-auto">
                  Buyurtmangiz <strong className="text-[#141416]">Sanetti</strong> do'koniga yuborildi. Admin to'lov chekini tekshirib, siz bilan bog'lanadi.
                </p>
              </div>
              <div className="bg-[#F7F7F8] border border-[#E2E3E7] rounded-2xl p-4 text-left space-y-2 max-w-sm mx-auto">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#5A5D66]">Buyurtma raqami</span>
                  <span className="font-semibold text-[#141416] tabular-nums">
                    #{orderResult.orderCode}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#5A5D66]">Jami summa</span>
                  <span className="font-semibold text-[#141416] tabular-nums">
                    {formatSom(orderResult.total)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#5A5D66]">To'lov holati</span>
                  <span className="font-medium text-[#141416]">Tekshirilmoqda</span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[46px] px-8 py-3 rounded-xl bg-[#141416] text-white text-sm font-medium hover:bg-[#2A2C32] cursor-pointer"
              >
                Bosh sahifaga qaytish
              </button>
            </div>
          )}
        </div>

        {/* Sticky footer */}
        {step === 'cart' && items.length > 0 && (
          <div className="px-5 py-4 border-t border-[#E2E3E7] bg-white shrink-0 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-[#5A5D66]">Jami</span>
              <span className="text-lg font-semibold text-[#141416] tabular-nums">
                {formatSom(totalAmount)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setError('');
                setStep('checkout');
              }}
              className="w-full min-h-[50px] px-6 py-3 rounded-xl bg-[#141416] text-white text-sm font-medium hover:bg-[#2A2C32] active:scale-[0.99] transition-all cursor-pointer"
            >
              Buyurtma berish
            </button>
          </div>
        )}

        {step === 'checkout' && (
          <div className="px-5 py-4 border-t border-[#E2E3E7] bg-white shrink-0">
            <button
              type="submit"
              form="sanetti-checkout-form"
              disabled={submitting || compressing || !cardConfigured}
              className="w-full min-h-[50px] px-6 py-3 rounded-xl bg-[#141416] text-white text-sm font-medium hover:bg-[#2A2C32] disabled:bg-[#C9CBD3] disabled:text-[#5A5D66] disabled:cursor-not-allowed active:scale-[0.99] transition-all cursor-pointer"
            >
              {submitting ? 'Yuborilmoqda...' : 'Buyurtmani yuborish'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
