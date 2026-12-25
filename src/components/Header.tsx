import { ShoppingBag } from 'lucide-react';

export type ActiveRoute = 'home' | 'koylak' | 'kurtka' | 'admin';

interface HeaderProps {
  activeRoute: ActiveRoute;
  onNavigate: (route: ActiveRoute) => void;
  cartCount: number;
  onOpenCart: () => void;
}

export function Header({ activeRoute, onNavigate, cartCount, onOpenCart }: HeaderProps) {
  const navItems: { id: ActiveRoute; label: string }[] = [
    { id: 'home', label: 'Bosh sahifa' },
    { id: 'koylak', label: "Ko'ylaklar" },
    { id: 'kurtka', label: 'Kurtkalar' },
    { id: 'admin', label: 'Admin' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#F7F7F8]/92 backdrop-blur-md border-b border-[#E2E3E7]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-display text-2xl sm:text-[28px] font-semibold tracking-tight text-[#141416] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141416] rounded"
        >
          Sanetti
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5A5D66]"
          aria-label="Asosiy menyu"
        >
          {navItems.map((item) => {
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b ${
                  isActive
                    ? 'text-[#141416] border-[#141416]'
                    : 'border-transparent hover:text-[#141416]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action (Cart) */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="min-h-[40px] sm:min-h-[42px] px-4 py-2 rounded-lg bg-[#141416] text-white text-xs sm:text-sm font-medium hover:bg-[#2A2C32] active:scale-[0.98] transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#141416]"
            aria-label={`Savatcha, ${cartCount} ta mahsulot`}
          >
            <ShoppingBag className="w-4 h-4 stroke-[1.75]" aria-hidden="true" />
            <span>Savatcha</span>
            {cartCount > 0 && (
              <span className="tabular-nums font-semibold">({cartCount})</span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
