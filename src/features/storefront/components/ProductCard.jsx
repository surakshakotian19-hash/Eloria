import { Link } from 'react-router-dom';
import { useStorefront } from '../../../context/StorefrontContext';
import { calculateDiscountPercent, formatINR } from '../../../lib/money';
import {
  computeReviewSummary,
  getLowestActiveVariant,
  getPrimaryProductImage,
  getVariantAvailableStock,
} from '../../../services/storefrontService';
import { JewelleryPreview } from './JewelleryPreview';

export function ProductCard({ product }) {
  const { wishlistIds, toggleWishlist } = useStorefront();
  const isWishlisted = wishlistIds.includes(product.id);
  const primaryVariant = getLowestActiveVariant(product);
  const primaryImage = getPrimaryProductImage(product, primaryVariant?.id);
  const diamond = Array.isArray(product.diamond_attributes)
    ? product.diamond_attributes[0]
    : product.diamond_attributes;
  const reviewSummary = computeReviewSummary(product.reviews);

  const activeVariants = (product.product_variants ?? []).filter((v) => v.is_active);
  const hasStock = activeVariants.some(
    (v) => getVariantAvailableStock(v, product.fulfilment_type) > 0,
  );
  const discountPct = primaryVariant
    ? calculateDiscountPercent(primaryVariant.mrp_minor, primaryVariant.selling_price_minor)
    : 0;
  const uniqueColors = Array.from(
    new Set(activeVariants.map((v) => v.metal_color).filter(Boolean)),
  );

  return (
    <article className="group flex flex-col gap-3">
      <div className="relative aspect-square overflow-hidden rounded-lg border border-border-subtle bg-surface-card">
        <Link
          to={`/product/${product.slug}`}
          className="block h-full w-full no-underline"
          aria-label={`View ${product.title}`}
        >
          {primaryImage?.public_url ? (
            <img
              src={primaryImage.public_url}
              alt={primaryImage.alt_text || product.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <JewelleryPreview
              categorySlug={product.category?.slug || 'rings'}
              label={product.title}
            />
          )}
        </Link>

        {product.is_demo_seed && (
          <span className="pointer-events-none absolute left-2.5 top-2.5 rounded bg-ivory-50/95 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brown-800">
            Demo Seed
          </span>
        )}

        <button
          type="button"
          onClick={() => void toggleWishlist(product.id)}
          aria-label={
            isWishlisted
              ? `Remove ${product.title} from wishlist`
              : `Add ${product.title} to wishlist`
          }
          aria-pressed={isWishlisted}
          className={`absolute right-2.5 top-2.5 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-border-subtle bg-ivory-50/95 text-base transition-colors ${
            isWishlisted ? 'text-error' : 'text-brown-800 hover:text-olive-700'
          }`}
        >
          {isWishlisted ? '♥' : '♡'}
        </button>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-1.5">
        <div>
          <Link
            to={`/product/${product.slug}`}
            className="text-sm font-medium text-text-primary no-underline hover:text-olive-700"
          >
            {product.title}
          </Link>
          <p className="mt-0.5 text-xs text-text-secondary">
            {diamond
              ? `${diamond.diamond_type.replace('_', '-')} · ${diamond.carat_weight} ct · ${diamond.shape}`
              : product.category?.name || 'Fine Jewellery'}
          </p>

          {primaryVariant && (
            <div className="mt-1 flex flex-wrap items-baseline gap-2">
              <span className="text-sm font-semibold text-text-primary">
                {formatINR(primaryVariant.selling_price_minor)}
              </span>
              {discountPct > 0 && (
                <>
                  <span className="text-xs text-text-muted line-through">
                    {formatINR(primaryVariant.mrp_minor)}
                  </span>
                  <span className="text-[11px] font-semibold text-success">{discountPct}% off</span>
                </>
              )}
            </div>
          )}

          {reviewSummary.count > 0 && reviewSummary.average !== null && (
            <p className="mt-0.5 text-[11px] text-text-secondary">
              ★ {reviewSummary.average} ({reviewSummary.count})
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1">
            {uniqueColors.slice(0, 3).map((color) => (
              <span
                key={color}
                className="rounded border border-border-subtle bg-surface-soft px-1.5 py-0.5 text-[10px] text-text-secondary"
              >
                {color}
              </span>
            ))}
          </div>
          <span
            className={`text-[10px] font-semibold uppercase tracking-wider ${
              hasStock ? 'text-success' : 'text-error'
            }`}
          >
            {product.fulfilment_type === 'made_to_order'
              ? 'Made to Order'
              : hasStock
                ? 'In Stock'
                : 'Out of Stock'}
          </span>
        </div>
      </div>
    </article>
  );
}
