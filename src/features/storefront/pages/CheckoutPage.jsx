import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useStorefront } from '../../../context/StorefrontContext';
import { formatINR } from '../../../lib/money';
import { validateAddressInput } from '../../../lib/validators';
import { customerAccountService, storefrontService } from '../../../services/storefrontService';

export function CheckoutPage() {
  const location = useLocation();
  const { user, cartItems, clearCartState, notify } = useStorefront();

  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [couponCode, setCouponCode] = useState(location.state?.couponCode || '');
  const [couponCheck, setCouponCheck] = useState(null);
  const [taxShip, setTaxShip] = useState({ taxConfig: null, shippingMethod: null });
  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `eloria-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  const [newAddr, setNewAddr] = useState({
    label: 'Home',
    recipient_name: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    postal_code: '',
    country_code: 'IN',
    is_default: true,
  });

  const [placingOrder, setPlacingOrder] = useState(false);
  const [placedOrder, setPlacedOrder] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    storefrontService
      .getActiveTaxAndShipping()
      .then(setTaxShip)
      .catch(() => undefined);
    if (user) {
      customerAccountService
        .listAddresses(user.id)
        .then((list) => {
          setAddresses(list);
          if (list[0]) setSelectedAddressId(list[0].id);
        })
        .catch(() => undefined);
    }
  }, [user]);

  const subtotalMinor = cartItems.reduce(
    (sum, item) => sum + item.unitPriceMinor * item.quantity,
    0,
  );

  useEffect(() => {
    if (couponCode && subtotalMinor > 0) {
      customerAccountService
        .validateCoupon(couponCode, subtotalMinor)
        .then(setCouponCheck)
        .catch(() => undefined);
    }
  }, [couponCode, subtotalMinor]);

  if (placedOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14">
        <div className="grid gap-4 rounded-xl border border-success bg-surface-card p-8 shadow-soft">
          <p className="eyebrow text-success">Order Placed (Payment Pending)</p>
          <h1 className="text-3xl">Order Reference: {placedOrder.order_number}</h1>
          <p className="text-xs text-text-secondary">
            Your order and immutable item snapshots have been recorded securely. Payment status is{' '}
            <strong>{placedOrder.payment_status}</strong> — online payment gateway integration is
            reserved for the next phase.
          </p>
          <p className="text-sm font-semibold">Total: {formatINR(placedOrder.total_minor)}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to={`/account/orders/${placedOrder.id}`}
              className="rounded-full bg-olive-700 px-6 py-2.5 text-xs font-semibold text-ivory-50 no-underline"
            >
              View Order Details
            </Link>
            <Link
              to="/shop"
              className="rounded-full border border-taupe-400 px-5 py-2.5 text-xs font-semibold text-text-primary no-underline"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 text-center">
        <h1 className="text-3xl">Sign in to complete checkout</h1>
        <p className="mt-2 text-xs text-text-secondary">
          Customer sign-in ensures your delivery address, price verification, and order history are
          protected by Supabase Row-Level Security.
        </p>
        <Link
          to="/login"
          state={{ from: '/checkout' }}
          className="mt-5 inline-block rounded-full bg-olive-700 px-6 py-2.5 text-xs font-semibold text-ivory-50 no-underline"
        >
          Sign In to Checkout
        </Link>
      </div>
    );
  }

  if (cartItems.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 text-center">
        <h1 className="text-3xl">Your bag is empty</h1>
        <Link
          to="/shop"
          className="mt-4 inline-block rounded-full bg-olive-700 px-6 py-2.5 text-xs font-semibold text-ivory-50 no-underline"
        >
          Browse Jewellery
        </Link>
      </div>
    );
  }

  const handleSaveNewAddress = async (e) => {
    e.preventDefault();
    const err = validateAddressInput(newAddr);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    const saved = await customerAccountService.saveAddress(user.id, newAddr);
    setAddresses((prev) => [saved, ...prev]);
    setSelectedAddressId(saved.id);
    notify('success', 'Delivery address added.');
  };

  const handlePlaceOrder = async () => {
    setError(null);
    if (!selectedAddressId) {
      setError('Please select or add a delivery address.');
      return;
    }
    setPlacingOrder(true);
    try {
      const order = await customerAccountService.placeOrder({
        addressId: selectedAddressId,
        items: cartItems,
        couponCode: couponCheck?.valid ? couponCheck.code : '',
        idempotencyKey,
      });
      clearCartState();
      setPlacedOrder(order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout validation failed.');
    } finally {
      setPlacingOrder(false);
    }
  };

  const discountMinor = couponCheck?.valid ? Number(couponCheck.discount_minor || 0) : 0;
  const taxableMinor = Math.max(0, subtotalMinor - discountMinor);
  const taxMinor = taxShip.taxConfig
    ? Math.floor((taxableMinor * taxShip.taxConfig.gst_rate_bps) / 10000)
    : 0;
  const shippingMinor = taxShip.shippingMethod
    ? taxShip.shippingMethod.free_shipping_threshold_minor !== null &&
      taxableMinor >= taxShip.shippingMethod.free_shipping_threshold_minor
      ? 0
      : taxShip.shippingMethod.flat_fee_minor
    : 0;

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-12 sm:px-8">
      <div className="border-b border-border-subtle pb-5">
        <p className="eyebrow">Trusted Server-Validated Checkout</p>
        <h1 className="mt-1 text-4xl">Checkout</h1>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded border border-error bg-surface-card p-3 text-xs text-error"
        >
          {error}
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.3fr_0.9fr]">
        <div className="grid content-start gap-6">
          <section className="rounded-lg border border-border-subtle bg-surface-card p-6 text-xs">
            <h2 className="text-2xl">1. Select Delivery Address</h2>
            {addresses.length > 0 && (
              <div className="mt-4 grid gap-2">
                {addresses.map((addr) => (
                  <label
                    key={addr.id}
                    className={`flex cursor-pointer items-start gap-3 rounded border p-3 ${
                      selectedAddressId === addr.id
                        ? 'border-olive-700 bg-surface-soft'
                        : 'border-border-subtle'
                    }`}
                  >
                    <input
                      type="radio"
                      name="checkout-address"
                      checked={selectedAddressId === addr.id}
                      onChange={() => setSelectedAddressId(addr.id)}
                    />
                    <span>
                      <strong>
                        {addr.label} — {addr.recipient_name}
                      </strong>
                      <br />
                      {addr.line1}, {addr.city}, {addr.state} {addr.postal_code} · {addr.phone}
                    </span>
                  </label>
                ))}
              </div>
            )}

            <form
              onSubmit={handleSaveNewAddress}
              className="mt-5 grid gap-2 border-t border-border-subtle pt-4"
            >
              <p className="font-semibold">Or Add a New Delivery Address</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  placeholder="Recipient Full Name"
                  value={newAddr.recipient_name}
                  onChange={(e) => setNewAddr({ ...newAddr, recipient_name: e.target.value })}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                />
                <input
                  placeholder="Phone Number"
                  value={newAddr.phone}
                  onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                />
              </div>
              <input
                placeholder="Address Line 1"
                value={newAddr.line1}
                onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })}
                className="rounded border border-sand-300 bg-surface-page px-3 py-2"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  placeholder="City"
                  value={newAddr.city}
                  onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                />
                <input
                  placeholder="State"
                  value={newAddr.state}
                  onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                />
                <input
                  placeholder="Postal Code"
                  value={newAddr.postal_code}
                  onChange={(e) => setNewAddr({ ...newAddr, postal_code: e.target.value })}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                />
              </div>
              <button
                type="submit"
                className="w-fit cursor-pointer rounded-full border border-taupe-400 px-4 py-1.5 font-semibold"
              >
                Save & Select Address
              </button>
            </form>
          </section>

          <section className="rounded-lg border border-champagne-500 bg-surface-soft p-5 text-xs">
            <h2 className="text-2xl">2. Payment Status (Phase 5 Boundary)</h2>
            <p className="mt-2 text-text-secondary">
              No payment gateway is connected in this phase and no card details are collected.
              Placing this order reserves ready stock and records your order with status{' '}
              <strong>phase5_gated</strong> until payment gateway setup is completed.
            </p>
          </section>
        </div>

        <aside className="grid h-fit gap-4 rounded-lg border border-border-subtle bg-surface-card p-6 text-xs shadow-soft">
          <h2 className="text-2xl">Order Review</h2>
          {cartItems.map((i) => (
            <div key={i.variantId} className="flex justify-between gap-2">
              <span>
                {i.quantity} × {i.title}
              </span>
              <strong>{formatINR(i.unitPriceMinor * i.quantity)}</strong>
            </div>
          ))}

          <div className="flex gap-2 border-t border-border-subtle pt-3">
            <input
              aria-label="Coupon code"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              placeholder="Coupon code"
              className="flex-1 rounded border border-sand-300 bg-surface-page px-3 py-2"
            />
            <button
              type="button"
              onClick={() =>
                void customerAccountService
                  .validateCoupon(couponCode, subtotalMinor)
                  .then(setCouponCheck)
              }
              className="cursor-pointer rounded-full border border-taupe-400 px-4 font-semibold"
            >
              Verify
            </button>
          </div>

          <div className="grid gap-2 border-t border-border-subtle pt-3">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatINR(subtotalMinor)}</span>
            </div>
            {discountMinor > 0 && (
              <div className="flex justify-between text-success">
                <span>Coupon ({couponCheck.code})</span>
                <span>-{formatINR(discountMinor)}</span>
              </div>
            )}
            <div className="flex justify-between text-text-secondary">
              <span>Tax</span>
              <span>{taxShip.taxConfig ? formatINR(taxMinor) : 'Unconfigured (Phase 5)'}</span>
            </div>
            <div className="flex justify-between text-text-secondary">
              <span>Shipping</span>
              <span>
                {taxShip.shippingMethod ? formatINR(shippingMinor) : 'Unconfigured (Phase 5)'}
              </span>
            </div>
            <div className="flex justify-between border-t border-border-subtle pt-3 text-base font-semibold">
              <span>Order Total</span>
              <span>{formatINR(taxableMinor + taxMinor + shippingMinor)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={placingOrder || !selectedAddressId}
            onClick={() => void handlePlaceOrder()}
            className="min-h-[44px] cursor-pointer rounded-full bg-olive-700 px-6 font-semibold text-ivory-50 hover:bg-olive-800 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {placingOrder ? 'Validating & Recording Order...' : 'Place Order (Payment Pending)'}
          </button>
        </aside>
      </div>
    </div>
  );
}
