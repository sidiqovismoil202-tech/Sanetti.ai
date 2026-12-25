import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ShieldCheck } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, type ActiveRoute } from './components/Header';
import { Hero } from './components/Hero';
import { MobileBottomNav } from './components/MobileBottomNav';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { auth } from './lib/firebase';
import { getPaymentSettings, listPublicProducts } from './lib/storeService';
import type { CartItem, Product, SizeKey, StorePaymentSettings } from './types';

const CART_STORAGE_KEY = 'sanetti_cart_v1';

function loadInitialCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function SanettiApp() {
  const [activeRoute, setActiveRoute] = useState<ActiveRoute>('home');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [paymentSettings, setPaymentSettings] = useState<StorePaymentSettings | null>(null);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>(loadInitialCart);
  const [cartOpen, setCartOpen] = useState(false);

  const catalogRef = useRef<HTMLElement | null>(null);

  // Persist cart locally for shopper convenience
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota issues
    }
  }, [cart]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshStorefront = useCallback(async () => {
    setLoadingProducts(true);
    setProductsError('');
    try {
      const [prods, paySettings] = await Promise.all([
        listPublicProducts(),
        getPaymentSettings().catch(() => null),
      ]);
      setProducts(prods);
      setPaymentSettings(paySettings);
    } catch {
      setProductsError("Mahsulotlarni yuklashda xatolik yuz berdi. Qayta urinib ko'ring.");
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  useEffect(() => {
    void refreshStorefront();
  }, [refreshStorefront]);

  const handleNavigate = (route: ActiveRoute) => {
    setActiveRoute(route);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleScrollToCatalog = () => {
    catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleAddToCart = (product: Product, size: SizeKey) => {
    const maxStock = product.sizes?.[size] ?? 0;
    if (maxStock <= 0) return;

    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id && i.size === size);
      if (idx >= 0) {
        const updated = [...prev];
        const nextQty = Math.min(maxStock, updated[idx].quantity + 1);
        updated[idx] = {
          ...updated[idx],
          quantity: nextQty,
          unitPrice: product.price,
          maxStock,
        };
        return updated;
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          category: product.category,
          size,
          quantity: 1,
          unitPrice: product.price,
          maxStock,
          imageUrl: product.imageUrl,
          hasCustomImage: product.hasCustomImage,
        },
      ];
    });
  };

  const handleUpdateQty = (productId: string, size: SizeKey, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId || item.size !== size) return item;
          const nextQty = Math.min(item.maxStock, item.quantity + delta);
          return nextQty <= 0 ? null : { ...item, quantity: nextQty };
        })
        .filter((x): x is CartItem => x !== null),
    );
  };

  const handleRemoveItem = (productId: string, size: SizeKey) => {
    setCart((prev) =>
      prev.filter((item) => !(item.productId === productId && item.size === size)),
    );
  };

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const visibleProducts = useMemo(() => {
    if (activeRoute === 'koylak') return products.filter((p) => p.category === 'koylak');
    if (activeRoute === 'kurtka') return products.filter((p) => p.category === 'kurtka');
    return products;
  }, [activeRoute, products]);

  const shirtsCount = useMemo(
    () => products.filter((p) => p.category === 'koylak').length,
    [products],
  );
  const jacketsCount = useMemo(
    () => products.filter((p) => p.category === 'kurtka').length,
    [products],
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F8] text-[#141416]">
      <Header
        activeRoute={activeRoute}
        onNavigate={handleNavigate}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
      />

      <main className="flex-1 pb-20 md:pb-10">
        {activeRoute === 'admin' ? (
          <AdminPanel
            user={user}
            authReady={authReady}
            onCatalogChanged={() => void refreshStorefront()}
            onPaymentSettingsChanged={(next) => setPaymentSettings(next)}
          />
        ) : (
          <>
            {activeRoute === 'home' && (
              <Hero
                onSelectCategory={handleNavigate}
                onScrollToCatalog={handleScrollToCatalog}
              />
            )}

            {/* Catalog Section */}
            <section
              ref={catalogRef}
              className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-12"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7 pb-4 border-b border-[#E2E3E7]">
                <div>
                  <p className="text-xs text-[#5A5D66] mb-1">Sanetti katalog</p>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141416] leading-tight">
                    {activeRoute === 'koylak'
                      ? "Ko'ylaklar"
                      : activeRoute === 'kurtka'
                        ? 'Kurtkalar'
                        : "Ko'ylaklar va kurtkalar"}
                  </h2>
                </div>

                {/* Interactive category filter controls */}
                <div className="inline-flex items-center gap-1 p-1 bg-[#EEEEF0] rounded-xl self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setActiveRoute('home')}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      activeRoute === 'home'
                        ? 'bg-white text-[#141416] shadow-xs'
                        : 'text-[#5A5D66] hover:text-[#141416]'
                    }`}
                  >
                    Barchasi ({products.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveRoute('koylak')}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      activeRoute === 'koylak'
                        ? 'bg-white text-[#141416] shadow-xs'
                        : 'text-[#5A5D66] hover:text-[#141416]'
                    }`}
                  >
                    Ko'ylaklar ({shirtsCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveRoute('kurtka')}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      activeRoute === 'kurtka'
                        ? 'bg-white text-[#141416] shadow-xs'
                        : 'text-[#5A5D66] hover:text-[#141416]'
                    }`}
                  >
                    Kurtkalar ({jacketsCount})
                  </button>
                </div>
              </div>

              {loadingProducts ? (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 sm:gap-x-7 gap-y-8 sm:gap-y-10">
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="animate-pulse">
                      <div className="w-full aspect-[3/4] rounded-xl bg-[#E6E7EB] mb-3" />
                      <div className="h-3 w-20 bg-[#E6E7EB] rounded mb-2" />
                      <div className="h-4 w-3/4 bg-[#E6E7EB] rounded mb-1.5" />
                      <div className="h-4 w-28 bg-[#E6E7EB] rounded" />
                    </div>
                  ))}
                </div>
              ) : productsError ? (
                <div className="bg-white border border-[#E2E3E7] rounded-2xl p-8 text-center">
                  <p className="text-sm text-[#141416] mb-4">{productsError}</p>
                  <button
                    type="button"
                    onClick={() => void refreshStorefront()}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#141416] text-white text-sm font-medium cursor-pointer"
                  >
                    Qayta urinish
                  </button>
                </div>
              ) : visibleProducts.length === 0 ? (
                <div className="bg-white border border-[#E2E3E7] rounded-2xl p-10 text-center max-w-xl mx-auto">
                  <h3 className="text-base font-semibold text-[#141416] mb-2">
                    Hozircha bu bo'limda mahsulot yo'q
                  </h3>
                  <p className="text-sm text-[#5A5D66] leading-relaxed mb-5">
                    Do'kon boshqaruvchisi admin panelidan mahsulotlarni qo'shishi mumkin.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleNavigate('admin')}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#141416] text-white text-sm font-medium hover:bg-[#2A2C32] cursor-pointer"
                  >
                    Admin paneliga o'tish
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 sm:gap-x-7 gap-y-8 sm:gap-y-10">
                  {visibleProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onSelect={setSelectedProduct}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Simple trust & payment clarity section */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12">
              <div className="border-t border-[#E2E3E7] pt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <h3 className="text-sm font-semibold text-[#141416] mb-1.5">
                    01. Faqat erkaklar ko'ylagi va kurtkasi
                  </h3>
                  <p className="text-sm text-[#5A5D66] leading-relaxed">
                    Har bir model sifati va bichimi bo'yicha saralangan. S, M, L, XL va XXL razmerlar mavjud.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#141416] mb-1.5">
                    02. Karta orqali xavfsiz to'lov
                  </h3>
                  <p className="text-sm text-[#5A5D66] leading-relaxed">
                    O'z bank ilovangiz (Click, Payme va h.k.) orqali o'tkazing va chek rasmini yuklang.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-[#141416] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#141416] mb-1.5">
                      03. Maxfiylik kafolati
                    </h3>
                    <p className="text-sm text-[#5A5D66] leading-relaxed">
                      Biz hech qachon karta raqamingiz, amal muddati yoki SMS kodingizni so'ramaymiz.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Quiet minimal footer */}
      <footer className="hidden md:block border-t border-[#E2E3E7] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex items-center justify-between text-xs text-[#5A5D66]">
          <span className="font-display text-lg font-semibold text-[#141416]">Sanetti</span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => handleNavigate('koylak')}
              className="hover:text-[#141416] cursor-pointer"
            >
              Ko'ylaklar
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('kurtka')}
              className="hover:text-[#141416] cursor-pointer"
            >
              Kurtkalar
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('admin')}
              className="hover:text-[#141416] cursor-pointer"
            >
              Admin
            </button>
            <span>© {new Date().getFullYear()} Sanetti</span>
          </div>
        </div>
      </footer>

      <MobileBottomNav activeRoute={activeRoute} onNavigate={handleNavigate} />

      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
      />

      <CartCheckoutDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        paymentSettings={paymentSettings}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SanettiApp />
    </ErrorBoundary>
  );
}
