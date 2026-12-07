import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import { useStorefront } from '../../../context/StorefrontContext';
import { formatINR } from '../../../lib/money';
import { PAYMENT_STATUS_LABELS } from '../../../lib/rbac';
import { validateAddressInput } from '../../../lib/validators';
import { customerAccountService, customerAuthService } from '../../../services/storefrontService';
import { InvoicePrintModal } from '../components/InvoicePrintModal';
import { loadRazorpayCheckoutScript } from './CheckoutPage';

export function AccountPage({ section = 'overview' }) {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { user, authLoading, refreshProfile, notify } = useStorefront();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [newPassword, setNewPassword] = useState('');
  const [addresses, setAddresses] = useState([]);
  const [orders, setOrders] = useState([]);
  const [orderDetail, setOrderDetail] = useState(null);
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [retryingPayment, setRetryingPayment] = useState(false);
  const [busy, setBusy] = useState(false);

  const [addrForm, setAddrForm] = useState({
    id: null,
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

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || '');
      setPhone(user.phone || '');
    }
  }, [user]);

  const loadAccountData = useCallback(async () => {
    if (!user) return;
    const [addrs, ords] = await Promise.all([
      customerAccountService.listAddresses(user.id),
      customerAccountService.listOrders(user.id),
    ]);
    setAddresses(addrs);
    setOrders(ords);
    if (orderId) {
      const detail = await customerAccountService.getOrderDetail(user.id, orderId);
      setOrderDetail(detail);
    }
  }, [user, orderId]);

  useEffect(() => {
    void loadAccountData();
  }, [loadAccountData]);

  if (authLoading) {
    return (
      <p
        role="status"
        className="mx-auto max-w-[1320px] px-4 py-14 text-sm text-text-secondary sm:px-8"
      >
        Loading account...
      </p>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 text-center">
        <h1 className="text-3xl">Sign in to view your account</h1>
        <p className="mt-2 text-xs text-text-secondary">
          Manage your profile, saved delivery addresses, wishlist, and order history.
        </p>
        <Link
          to="/login"
          className="mt-5 inline-block rounded-full bg-olive-700 px-6 py-2.5 text-xs font-semibold text-ivory-50 no-underline"
        >
          Go to Sign In
        </Link>
      </div>
    );
  }

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await customerAuthService.updateProfile({ fullName, phone });
      await refreshProfile();
      notify('success', 'Profile updated.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      notify('error', 'New password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      await customerAuthService.updatePassword(newPassword);
      setNewPassword('');
      notify('success', 'Password updated.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Password update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAddress = async (e) => {
    e.preventDefault();
    const err = validateAddressInput(addrForm);
    if (err) {
      notify('error', err);
      return;
    }
    setBusy(true);
    try {
      await customerAccountService.saveAddress(user.id, addrForm);
      setAddrForm({
        id: null,
        label: 'Home',
        recipient_name: '',
        phone: '',
        line1: '',
        line2: '',
        city: '',
        state: '',
        postal_code: '',
        country_code: 'IN',
        is_default: false,
      });
      notify('success', 'Address saved.');
      await loadAccountData();
    } catch (saveErr) {
      notify('error', saveErr instanceof Error ? saveErr.message : 'Unable to save address.');
    } finally {
      setBusy(false);
    }
  };

  const tabClass = ({ isActive }) =>
    `rounded-full px-4 py-2 text-xs font-semibold no-underline ${
      isActive
        ? 'bg-olive-700 text-ivory-50'
        : 'border border-border-subtle bg-surface-card text-text-primary'
    }`;

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-10 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <p className="eyebrow">Customer Account</p>
          <h1 className="mt-1 text-4xl">{user.full_name}</h1>
          <p className="text-xs text-text-secondary">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={() => void customerAuthService.logout().then(() => navigate('/'))}
          className="cursor-pointer rounded-full border border-taupe-400 px-4 py-2 text-xs font-semibold"
        >
          Sign Out
        </button>
      </div>

      <nav aria-label="Account sections" className="mt-6 flex flex-wrap gap-2">
        <NavLink to="/account" end className={tabClass}>
          Overview
        </NavLink>
        <NavLink to="/account/profile" className={tabClass}>
          Profile & Password
        </NavLink>
        <NavLink to="/account/addresses" className={tabClass}>
          Addresses ({addresses.length})
        </NavLink>
        <NavLink to="/account/orders" className={tabClass}>
          Orders ({orders.length})
        </NavLink>
      </nav>

      <div className="mt-8">
        {section === 'overview' && (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-lg border border-border-subtle bg-surface-card p-6 text-xs">
              <h2 className="text-2xl">Profile Details</h2>
              <p className="mt-2">
                <strong>Name:</strong> {user.full_name}
              </p>
              <p className="mt-1">
                <strong>Email:</strong> {user.email}
              </p>
              <p className="mt-1">
                <strong>Phone:</strong> {user.phone || 'Not provided'}
              </p>
              <Link
                to="/account/profile"
                className="mt-4 inline-block font-semibold text-olive-700 underline"
              >
                Edit Profile →
              </Link>
            </div>
            <div className="rounded-lg border border-border-subtle bg-surface-card p-6 text-xs">
              <h2 className="text-2xl">Recent Orders</h2>
              {orders.length === 0 ? (
                <p className="mt-2 text-text-secondary">You have not placed any orders yet.</p>
              ) : (
                <div className="mt-3 grid gap-2">
                  {orders.slice(0, 3).map((o) => (
                    <Link
                      key={o.id}
                      to={`/account/orders/${o.id}`}
                      className="flex justify-between rounded border border-border-subtle bg-surface-page px-3 py-2 no-underline"
                    >
                      <span>
                        <strong>{o.order_number}</strong> · {o.status}
                      </span>
                      <strong>{formatINR(o.total_minor)}</strong>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {section === 'profile' && (
          <div className="grid gap-6 md:grid-cols-2">
            <form
              onSubmit={handleSaveProfile}
              className="grid gap-3 rounded-lg border border-border-subtle bg-surface-card p-6 text-xs"
            >
              <h2 className="text-2xl">Update Profile</h2>
              <label className="grid gap-1 font-semibold">
                Full Name
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="grid gap-1 font-semibold">
                Phone
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm font-normal"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] cursor-pointer rounded-full bg-olive-700 px-5 font-semibold text-ivory-50"
              >
                Save Profile
              </button>
            </form>

            <form
              onSubmit={handleChangePassword}
              className="grid h-fit gap-3 rounded-lg border border-border-subtle bg-surface-card p-6 text-xs"
            >
              <h2 className="text-2xl">Change Password</h2>
              <label className="grid gap-1 font-semibold">
                New Password (8+ characters)
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm font-normal"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] cursor-pointer rounded-full border border-taupe-400 px-5 font-semibold"
              >
                Update Password
              </button>
            </form>
          </div>
        )}

        {section === 'addresses' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="grid gap-3">
              <h2 className="text-2xl">Saved Addresses</h2>
              {addresses.length === 0 ? (
                <p className="text-xs text-text-secondary">No delivery addresses saved yet.</p>
              ) : (
                addresses.map((addr) => (
                  <article
                    key={addr.id}
                    className="grid gap-2 rounded-lg border border-border-subtle bg-surface-card p-4 text-xs"
                  >
                    <div className="flex justify-between gap-2">
                      <strong>
                        {addr.label} — {addr.recipient_name}
                      </strong>
                      {addr.is_default && (
                        <span className="rounded bg-olive-700 px-2 py-0.5 text-[10px] text-ivory-50">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="text-text-secondary">
                      {addr.line1}
                      {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state}{' '}
                      {addr.postal_code} ({addr.country_code}) · {addr.phone}
                    </p>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setAddrForm(addr)}
                        className="cursor-pointer font-semibold text-olive-700 underline"
                      >
                        Edit
                      </button>
                      {!addr.is_default && (
                        <button
                          type="button"
                          onClick={() =>
                            void customerAccountService
                              .saveAddress(user.id, { ...addr, is_default: true })
                              .then(loadAccountData)
                          }
                          className="cursor-pointer underline"
                        >
                          Set Default
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void customerAccountService
                            .deleteAddress(user.id, addr.id)
                            .then(loadAccountData)
                        }
                        className="cursor-pointer text-error underline"
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>

            <form
              onSubmit={handleSaveAddress}
              className="grid h-fit gap-3 rounded-lg border border-border-subtle bg-surface-card p-6 text-xs"
            >
              <h2 className="text-2xl">{addrForm.id ? 'Edit Address' : 'Add New Address'}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  placeholder="Label (Home / Office)"
                  value={addrForm.label}
                  onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                />
                <input
                  placeholder="Recipient Full Name"
                  value={addrForm.recipient_name}
                  onChange={(e) => setAddrForm({ ...addrForm, recipient_name: e.target.value })}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                />
                <input
                  placeholder="Phone Number"
                  value={addrForm.phone}
                  onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                />
                <input
                  placeholder="Postal Code"
                  value={addrForm.postal_code}
                  onChange={(e) => setAddrForm({ ...addrForm, postal_code: e.target.value })}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                />
              </div>
              <input
                placeholder="Address Line 1"
                value={addrForm.line1}
                onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })}
                className="rounded border border-sand-300 bg-surface-page px-3 py-2"
              />
              <input
                placeholder="Address Line 2 (optional)"
                value={addrForm.line2 || ''}
                onChange={(e) => setAddrForm({ ...addrForm, line2: e.target.value })}
                className="rounded border border-sand-300 bg-surface-page px-3 py-2"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  placeholder="City"
                  value={addrForm.city}
                  onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                />
                <input
                  placeholder="State"
                  value={addrForm.state}
                  onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                />
                <input
                  placeholder="Country (IN)"
                  value={addrForm.country_code}
                  onChange={(e) => setAddrForm({ ...addrForm, country_code: e.target.value })}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                />
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={addrForm.is_default}
                  onChange={(e) => setAddrForm({ ...addrForm, is_default: e.target.checked })}
                />
                Set as default delivery address
              </label>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] cursor-pointer rounded-full bg-olive-700 px-5 font-semibold text-ivory-50"
              >
                Save Address
              </button>
            </form>
          </div>
        )}

        {section === 'orders' && (
          <div className="grid gap-4">
            <h2 className="text-2xl">Order History</h2>
            {orders.length === 0 ? (
              <p className="text-xs text-text-secondary">No orders placed yet.</p>
            ) : (
              orders.map((o) => (
                <Link
                  key={o.id}
                  to={`/account/orders/${o.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-card p-5 text-xs no-underline hover:bg-surface-soft"
                >
                  <div>
                    <strong className="text-sm">{o.order_number}</strong>
                    <p className="mt-1 text-text-secondary">
                      Status: {o.status} · Payment: {o.payment_status} ·{' '}
                      {new Date(o.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <strong className="text-sm">{formatINR(o.total_minor)}</strong>
                </Link>
              ))
            )}
          </div>
        )}

        {section === 'order-detail' && (
          <div className="grid gap-6">
            {!orderDetail ? (
              <p className="text-xs text-text-secondary">Order not found.</p>
            ) : (
              <div className="grid gap-5 rounded-lg border border-border-subtle bg-surface-card p-6 text-xs">
                <div className="flex flex-wrap justify-between gap-2 border-b border-border-subtle pb-4">
                  <div>
                    <h2 className="text-2xl">Order {orderDetail.order_number}</h2>
                    <p className="text-text-secondary">
                      Status: <strong>{orderDetail.status}</strong> · Payment:{' '}
                      <strong>
                        {PAYMENT_STATUS_LABELS[orderDetail.payment_status] ||
                          orderDetail.payment_status}
                      </strong>
                      {orderDetail.payment_method
                        ? ` (${orderDetail.payment_method.toUpperCase()})`
                        : ''}
                    </p>
                  </div>
                  <strong className="text-lg">{formatINR(orderDetail.total_minor)}</strong>
                </div>

                {orderDetail.payment_method === 'razorpay' &&
                  ['created', 'pending', 'failed', 'cancelled'].includes(
                    orderDetail.payment_status,
                  ) && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-champagne-500 bg-surface-soft p-4">
                      <span>
                        Payment for this order is incomplete ({orderDetail.payment_status}). You can
                        retry Razorpay Checkout without creating a duplicate order.
                      </span>
                      <button
                        type="button"
                        disabled={retryingPayment}
                        onClick={async () => {
                          setRetryingPayment(true);
                          try {
                            const payload = await customerAccountService.createPaymentOrder({
                              orderId: orderDetail.id,
                              paymentMethod: 'razorpay',
                              forceNewAttempt: true,
                            });
                            if (payload.alreadySettled) {
                              await loadAccountData();
                              return;
                            }
                            const loaded = await loadRazorpayCheckoutScript();
                            if (!loaded || !window.Razorpay) {
                              notify('error', 'Unable to load Razorpay Checkout script.');
                              return;
                            }
                            const rzp = new window.Razorpay({
                              key: payload.razorpayKeyId,
                              amount: payload.amountMinor,
                              currency: payload.currency || 'INR',
                              name: 'ELORIA',
                              description: `Order ${payload.orderNumber}`,
                              order_id: payload.razorpayOrderId,
                              prefill: payload.prefill,
                              theme: { color: '#514D38' },
                              handler: async (resp) => {
                                await customerAccountService.verifyRazorpayPayment({
                                  orderId: payload.orderId,
                                  razorpay_order_id: resp.razorpay_order_id,
                                  razorpay_payment_id: resp.razorpay_payment_id,
                                  razorpay_signature: resp.razorpay_signature,
                                });
                                notify('success', 'Payment verified and order confirmed.');
                                await loadAccountData();
                              },
                            });
                            rzp.on('payment.failed', async (failResp) => {
                              await customerAccountService
                                .recordPaymentFailure({
                                  orderId: payload.orderId,
                                  paymentAttemptId: payload.paymentAttemptId,
                                  cancelled: false,
                                  code: failResp?.error?.code || '',
                                  reason: failResp?.error?.description || 'Retry payment failed',
                                })
                                .catch(() => undefined);
                              notify('error', 'Retry payment failed.');
                              await loadAccountData();
                            });
                            rzp.open();
                          } catch (err) {
                            notify(
                              'error',
                              err instanceof Error ? err.message : 'Unable to start payment retry.',
                            );
                          } finally {
                            setRetryingPayment(false);
                          }
                        }}
                        className="cursor-pointer rounded-full bg-olive-700 px-4 py-1.5 font-semibold text-ivory-50"
                      >
                        {retryingPayment ? 'Opening Razorpay...' : 'Retry Payment'}
                      </button>
                    </div>
                  )}

                <div>
                  <h3 className="text-lg">Items & Tax Snapshot</h3>
                  <div className="mt-2 grid gap-2">
                    {orderDetail.order_items?.map((item) => (
                      <div key={item.id} className="flex flex-wrap justify-between gap-2">
                        <span>
                          {item.quantity} × {item.product_title_snapshot} (
                          {item.variant_summary_snapshot})
                          {item.hsn_code_snapshot ? ` · HSN ${item.hsn_code_snapshot}` : ''}
                        </span>
                        <strong>{formatINR(item.line_total_minor)}</strong>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 grid gap-1 border-t border-border-subtle pt-3 text-text-secondary">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>{formatINR(orderDetail.subtotal_minor)}</span>
                    </div>
                    {orderDetail.discount_minor > 0 && (
                      <div className="flex justify-between text-success">
                        <span>Discount ({orderDetail.coupon_code_snapshot})</span>
                        <span>-{formatINR(orderDetail.discount_minor)}</span>
                      </div>
                    )}
                    {orderDetail.tax_config_snapshot?.cgst_total_minor > 0 && (
                      <div className="flex justify-between">
                        <span>CGST</span>
                        <span>{formatINR(orderDetail.tax_config_snapshot.cgst_total_minor)}</span>
                      </div>
                    )}
                    {orderDetail.tax_config_snapshot?.sgst_total_minor > 0 && (
                      <div className="flex justify-between">
                        <span>SGST</span>
                        <span>{formatINR(orderDetail.tax_config_snapshot.sgst_total_minor)}</span>
                      </div>
                    )}
                    {orderDetail.tax_config_snapshot?.igst_total_minor > 0 && (
                      <div className="flex justify-between">
                        <span>IGST</span>
                        <span>{formatINR(orderDetail.tax_config_snapshot.igst_total_minor)}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>Shipping</span>
                      <span>{formatINR(orderDetail.shipping_minor)}</span>
                    </div>
                  </div>
                </div>

                {(() => {
                  const inv = Array.isArray(orderDetail.invoices)
                    ? orderDetail.invoices[0]
                    : orderDetail.invoices;
                  if (!inv || inv.status !== 'issued') return null;
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-border-subtle bg-surface-page p-4">
                      <div>
                        <p className="font-semibold">Tax Invoice: {inv.invoice_number}</p>
                        <p className="text-text-secondary">
                          Issued{' '}
                          {new Date(inv.issued_at || inv.created_at).toLocaleDateString('en-IN')}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setInvoiceModalOpen(true)}
                          className="cursor-pointer rounded-full border border-taupe-400 px-4 py-1.5 font-semibold"
                        >
                          View / Print Invoice
                        </button>
                        <button
                          type="button"
                          disabled={downloadingPdf}
                          onClick={() => {
                            setDownloadingPdf(true);
                            void customerAccountService
                              .downloadInvoicePdf(orderDetail.id, inv.invoice_number)
                              .catch((err) => notify('error', err.message))
                              .finally(() => setDownloadingPdf(false));
                          }}
                          className="cursor-pointer rounded-full bg-olive-700 px-4 py-1.5 font-semibold text-ivory-50"
                        >
                          {downloadingPdf ? 'Downloading...' : 'Download PDF'}
                        </button>
                      </div>
                      {invoiceModalOpen && (
                        <InvoicePrintModal
                          invoice={inv}
                          order={orderDetail}
                          downloading={downloadingPdf}
                          onDownloadPdf={() => {
                            setDownloadingPdf(true);
                            void customerAccountService
                              .downloadInvoicePdf(orderDetail.id, inv.invoice_number)
                              .catch((err) => notify('error', err.message))
                              .finally(() => setDownloadingPdf(false));
                          }}
                          onClose={() => setInvoiceModalOpen(false)}
                        />
                      )}
                    </div>
                  );
                })()}

                {orderDetail.payment_attempts?.length > 0 && (
                  <div className="border-t border-border-subtle pt-3">
                    <h3 className="text-lg">Payment History</h3>
                    {orderDetail.payment_attempts.map((pa) => (
                      <p key={pa.id} className="mt-1 text-text-secondary">
                        Attempt #{pa.attempt_number} ({pa.provider.toUpperCase()}):{' '}
                        <strong>{PAYMENT_STATUS_LABELS[pa.status] || pa.status}</strong> ·{' '}
                        {formatINR(pa.amount_minor)}
                        {pa.razorpay_payment_id ? ` · Ref ${pa.razorpay_payment_id}` : ''}
                        {pa.failure_reason ? ` · ${pa.failure_reason}` : ''}
                      </p>
                    ))}
                  </div>
                )}

                {orderDetail.payment_refunds?.length > 0 && (
                  <div className="border-t border-border-subtle pt-3">
                    <h3 className="text-lg">Refund History</h3>
                    {orderDetail.payment_refunds.map((ref) => (
                      <p key={ref.id} className="mt-1 text-text-secondary">
                        {formatINR(ref.amount_minor)} · <strong>{ref.status}</strong>
                        {ref.razorpay_refund_id ? ` · Ref ${ref.razorpay_refund_id}` : ''}
                        {ref.reason ? ` (${ref.reason})` : ''}
                      </p>
                    ))}
                  </div>
                )}

                {(() => {
                  const ship = Array.isArray(orderDetail.shipments)
                    ? orderDetail.shipments[0]
                    : orderDetail.shipments;
                  if (!ship) return null;
                  return (
                    <div className="border-t border-border-subtle pt-3">
                      <h3 className="text-lg">Shipment Details</h3>
                      <p className="mt-1 text-text-secondary">
                        Status: <strong>{ship.status}</strong>
                        {ship.courier_partner ? ` · Courier: ${ship.courier_partner}` : ''}
                        {ship.tracking_number ? ` · Tracking #: ${ship.tracking_number}` : ''}
                      </p>
                      {ship.tracking_url && (
                        <a
                          href={ship.tracking_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block font-semibold text-olive-700 underline"
                        >
                          Track Package →
                        </a>
                      )}
                    </div>
                  );
                })()}

                {orderDetail.shipping_address_snapshot?.line1 && (
                  <div className="border-t border-border-subtle pt-3">
                    <h3 className="text-lg">Delivery Address Snapshot</h3>
                    <p className="mt-1 text-text-secondary">
                      {orderDetail.shipping_address_snapshot.recipient_name},{' '}
                      {orderDetail.shipping_address_snapshot.line1},{' '}
                      {orderDetail.shipping_address_snapshot.city},{' '}
                      {orderDetail.shipping_address_snapshot.state}{' '}
                      {orderDetail.shipping_address_snapshot.postal_code}
                    </p>
                  </div>
                )}

                {orderDetail.order_status_history?.length > 0 && (
                  <div className="border-t border-border-subtle pt-3">
                    <h3 className="text-lg">Status & Tracking History</h3>
                    {orderDetail.order_status_history.map((h) => (
                      <p key={h.id} className="mt-1 text-text-secondary">
                        {h.to_status} — {h.note} ({new Date(h.created_at).toLocaleString()})
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
