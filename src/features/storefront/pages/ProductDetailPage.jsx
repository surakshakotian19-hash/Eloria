import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStorefront } from '../../../context/StorefrontContext';
import { calculateDiscountPercent, formatINR } from '../../../lib/money';
import { validateReviewInput } from '../../../lib/validators';
import {
  computeReviewSummary,
  customerAccountService,
  getLowestActiveVariant,
  getVariantAvailableStock,
  storefrontService,
} from '../../../services/storefrontService';
import { JewelleryPreview } from '../components/JewelleryPreview';
import { ProductCard } from '../components/ProductCard';

export function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user, wishlistIds, toggleWishlist, addToCart, notify } = useStorefront();

  const [detail, setDetail] = useState(null);
  const [taxInfo, setTaxInfo] = useState({ taxConfig: null, shippingMethod: null });
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Review state
  const [rating, setRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revBody, setRevBody] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadDetail = async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, taxShip] = await Promise.all([
        storefrontService.getProductBySlug(slug),
        storefrontService.getActiveTaxAndShipping(),
      ]);
      if (!res) {
        setDetail(null);
        return;
      }
      setDetail(res);
      setTaxInfo(taxShip);
      const lowest = getLowestActiveVariant(res.product);
      setSelectedVariantId(lowest?.id ?? '');
      setActiveImageIndex(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load product details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    if (!zoomOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setZoomOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomOpen]);

  if (loading) {
    return (
      <p
        role="status"
        className="mx-auto max-w-[1320px] px-4 py-16 text-sm text-text-secondary sm:px-8"
      >
        Loading piece details...
      </p>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-[1320px] px-4 py-16 sm:px-8">
        <div className="rounded-lg border border-border-subtle bg-surface-card p-8 text-center">
          <h1 className="text-3xl">{error ? 'Error loading product' : 'Product not found'}</h1>
          <p className="mt-2 text-xs text-text-secondary">
            {error || 'This piece is unavailable or may have been archived.'}
          </p>
          <Link
            to="/shop"
            className="mt-4 inline-block rounded-full bg-olive-700 px-5 py-2 text-xs font-semibold text-ivory-50 no-underline"
          >
            Back to Shop
          </Link>
        </div>
      </div>
    );
  }

  const { product, reviews, relatedProducts } = detail;
  const activeVariants = (product.product_variants ?? []).filter((v) => v.is_active);
  const selectedVariant =
    activeVariants.find((v) => v.id === selectedVariantId) ?? activeVariants[0] ?? null;

  const images = [...(product.product_images ?? [])].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
  );
  const activeImage = images[activeImageIndex] ?? images[0] ?? null;
  const availableStock = selectedVariant
    ? getVariantAvailableStock(selectedVariant, product.fulfilment_type)
    : 0;
  const diamond = Array.isArray(product.diamond_attributes)
    ? product.diamond_attributes[0]
    : product.diamond_attributes;
  const certificates = product.certificates ?? [];
  const isWishlisted = wishlistIds.includes(product.id);
  const discountPct = selectedVariant
    ? calculateDiscountPercent(selectedVariant.mrp_minor, selectedVariant.selling_price_minor)
    : 0;
  const approvedReviews = reviews.filter((r) => r.moderation_status === 'approved');
  const reviewSummary = computeReviewSummary(reviews);

  const handleSelectVariant = (variant) => {
    setSelectedVariantId(variant.id);
    setQuantity(1);
    const varImgIndex = images.findIndex((img) => img.variant_id === variant.id);
    if (varImgIndex >= 0) {
      setActiveImageIndex(varImgIndex);
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    const err = validateReviewInput({ rating, title: revTitle, body: revBody });
    if (err) {
      notify('error', err);
      return;
    }
    setSubmittingReview(true);
    try {
      await customerAccountService.submitReview({
        productId: product.id,
        rating,
        title: revTitle,
        body: revBody,
      });
      setRevTitle('');
      setRevBody('');
      notify('success', 'Thank you! Your review has been submitted for moderation.');
      await loadDetail();
    } catch (submitErr) {
      notify('error', submitErr instanceof Error ? submitErr.message : 'Unable to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-10 sm:px-8">
      <nav
        aria-label="Breadcrumb"
        className="mb-6 flex flex-wrap gap-2 text-xs text-text-secondary"
      >
        <Link to="/" className="no-underline hover:text-text-primary">
          Home
        </Link>
        <span>/</span>
        <Link to="/shop" className="no-underline hover:text-text-primary">
          Shop
        </Link>
        {product.category && (
          <>
            <span>/</span>
            <Link
              to={`/category/${product.category.slug}`}
              className="no-underline hover:text-text-primary"
            >
              {product.category.name}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="text-text-primary">{product.title}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-2">
        {/* Gallery */}
        <div className="grid gap-3">
          <div className="relative aspect-square overflow-hidden rounded-xl border border-border-subtle bg-surface-card">
            {activeImage?.public_url ? (
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                aria-label="Zoom product image"
                className="block h-full w-full cursor-zoom-in border-0 bg-transparent p-0"
              >
                <img
                  src={activeImage.public_url}
                  alt={activeImage.alt_text || product.title}
                  className="h-full w-full object-cover"
                />
              </button>
            ) : (
              <JewelleryPreview
                categorySlug={product.category?.slug || 'rings'}
                label={product.title}
              />
            )}

            {images.length > 1 && (
              <div className="absolute inset-x-3 bottom-3 flex justify-between">
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={() =>
                    setActiveImageIndex((i) => (i - 1 + images.length) % images.length)
                  }
                  className="cursor-pointer rounded-full border border-border-subtle bg-ivory-50/90 px-3 py-1 text-xs font-semibold"
                >
                  ←
                </button>
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={() => setActiveImageIndex((i) => (i + 1) % images.length)}
                  className="cursor-pointer rounded-full border border-border-subtle bg-ivory-50/90 px-3 py-1 text-xs font-semibold"
                >
                  →
                </button>
              </div>
            )}
          </div>

          {images.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  aria-label={`View thumbnail ${idx + 1}`}
                  onClick={() => setActiveImageIndex(idx)}
                  className={`h-16 w-16 cursor-pointer overflow-hidden rounded border ${
                    idx === activeImageIndex
                      ? 'border-olive-700 ring-2 ring-olive-700/30'
                      : 'border-border-subtle'
                  }`}
                >
                  <img
                    src={img.public_url}
                    alt={img.alt_text}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info & Variants */}
        <div className="grid content-start gap-5">
          <div>
            <p className="eyebrow">
              {product.category?.name}
              {product.collection ? ` · ${product.collection.name}` : ''}
            </p>
            <h1 className="mt-1 text-4xl">{product.title}</h1>
            {product.subtitle && (
              <p className="mt-1 text-sm text-text-secondary">{product.subtitle}</p>
            )}
            {reviewSummary.count > 0 && (
              <p className="mt-2 text-xs text-text-secondary">
                ★ {reviewSummary.average} ({reviewSummary.count} verified reviews)
              </p>
            )}
          </div>

          {selectedVariant && (
            <div className="border-y border-border-subtle py-4">
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="text-2xl font-semibold text-text-primary">
                  {formatINR(selectedVariant.selling_price_minor)}
                </span>
                {discountPct > 0 && (
                  <>
                    <span className="text-sm text-text-muted line-through">
                      {formatINR(selectedVariant.mrp_minor)}
                    </span>
                    <span className="text-xs font-semibold text-success">Save {discountPct}%</span>
                  </>
                )}
              </div>
              <p className="mt-1 text-xs text-text-secondary">
                SKU: {selectedVariant.sku} ·{' '}
                {taxInfo.taxConfig
                  ? `Tax rule: ${taxInfo.taxConfig.name} (${(taxInfo.taxConfig.gst_rate_bps / 100).toFixed(2)}% GST applied at checkout)`
                  : 'Tax breakdown: Pending statutory tax configuration'}
              </p>
            </div>
          )}

          {activeVariants.length > 0 && (
            <div className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Select Variant</span>
              <div className="flex flex-wrap gap-2">
                {activeVariants.map((v) => {
                  const vStock = getVariantAvailableStock(v, product.fulfilment_type);
                  const disabled = vStock <= 0;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleSelectVariant(v)}
                      className={`cursor-pointer rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                        v.id === selectedVariant?.id
                          ? 'border-olive-700 bg-olive-700 text-ivory-50'
                          : 'border-taupe-400 bg-surface-card text-text-primary'
                      } disabled:cursor-not-allowed disabled:opacity-45`}
                    >
                      {v.metal_color} {v.metal_type} ({v.metal_purity})
                      {v.ring_size ? ` · Size ${v.ring_size}` : ''}
                      {disabled ? ' (Unavailable)' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <p className="text-xs text-text-secondary">
            {product.fulfilment_type === 'made_to_order'
              ? `Made to Order${
                  selectedVariant?.made_to_order_lead_days
                    ? ` · Estimated crafting lead time: ${selectedVariant.made_to_order_lead_days} days`
                    : ''
                }`
              : availableStock > 0
                ? `In Stock · ${availableStock} unit(s) available`
                : 'Currently out of stock'}
          </p>

          {taxInfo.shippingMethod && (
            <p className="text-xs text-text-secondary">
              Shipping: {taxInfo.shippingMethod.method_name}
              {taxInfo.shippingMethod.estimated_dispatch_days
                ? ` · Dispatch within ${taxInfo.shippingMethod.estimated_dispatch_days} days`
                : ''}
            </p>
          )}

          {taxInfo.storeConfig?.cod_enabled &&
            (taxInfo.storeConfig.cod_max_order_minor === null ||
              taxInfo.storeConfig.cod_max_order_minor === undefined ||
              (selectedVariant?.selling_price_minor ?? 0) <=
                Number(taxInfo.storeConfig.cod_max_order_minor)) && (
              <p className="text-xs font-medium text-olive-700">
                ✓ Cash on Delivery (COD) available at checkout
                {taxInfo.shippingMethod?.cod_fee_minor > 0
                  ? ` (+${formatINR(taxInfo.shippingMethod.cod_fee_minor)} COD handling fee)`
                  : ''}
              </p>
            )}

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-medium">
              Qty
              <input
                type="number"
                min={1}
                max={Math.max(1, availableStock)}
                value={quantity}
                onChange={(e) =>
                  setQuantity(
                    Math.max(1, Math.min(availableStock || 1, Number(e.target.value) || 1)),
                  )
                }
                className="w-16 rounded border border-sand-300 bg-surface-card px-2 py-2 text-center text-sm"
              />
            </label>

            <button
              type="button"
              disabled={!selectedVariant || availableStock < quantity}
              onClick={() => void addToCart(product, selectedVariant, quantity)}
              className="min-h-[44px] flex-1 cursor-pointer rounded-full bg-olive-700 px-6 text-xs font-semibold tracking-wider text-ivory-50 hover:bg-olive-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Add to Bag
            </button>

            <button
              type="button"
              disabled={!selectedVariant || availableStock < quantity}
              onClick={async () => {
                const ok = await addToCart(product, selectedVariant, quantity);
                if (ok) navigate('/checkout');
              }}
              className="min-h-[44px] cursor-pointer rounded-full border border-olive-700 px-5 text-xs font-semibold text-olive-700 hover:bg-surface-soft disabled:cursor-not-allowed disabled:opacity-50"
            >
              Buy Now
            </button>

            <button
              type="button"
              onClick={() => void toggleWishlist(product.id)}
              className="min-h-[44px] cursor-pointer rounded-full border border-taupe-400 px-4 text-xs font-semibold hover:bg-surface-soft"
            >
              {isWishlisted ? '♥ Saved' : '♡ Wishlist'}
            </button>
          </div>

          {product.description && (
            <p className="text-sm leading-relaxed text-text-secondary">{product.description}</p>
          )}

          {diamond && (
            <div className="rounded-lg border border-border-subtle bg-surface-card p-5 text-xs">
              <h2 className="text-xl">Verified Diamond & Metal Specifications</h2>
              <dl className="mt-3 grid grid-cols-2 gap-y-2">
                <dt className="text-text-secondary">Diamond Origin</dt>
                <dd className="m-0 font-medium capitalize">
                  {diamond.diamond_type.replace('_', '-')}
                </dd>
                <dt className="text-text-secondary">Carat Weight</dt>
                <dd className="m-0 font-medium">{diamond.carat_weight} ct</dd>
                <dt className="text-text-secondary">Shape</dt>
                <dd className="m-0 font-medium">{diamond.shape}</dd>
                {diamond.cut_grade && (
                  <>
                    <dt className="text-text-secondary">Cut</dt>
                    <dd className="m-0 font-medium">{diamond.cut_grade}</dd>
                  </>
                )}
                {diamond.color_grade && (
                  <>
                    <dt className="text-text-secondary">Colour</dt>
                    <dd className="m-0 font-medium">{diamond.color_grade}</dd>
                  </>
                )}
                {diamond.clarity_grade && (
                  <>
                    <dt className="text-text-secondary">Clarity</dt>
                    <dd className="m-0 font-medium">{diamond.clarity_grade}</dd>
                  </>
                )}
                {diamond.setting_type && (
                  <>
                    <dt className="text-text-secondary">Setting</dt>
                    <dd className="m-0 font-medium">{diamond.setting_type}</dd>
                  </>
                )}
                {selectedVariant && (
                  <>
                    <dt className="text-text-secondary">Metal</dt>
                    <dd className="m-0 font-medium">
                      {selectedVariant.metal_color} {selectedVariant.metal_type} (
                      {selectedVariant.metal_purity})
                    </dd>
                  </>
                )}
              </dl>

              {certificates.length > 0 && (
                <div className="mt-3 border-t border-border-subtle pt-3">
                  <p className="font-semibold">Certificates</p>
                  {certificates.map((cert) => (
                    <p key={cert.id} className="mt-1 text-text-secondary">
                      {cert.issuing_authority} — {cert.certificate_number}
                    </p>
                  ))}
                </div>
              )}

              {product.care_instructions && (
                <p className="mt-3 border-t border-border-subtle pt-3 text-text-secondary">
                  <strong>Care:</strong> {product.care_instructions}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Reviews */}
      <section className="mt-14 border-t border-border-subtle pt-10">
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl">Customer Reviews ({approvedReviews.length})</h2>
            {approvedReviews.length === 0 ? (
              <p className="mt-3 text-xs text-text-secondary">
                No approved reviews yet for this piece.
              </p>
            ) : (
              <div className="mt-4 grid gap-3">
                {approvedReviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="rounded-lg border border-border-subtle bg-surface-card p-4 text-xs"
                  >
                    <div className="flex justify-between gap-2">
                      <strong>
                        {rev.title} · ★ {rev.rating}/5
                      </strong>
                      {rev.is_verified_purchase && (
                        <span className="text-[10px] font-semibold uppercase text-success">
                          Verified Purchase
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-text-secondary">
                      {rev.author_name} — {rev.body}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-border-subtle bg-surface-card p-6">
            <h3 className="text-2xl">Write a Review</h3>
            {!user ? (
              <p className="mt-2 text-xs text-text-secondary">
                Please{' '}
                <Link to="/login" className="font-semibold text-olive-700 underline">
                  sign in
                </Link>{' '}
                to submit a customer review.
              </p>
            ) : (
              <form onSubmit={handleReviewSubmit} className="mt-4 grid gap-3 text-xs">
                <label className="grid gap-1 font-medium">
                  Rating
                  <select
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} Star{n > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 font-medium">
                  Title
                  <input
                    value={revTitle}
                    onChange={(e) => setRevTitle(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  />
                </label>
                <label className="grid gap-1 font-medium">
                  Review
                  <textarea
                    rows={3}
                    value={revBody}
                    onChange={(e) => setRevBody(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  />
                </label>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="min-h-[42px] cursor-pointer rounded-full bg-olive-700 px-5 font-semibold text-ivory-50"
                >
                  {submittingReview ? 'Submitting...' : 'Submit Review'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-14 border-t border-border-subtle pt-10">
          <h2 className="text-3xl">Related Pieces</h2>
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {relatedProducts.map((rp) => (
              <ProductCard key={rp.id} product={rp} />
            ))}
          </div>
        </section>
      )}

      {zoomOpen && activeImage?.public_url && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed product image"
          onClick={() => setZoomOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-brown-800/80 p-6"
        >
          <img
            src={activeImage.public_url}
            alt={activeImage.alt_text || product.title}
            className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain"
          />
        </div>
      )}
    </div>
  );
}
