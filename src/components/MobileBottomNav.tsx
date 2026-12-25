import { Home, Layers, Shield, Shirt } from 'lucide-react';
import type { ActiveRoute } from './Header';

interface MobileBottomNavProps {
  activeRoute: ActiveRoute;
  onNavigate: (route: ActiveRoute) => void;
}

export function MobileBottomNav({ activeRoute, onNavigate }: MobileBottomNavProps) {
  const tabs: { id: ActiveRoute; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Bosh', icon: Home },
    { id: 'koylak', label: "Ko'ylak", icon: Shirt },
    { id: 'kurtka', label: 'Kurtka', icon: Layers },
    { id: 'admin', label: 'Admin', icon: Shield },
  ];

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E2E3E7]"
      aria-label="Mobil menyu"
    >
      <div className="grid grid-cols-4 h-14">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeRoute === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                isActive ? 'text-[#141416]' : 'text-[#787B85]'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.75} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
