import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStorefront } from '../../../context/StorefrontContext';
import { calculateOrderTotals } from '../../../lib/gst';
import { formatINR } from '../../../lib/money';
import {
  customerAccountService,
  getVariantAvailableStock,
  storefrontService,
} from '../../../services/storefrontService';
import { JewelleryPreview } from '../components/JewelleryPreview';

export function CartPage() {
  const { cartItems, chrome, updateCartQuantity, notify } = useStorefront();
  const [couponInput, setCouponInput] = useState('');
  const [couponResult, setCouponResult] = useState(null);
  const [taxShip, setTaxShip] = useState({ taxConfig: null, shippingMethod: null });
  const [validating, setValidating] = useState(false);

  useEffect(() => {
    storefrontService
      .getActiveTaxAndShipping()
      .then(setTaxShip)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const ids = cartItems.map((i) => i.variantId);
    if (ids.length === 0) return;
    storefrontService
      .revalidateVariants(ids)
      .then((fresh) => {
        for (const item of cartItems) {
          const match = fresh.find((f) => f.id === item.variantId);
          if (!match || !match.is_active || match.product?.status !== 'active') {
            notify('error', `"${item.title}" is no longer available and should be removed.`);
          } else {
            const avail = getVariantAvailableStock(match, match.product.fulfilment_type);
            if (item.quantity > avail) {
              notify('error', `Stock changed for "${item.title}" (${avail} available).`);
            }
          }
        }
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartItems.length]);

  const subtotalMinor = cartItems.reduce(
    (sum, item) => sum + item.unitPriceMinor * item.quantity,
    0,
  );
  const discountMinor = couponResult?.valid ? Number(couponResult.discount_minor || 0) : 0;

  const totals = calculateOrderTotals({
    items: cartItems,
    defaultTaxConfig: taxShip.taxConfig,
    shippingMethod: taxShip.shippingMethod,
    orderDiscountMinor: discountMinor,
    sellerState: chrome.settings?.registered_state || '',
  });

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setValidating(true);
    try {
      const res = await customerAccountService.validateCoupon(couponInput.trim(), subtotalMinor);
      setCouponResult(res);
      notify(
        res.valid ? 'success' : 'error',
        res.valid ? `Coupon ${res.code} applied.` : res.reason,
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to validate coupon.');
    } finally {
      setValidating(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-12 sm:px-8">
      <div className="border-b border-border-subtle pb-5">
        <p className="eyebrow">ELORIA Shopping Bag</p>
        <h1 className="mt-1 text-4xl">Your Bag</h1>
      </div>

      {cartItems.length === 0 ? (
        <div className="mt-8 rounded-lg border border-border-subtle bg-surface-card p-10 text-center">
          <h2 className="text-2xl">Your bag is empty</h2>
          <p className="mt-2 text-xs text-text-secondary">
            Explore our natural and lab-grown diamond collections.
          </p>
          <Link
            to="/shop"
            className="mt-4 inline-block rounded-full bg-olive-700 px-6 py-2.5 text-xs font-semibold text-ivory-50 no-underline"
          >
            Continue Shopping
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_0.8fr]">
          <div className="grid content-start gap-4">
            {cartItems.map((item) => (
              <article
                key={item.variantId}
                className="flex flex-wrap items-center gap-4 rounded-lg border border-border-subtle bg-surface-card p-4"
              >
                <Link
                  to={`/product/${item.slug}`}
                  className="h-24 w-24 shrink-0 overflow-hidden rounded border border-border-subtle"
                >
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.imageAlt}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <JewelleryPreview label={item.title} />
                  )}
                </Link>
                <div className="flex-1 text-xs">
                  <Link
                    to={`/product/${item.slug}`}
                    className="text-sm font-semibold text-text-primary no-underline"
                  >
                    {item.title}
                  </Link>
                  <p className="mt-0.5 text-text-secondary">
                    {item.variantLabel} · SKU {item.sku}
                  </p>
                  <p className="mt-1 font-semibold">{formatINR(item.unitPriceMinor)}</p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    aria-label={`Decrease quantity for ${item.title}`}
                    onClick={() => void updateCartQuantity(item.variantId, item.quantity - 1)}
                    className="h-8 w-8 cursor-pointer rounded border border-sand-300"
                  >
                    -
                  </button>
                  <span className="w-6 text-center">{item.quantity}</span>
                  <button
                    type="button"
                    aria-label={`Increase quantity for ${item.title}`}
                    onClick={() => void updateCartQuantity(item.variantId, item.quantity + 1)}
                    className="h-8 w-8 cursor-pointer rounded border border-sand-300"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateCartQuantity(item.variantId, 0)}
                    className="ml-2 cursor-pointer text-error underline"
                  >
                    Remove
                  </button>
                </div>
              </article>
            ))}
          </div>

          <aside className="grid h-fit gap-4 rounded-lg border border-border-subtle bg-surface-card p-6 text-xs shadow-soft">
            <h2 className="text-2xl">Order Summary</h2>

            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <input
                aria-label="Coupon code"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Coupon code"
                className="flex-1 rounded border border-sand-300 bg-surface-page px-3 py-2"
              />
              <button
                type="submit"
                disabled={validating}
                className="cursor-pointer rounded-full border border-taupe-400 px-4 font-semibold"
              >
                Apply
              </button>
            </form>

            <div className="grid gap-2 border-t border-border-subtle pt-4">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatINR(totals.subtotalMinor)}</span>
              </div>
              {totals.discountMinor > 0 && (
                <div className="flex justify-between text-success">
                  <span>Discount ({couponResult.code})</span>
                  <span>-{formatINR(totals.discountMinor)}</span>
                </div>
              )}
              <div className="flex justify-between text-text-secondary">
                <span>
                  Tax{' '}
                  {taxShip.taxConfig?.pricing_mode === 'inclusive' ? '(Included)' : '(Estimated)'}
                </span>
                <span>
                  {taxShip.taxConfig
                    ? `${formatINR(totals.taxTotalMinor)} (${taxShip.taxConfig.name})`
                    : 'Not configured'}
                </span>
              </div>
              <div className="flex justify-between text-text-secondary">
                <span>Shipping</span>
                <span>
                  {taxShip.shippingMethod
                    ? totals.shippingMinor === 0
                      ? 'Free'
                      : formatINR(totals.shippingMinor)
                    : 'Not configured'}
                </span>
              </div>
              <div className="flex justify-between border-t border-border-subtle pt-3 text-base font-semibold">
                <span>Estimated Total</span>
                <span>{formatINR(totals.totalMinor)}</span>
              </div>
            </div>

            <Link
              to="/checkout"
              state={{ couponCode: couponResult?.valid ? couponResult.code : '' }}
              className="mt-2 inline-flex min-h-[44px] items-center justify-center rounded-full bg-olive-700 px-6 font-semibold text-ivory-50 no-underline hover:bg-olive-800"
            >
              Proceed to Checkout
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
