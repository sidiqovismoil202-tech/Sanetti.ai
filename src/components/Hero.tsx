import { ArrowDownRight } from 'lucide-react';
import { INITIAL_HERO_IMAGE } from '../lib/seedProducts';
import type { ActiveRoute } from './Header';

interface HeroProps {
  onSelectCategory: (route: ActiveRoute) => void;
  onScrollToCatalog: () => void;
}

export function Hero({ onSelectCategory, onScrollToCatalog }: HeroProps) {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-8 sm:pb-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Left editorial typography panel */}
        <div className="lg:col-span-5 bg-white border border-[#E2E3E7] rounded-2xl p-6 sm:p-10 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-[#5A5D66] tracking-wide mb-4 sm:mb-6">
              Erkaklar kiyimi kolleksiyasi
            </p>
            <h1
              className="font-display font-semibold text-[#141416] leading-[1.03] tracking-tight mb-5"
              style={{ fontSize: 'clamp(2.5rem, 4.4vw, 4rem)', textWrap: 'balance' }}
            >
              Sanetti — zamonaviy ko'ylak va kurtkalar
            </h1>
            <p className="text-sm sm:text-[15px] text-[#5A5D66] leading-relaxed max-w-[42ch] mb-8">
              Toza bichim, sifatli mato va kundalik qulaylik. Faqat erkaklar ko'ylagi va kurtkasi — keraksiz bezaklarsiz.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={onScrollToCatalog}
              className="min-h-[46px] px-6 py-3 rounded-xl bg-[#141416] text-white text-sm font-medium hover:bg-[#2A2C32] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <span>Katalogni ko'rish</span>
              <ArrowDownRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onSelectCategory('kurtka')}
              className="min-h-[46px] px-6 py-3 rounded-xl bg-[#F7F7F8] border border-[#E2E3E7] text-[#141416] text-sm font-medium hover:bg-[#EEEEF0] transition-colors inline-flex items-center justify-center whitespace-nowrap cursor-pointer"
            >
              Kurtkalar
            </button>
          </div>
        </div>

        {/* Right full-bleed campaign visual */}
        <div className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-[#E3E5E9] min-h-[260px] sm:min-h-[380px] lg:min-h-[460px]">
          <img
            src={INITIAL_HERO_IMAGE}
            alt="Sanetti erkaklar ko'ylagi va kurtkasi kolleksiyasi"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent pointer-events-none" />
          <div className="absolute bottom-5 left-5 right-5 sm:bottom-7 sm:left-7 flex items-end justify-between gap-4 text-white">
            <div>
              <p className="text-xs text-white/85 mb-1">Karta orqali to'lov</p>
              <p className="text-sm sm:text-base font-medium">
                Click, Payme yoki bank ilovasi orqali chek bilan
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
