import { useEffect, useState } from 'react';
import { Check, ShoppingBag, X } from 'lucide-react';
import {
  CATEGORY_LABELS,
  SIZES,
  type Product,
  type SizeKey,
  formatSom,
} from '../types';
import { SafeImage } from './SafeImage';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product, size: SizeKey) => void;
}

export function ProductDetailModal({ product, onClose, onAddToCart }: ProductDetailModalProps) {
  const [selectedSize, setSelectedSize] = useState<SizeKey | null>(null);
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (!product) {
      setSelectedSize(null);
      setJustAdded(false);
      return;
    }
    const firstAvailable = SIZES.find((s) => (product.sizes?.[s] ?? 0) > 0) ?? null;
    setSelectedSize(firstAvailable);
    setJustAdded(false);
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;

  const selectedStock = selectedSize ? (product.sizes?.[selectedSize] ?? 0) : 0;
  const anyAvailable = SIZES.some((s) => (product.sizes?.[s] ?? 0) > 0);

  const handleAdd = () => {
    if (!selectedSize || selectedStock <= 0) return;
    onAddToCart(product, selectedSize);
    setJustAdded(true);
    setTimeout(() => {
      setJustAdded(false);
      onClose();
    }, 450);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full md:max-w-4xl max-h-[92vh] rounded-t-3xl md:rounded-2xl overflow-hidden flex flex-col md:flex-row border border-[#E2E3E7]">
        {/* Mobile drag handle */}
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-[#D7D9DF]" />
        </div>

        {/* Left image */}
        <div className="relative md:w-1/2 bg-[#EEEEF0] shrink-0 max-h-[340px] md:max-h-none md:aspect-[3/4] overflow-hidden">
          <SafeImage
            productId={product.id}
            imageUrl={product.imageUrl}
            hasCustomImage={product.hasCustomImage}
            alt={product.name}
            className="w-full h-full object-cover"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="absolute top-3 right-3 md:hidden w-10 h-10 rounded-full bg-white/95 border border-[#E2E3E7] flex items-center justify-center text-[#141416] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Right contiguous purchase module */}
        <div className="flex-1 flex flex-col justify-between overflow-y-auto p-5 sm:p-8">
          <div>
            <div className="flex items-start justify-between gap-4 mb-2">
              <p className="text-xs font-medium text-[#5A5D66]">
                Sanetti · {CATEGORY_LABELS[product.category]}
              </p>
              <button
                type="button"
                onClick={onClose}
                aria-label="Yopish"
                className="hidden md:flex w-10 h-10 -mr-2 -mt-2 rounded-lg hover:bg-[#F7F7F8] items-center justify-center text-[#5A5D66] hover:text-[#141416] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <h2
              id="pdp-title"
              className="font-display text-3xl sm:text-4xl font-semibold text-[#141416] leading-tight mb-2"
            >
              {product.name}
            </h2>
            <p className="text-xl font-semibold text-[#141416] tabular-nums mb-5">
              {formatSom(product.price)}
            </p>

            {product.description && (
              <p className="text-sm text-[#5A5D66] leading-relaxed mb-6">
                {product.description}
              </p>
            )}

            {/* Sizes selector */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium text-[#141416]">Razmerni tanlang</span>
                <span className="text-xs text-[#5A5D66] tabular-nums">
                  {selectedSize
                    ? selectedStock > 0
                      ? `Omborda: ${selectedStock} dona`
                      : 'Tugagan'
                    : "Razmer tugagan"}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {SIZES.map((size) => {
                  const qty = product.sizes?.[size] ?? 0;
                  const outOfStock = qty <= 0;
                  const isSelected = selectedSize === size && !outOfStock;

                  return (
                    <button
                      key={size}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => setSelectedSize(size)}
                      aria-label={`${size} razmer, ${outOfStock ? 'tugagan' : `${qty} dona bor`}`}
                      className={`min-h-[48px] rounded-xl border text-sm font-medium transition-all flex flex-col items-center justify-center ${
                        outOfStock
                          ? 'bg-[#F7F7F8] border-[#E2E3E7] text-[#A4A7B0] line-through cursor-not-allowed'
                          : isSelected
                            ? 'bg-[#141416] border-[#141416] text-white cursor-pointer'
                            : 'bg-white border-[#D6D8DE] text-[#141416] hover:border-[#141416] cursor-pointer'
                      }`}
                    >
                      <span>{size}</span>
                      {!outOfStock && (
                        <span
                          className={`text-[10px] tabular-nums leading-none mt-0.5 ${
                            isSelected ? 'text-white/75' : 'text-[#5A5D66]'
                          }`}
                        >
                          {qty} ta
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[#5A5D66] mt-2.5">
                Chizilgan razmerlar vaqtincha tugagan va tanlab bo'lmaydi.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E2E3E7]">
            <button
              type="button"
              disabled={!anyAvailable || !selectedSize || selectedStock <= 0}
              onClick={handleAdd}
              className="w-full min-h-[50px] px-6 py-3 rounded-xl bg-[#141416] text-white text-sm font-medium hover:bg-[#2A2C32] disabled:bg-[#D6D8DE] disabled:text-[#6B6E78] disabled:cursor-not-allowed active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {justAdded ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Savatchaga qo'shildi</span>
                </>
              ) : !anyAvailable ? (
                <span>Barcha razmerlar tugagan</span>
              ) : (
                <>
                  <ShoppingBag className="w-4 h-4" />
                  <span>Savatchaga qo'shish · {formatSom(product.price)}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
