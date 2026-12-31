import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useStorefront } from '../../../context/StorefrontContext';
import { calculateOrderTotals } from '../../../lib/gst';
import { formatINR } from '../../../lib/money';
import { validateAddressInput } from '../../../lib/validators';
import { customerAccountService, storefrontService } from '../../../services/storefrontService';

export function loadRazorpayCheckoutScript() {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(false);
      return;
    }
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutPage() {
  const location = useLocation();
  const { user, chrome, cartItems, clearCartState, notify } = useStorefront();

  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [couponCode, setCouponCode] = useState(location.state?.couponCode || '');
  const [couponCheck, setCouponCheck] = useState(null);
  const [taxShip, setTaxShip] = useState({
    taxConfig: null,
    shippingMethod: null,
    storeConfig: null,
  });
  const [paymentMethod, setPaymentMethod] = useState('razorpay');
  const [userPickedMethod, setUserPickedMethod] = useState(false);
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
  const [pendingOrder, setPendingOrder] = useState(null);
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [issuedInvoice, setIssuedInvoice] = useState(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [error, setError] = useState(null);

  const effectiveSettings = taxShip.storeConfig ?? chrome.settings;
  const codEnabled = Boolean(effectiveSettings?.cod_enabled);
  const codMaxMinor = effectiveSettings?.cod_max_order_minor ?? null;
  const razorpayMode = effectiveSettings?.razorpay_mode || 'unconfigured';

  useEffect(() => {
    storefrontService
      .getActiveTaxAndShipping()
      .then((res) => {
        setTaxShip(res);
        const cfg = res.storeConfig ?? chrome.settings;
        if (
          !userPickedMethod &&
          cfg?.cod_enabled &&
          (cfg?.razorpay_mode || 'unconfigured') === 'unconfigured'
        ) {
          setPaymentMethod('cod');
        }
      })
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
  }, [user, chrome.settings, userPickedMethod]);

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

  if (confirmedOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14">
        <div className="grid gap-4 rounded-xl border border-success bg-surface-card p-8 shadow-soft">
          <p className="eyebrow text-success">
            {confirmedOrder.payment_status === 'paid'
              ? 'Payment Verified & Order Confirmed'
              : confirmedOrder.payment_status === 'authorized'
                ? 'Payment Authorized (Awaiting Capture)'
                : 'Order Placed (COD Pending Collection)'}
          </p>
          <h1 className="text-3xl">
            {confirmedOrder.payment_status === 'cod_pending'
              ? `Order Placed — ${confirmedOrder.order_number}`
              : `Order Reference: ${confirmedOrder.order_number}`}
          </h1>
          <p className="text-xs text-text-secondary">
            Payment status: <strong>{confirmedOrder.payment_status}</strong> · Fulfilment status:{' '}
            <strong>{confirmedOrder.status}</strong>.
            {confirmedOrder.payment_status === 'cod_pending' &&
              ` Keep ${formatINR(confirmedOrder.total_minor)} ready to pay upon insured doorstep delivery.`}
          </p>
          <p className="text-sm font-semibold">Total: {formatINR(confirmedOrder.total_minor)}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to={`/account/orders/${confirmedOrder.id}`}
              className="rounded-full bg-olive-700 px-6 py-2.5 text-xs font-semibold text-ivory-50 no-underline"
            >
              View Order Details
            </Link>
            {issuedInvoice?.status === 'issued' && (
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={() => {
                  setDownloadingPdf(true);
                  void customerAccountService
                    .downloadInvoicePdf(confirmedOrder.id, issuedInvoice.invoice_number)
                    .catch((e) => notify('error', e.message))
                    .finally(() => setDownloadingPdf(false));
                }}
                className="cursor-pointer rounded-full border border-olive-700 px-5 py-2.5 text-xs font-semibold text-olive-700"
              >
                {downloadingPdf
                  ? 'Preparing PDF...'
                  : `Download Invoice (${issuedInvoice.invoice_number})`}
              </button>
            )}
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

  if (cartItems.length === 0 && !pendingOrder) {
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

  const selectedAddress = addresses.find((a) => a.id === selectedAddressId) ?? null;
  const discountMinor = couponCheck?.valid ? Number(couponCheck.discount_minor || 0) : 0;

  const totals = calculateOrderTotals({
    items: cartItems,
    defaultTaxConfig: taxShip.taxConfig,
    shippingMethod: taxShip.shippingMethod,
    orderDiscountMinor: discountMinor,
    sellerState: effectiveSettings?.registered_state || '',
    customerState: selectedAddress?.state || '',
    postalCode: selectedAddress?.postal_code || '',
    paymentMethod,
  });

  const handleSaveNewAddress = async (e) => {
    e.preventDefault();
    const err = validateAddressInput(newAddr);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    try {
      const saved = await customerAccountService.saveAddress(user.id, newAddr);
      setAddresses((prev) => [saved, ...prev]);
      setSelectedAddressId(saved.id);
      notify('success', 'Delivery address added.');
    } catch (saveErr) {
      setError(saveErr instanceof Error ? saveErr.message : 'Unable to save delivery address.');
    }
  };

  const launchRazorpayCheckout = async (orderPayload) => {
    const loaded = await loadRazorpayCheckoutScript();
    if (!loaded || !window.Razorpay) {
      setError(
        'Unable to load Razorpay Checkout script. Please check your network connection and retry.',
      );
      setPlacingOrder(false);
      return;
    }

    const rzp = new window.Razorpay({
      key: orderPayload.razorpayKeyId,
      amount: orderPayload.amountMinor,
      currency: orderPayload.currency || 'INR',
      name: chrome.settings?.brand_name || 'ELORIA',
      description: `Order ${orderPayload.orderNumber}`,
      order_id: orderPayload.razorpayOrderId,
      prefill: orderPayload.prefill,
      theme: { color: '#514D38' },
      modal: {
        ondismiss: async () => {
          await customerAccountService
            .recordPaymentFailure({
              orderId: orderPayload.orderId,
              paymentAttemptId: orderPayload.paymentAttemptId,
              cancelled: true,
              reason: 'Customer closed checkout modal',
            })
            .catch(() => undefined);
          setError('Payment was cancelled before completion. Your order is saved—you can retry.');
          setPlacingOrder(false);
        },
      },
      handler: async (response) => {
        try {
          const verified = await customerAccountService.verifyRazorpayPayment({
            orderId: orderPayload.orderId,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          });
          clearCartState();
          setConfirmedOrder(verified.order);
          setIssuedInvoice(verified.invoice || null);
          notify('success', 'Payment verified and order confirmed.');
        } catch (verifyErr) {
          setError(
            verifyErr instanceof Error
              ? verifyErr.message
              : 'Payment verification failed on server.',
          );
        } finally {
          setPlacingOrder(false);
        }
      },
    });

    rzp.on('payment.failed', async (failResp) => {
      const reason = failResp?.error?.description || 'Payment failed at gateway';
      await customerAccountService
        .recordPaymentFailure({
          orderId: orderPayload.orderId,
          paymentAttemptId: orderPayload.paymentAttemptId,
          cancelled: false,
          code: failResp?.error?.code || '',
          reason,
        })
        .catch(() => undefined);
      setError(`${reason}. Your order (${orderPayload.orderNumber}) is preserved for retry.`);
      setPlacingOrder(false);
    });

    rzp.open();
  };

  const handlePlaceOrPayOrder = async (forceNewAttempt = false) => {
    setError(null);
    if (!selectedAddressId && !pendingOrder) {
      setError('Please select or add a delivery address.');
      return;
    }
    if (!totals.pincodeServiceable) {
      setError(`Delivery to pincode ${selectedAddress?.postal_code} is unavailable.`);
      return;
    }
    if (paymentMethod === 'cod' && (!codEnabled || !codAllowedForAmount)) {
      setError('Cash on Delivery is unavailable for this order amount.');
      return;
    }

    setPlacingOrder(true);
    try {
      const payload = await customerAccountService.createPaymentOrder({
        addressId: selectedAddressId,
        items: cartItems,
        couponCode: couponCheck?.valid ? couponCheck.code : '',
        idempotencyKey,
        orderId: pendingOrder?.orderId || undefined,
        paymentMethod,
        forceNewAttempt,
      });

      if (payload.alreadySettled) {
        clearCartState();
        setConfirmedOrder(payload.order);
        setPlacingOrder(false);
        return;
      }

      if (payload.paymentMethod === 'cod') {
        clearCartState();
        setConfirmedOrder(payload.order);
        notify('success', 'Order placed (Cash on Delivery).');
        setPlacingOrder(false);
        return;
      }

      setPendingOrder(payload);
      await launchRazorpayCheckout(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate payment.');
      setPlacingOrder(false);
    }
  };

  const codAllowedForAmount =
    codEnabled && (codMaxMinor === null || totals.totalMinor <= Number(codMaxMinor));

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

          <section className="rounded-lg border border-border-subtle bg-surface-card p-6 text-xs">
            <h2 className="text-2xl">2. Payment Method</h2>
            <div className="mt-4 grid gap-3">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded border p-3 ${
                  paymentMethod === 'razorpay'
                    ? 'border-olive-700 bg-surface-soft'
                    : 'border-border-subtle'
                }`}
              >
                <input
                  type="radio"
                  name="payment-method"
                  disabled={Boolean(pendingOrder)}
                  checked={paymentMethod === 'razorpay'}
                  onChange={() => {
                    setUserPickedMethod(true);
                    setPaymentMethod('razorpay');
                  }}
                />
                <span>
                  <strong>
                    Razorpay Secure Checkout
                    {razorpayMode === 'test' ? ' (Test Mode)' : ''}
                  </strong>
                  <br />
                  <span className="text-text-secondary">
                    Supports UPI, Debit & Credit Cards, and Net Banking enabled on your ELORIA
                    merchant account. Verified server-side via HMAC signature.
                  </span>
                </span>
              </label>

              {codEnabled && (
                <label
                  className={`flex items-start gap-3 rounded border p-3 ${
                    codAllowedForAmount ? 'cursor-pointer' : 'opacity-60'
                  } ${
                    paymentMethod === 'cod'
                      ? 'border-olive-700 bg-surface-soft'
                      : 'border-border-subtle'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment-method"
                    disabled={!codAllowedForAmount || Boolean(pendingOrder)}
                    checked={paymentMethod === 'cod'}
                    onChange={() => {
                      setUserPickedMethod(true);
                      setPaymentMethod('cod');
                    }}
                  />
                  <span>
                    <strong>Cash on Delivery (COD)</strong>
                    <br />
                    <span className="text-text-secondary">
                      {codAllowedForAmount
                        ? taxShip.shippingMethod?.cod_fee_minor > 0
                          ? `Pay upon insured doorstep delivery (+${formatINR(taxShip.shippingMethod.cod_fee_minor)} COD handling fee).`
                          : 'Pay upon insured doorstep delivery.'
                        : `Available only up to ${formatINR(codMaxMinor)}.`}
                    </span>
                  </span>
                </label>
              )}
            </div>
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
              <span>{formatINR(totals.subtotalMinor)}</span>
            </div>
            {totals.discountMinor > 0 && (
              <div className="flex justify-between text-success">
                <span>Coupon ({couponCheck.code})</span>
                <span>-{formatINR(totals.discountMinor)}</span>
              </div>
            )}
            {taxShip.taxConfig ? (
              <>
                {totals.cgstTotalMinor > 0 && (
                  <div className="flex justify-between text-text-secondary">
                    <span>CGST</span>
                    <span>{formatINR(totals.cgstTotalMinor)}</span>
                  </div>
                )}
                {totals.sgstTotalMinor > 0 && (
                  <div className="flex justify-between text-text-secondary">
                    <span>SGST</span>
                    <span>{formatINR(totals.sgstTotalMinor)}</span>
                  </div>
                )}
                {totals.igstTotalMinor > 0 && (
                  <div className="flex justify-between text-text-secondary">
                    <span>IGST ({totals.supplyType.replace('_', ' ')})</span>
                    <span>{formatINR(totals.igstTotalMinor)}</span>
                  </div>
                )}
              </>
            ) : (
              <div className="flex justify-between text-text-secondary">
                <span>GST / Tax</span>
                <span>Not configured</span>
              </div>
            )}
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
            {totals.codFeeMinor > 0 && (
              <div className="flex justify-between text-text-secondary">
                <span>COD Handling Fee</span>
                <span>{formatINR(totals.codFeeMinor)}</span>
              </div>
            )}
            {totals.shippingEtaLabel && (
              <p className="text-[11px] text-text-muted">{totals.shippingEtaLabel}</p>
            )}
            <div className="flex justify-between border-t border-border-subtle pt-3 text-base font-semibold">
              <span>Order Total</span>
              <span>{formatINR(totals.totalMinor)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={placingOrder || (!selectedAddressId && !pendingOrder)}
            onClick={() => void handlePlaceOrPayOrder(Boolean(pendingOrder))}
            className="min-h-[44px] cursor-pointer rounded-full bg-olive-700 px-6 font-semibold text-ivory-50 hover:bg-olive-800 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {placingOrder
              ? 'Processing...'
              : pendingOrder
                ? `Retry Razorpay Payment (${pendingOrder.orderNumber})`
                : paymentMethod === 'cod'
                  ? 'Confirm COD Order'
                  : 'Pay Securely with Razorpay'}
          </button>
        </aside>
      </div>
    </div>
  );
}
