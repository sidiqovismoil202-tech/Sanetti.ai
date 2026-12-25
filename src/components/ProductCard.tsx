import { CATEGORY_LABELS, SIZES, type Product, formatSom } from '../types';
import { SafeImage } from './SafeImage';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
}

export function ProductCard({ product, onSelect }: ProductCardProps) {
  const availableSizes = SIZES.filter((size) => (product.sizes?.[size] ?? 0) > 0);
  const isSoldOut = availableSizes.length === 0;

  return (
    <button
      type="button"
      onClick={() => onSelect(product)}
      className="group text-left w-full flex flex-col bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141416] rounded-xl cursor-pointer transition-transform duration-200 hover:-translate-y-0.5"
    >
      <div className="relative w-full aspect-[3/4] rounded-xl overflow-hidden bg-[#EEEEF0] mb-3.5">
        <SafeImage
          productId={product.id}
          imageUrl={product.imageUrl}
          hasCustomImage={product.hasCustomImage}
          alt={product.name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {isSoldOut && (
          <div className="absolute inset-0 bg-white/65 flex items-center justify-center">
            <span className="text-xs font-semibold text-[#141416] bg-white px-3 py-1.5 rounded-lg border border-[#E2E3E7]">
              Tugagan
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1 px-0.5">
        <div className="flex items-center gap-2 text-xs text-[#5A5D66]">
          <span>{CATEGORY_LABELS[product.category]}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {isSoldOut ? 'Zaxira yo\'q' : `${availableSizes.join(', ')}`}
          </span>
        </div>
        <h3 className="text-[15px] sm:text-base font-semibold text-[#141416] leading-snug line-clamp-2">
          {product.name}
        </h3>
        <p className="text-[15px] font-medium text-[#141416] tabular-nums mt-0.5">
          {formatSom(product.price)}
        </p>
      </div>
    </button>
  );
}
