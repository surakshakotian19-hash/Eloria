import { useEffect, useState } from 'react';
import { EmptyState, PanelCard, StatusBadge } from '../../components/AdminUI';
import { toMinorUnits } from '../../lib/money';
import { hasPermission, STAFF_ROLES } from '../../lib/rbac';
import { validateGstin, validateSlug } from '../../lib/validators';
import { adminService } from '../../services/adminService';

const DEFAULT_SETTINGS = {
  brand_name: 'ELORIA',
  tagline: '',
  support_email: '',
  support_phone: '',
  currency_code: 'INR',
  primary_logo_url: '',
  announcement_text: '',
  maintenance_mode: false,
  legal_name: '',
  registered_address: '',
  registered_state: '',
  gstin: '',
  invoice_prefix: 'ELR',
  invoice_generation_trigger: 'on_payment_capture',
  cod_enabled: false,
  cod_max_order_minor: null,
  razorpay_mode: 'unconfigured',
  gst_configured: false,
};

export function ContentSettingsStaffSection({
  actor,
  section,
  banners,
  websiteSettings,
  serverStatus,
  staff,
  notifications,
  activityLogs,
  onRefresh,
  onFeedback,
}) {
  const canWriteContent = hasPermission(actor, 'content:write');
  const canWriteSettings = hasPermission(actor, 'settings:write');
  const canWriteStaff = hasPermission(actor, 'staff:write');
  const [busy, setBusy] = useState(false);

  // Banner form
  const [bSlug, setBSlug] = useState('');
  const [bType, setBType] = useState('promo_banner');
  const [bEyebrow, setBEyebrow] = useState('');
  const [bTitle, setBTitle] = useState('');
  const [bBody, setBBody] = useState('');

  // Website & Business settings state
  const [ws, setWs] = useState({ ...DEFAULT_SETTINGS, ...(websiteSettings ?? {}) });
  const [codMaxInr, setCodMaxInr] = useState(
    websiteSettings?.cod_max_order_minor
      ? String(Number(websiteSettings.cod_max_order_minor) / 100)
      : '',
  );

  useEffect(() => {
    if (websiteSettings) {
      setWs({ ...DEFAULT_SETTINGS, ...websiteSettings });
      setCodMaxInr(
        websiteSettings.cod_max_order_minor !== null &&
          websiteSettings.cod_max_order_minor !== undefined
          ? String(Number(websiteSettings.cod_max_order_minor) / 100)
          : '',
      );
    }
  }, [websiteSettings]);

  const handleSaveBanner = async (e) => {
    e.preventDefault();
    if (!validateSlug(bSlug) || !bTitle.trim()) {
      onFeedback('error', 'Banner slug (lowercase-hyphen) and title are required.');
      return;
    }
    setBusy(true);
    try {
      await adminService.saveBanner(actor, {
        slug: bSlug.trim(),
        section_type: bType,
        eyebrow: bEyebrow.trim(),
        title: bTitle.trim(),
        body: bBody.trim(),
        sort_order: banners.length + 1,
        is_active: true,
      });
      setBSlug('');
      setBEyebrow('');
      setBTitle('');
      setBBody('');
      onFeedback('success', 'Banner content block saved.');
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Failed to save banner');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    const gstinErr = validateGstin(ws.gstin);
    if (gstinErr) {
      onFeedback('error', gstinErr);
      return;
    }
    setBusy(true);
    try {
      await adminService.updateWebsiteSettings(actor, {
        ...ws,
        cod_max_order_minor: codMaxInr.trim() ? toMinorUnits(codMaxInr) : null,
      });
      onFeedback('success', 'Business, invoice, and website settings updated.');
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Failed to save website settings');
    } finally {
      setBusy(false);
    }
  };

  const handleStaffPatch = async (target, patch) => {
    if (target.id === actor.id && (patch.is_active === false || patch.role)) {
      onFeedback('error', 'You cannot deactivate or demote your own super_admin account.');
      return;
    }
    setBusy(true);
    try {
      await adminService.updateStaff(actor, target.id, patch);
      onFeedback('success', `Updated staff permissions/session for ${target.email}.`);
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Staff update failed');
    } finally {
      setBusy(false);
    }
  };

  if (section === 'content') {
    return (
      <div className="grid gap-6">
        <PanelCard title="Banners & Homepage Content" eyebrow="Editorial CMS">
          <div className="grid gap-4">
            {banners.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded border border-border-subtle bg-surface-page p-3 text-xs"
              >
                <div>
                  <p className="eyebrow">
                    {b.section_type} · {b.slug}
                  </p>
                  <p className="mt-0.5 font-semibold text-text-primary">{b.title}</p>
                  <p className="text-text-secondary">{b.body}</p>
                </div>
                {canWriteContent && (
                  <button
                    type="button"
                    onClick={() =>
                      void adminService
                        .saveBanner(actor, { ...b, is_active: !b.is_active })
                        .then(onRefresh)
                    }
                    className="cursor-pointer rounded-full border border-taupe-400 px-3 py-1 font-semibold"
                  >
                    {b.is_active ? 'Disable' : 'Enable'}
                  </button>
                )}
              </div>
            ))}

            {canWriteContent && (
              <form onSubmit={handleSaveBanner} className="grid gap-3 sm:grid-cols-2">
                <input
                  value={bSlug}
                  onChange={(e) => setBSlug(e.target.value)}
                  placeholder="slug (e.g. seasonal-banner)"
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
                />
                <select
                  value={bType}
                  onChange={(e) => setBType(e.target.value)}
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
                >
                  <option value="announcement">Announcement</option>
                  <option value="hero">Hero</option>
                  <option value="promo_banner">Promo Banner</option>
                  <option value="editorial">Editorial</option>
                </select>
                <input
                  value={bEyebrow}
                  onChange={(e) => setBEyebrow(e.target.value)}
                  placeholder="Eyebrow"
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
                />
                <input
                  value={bTitle}
                  onChange={(e) => setBTitle(e.target.value)}
                  placeholder="Title"
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
                />
                <textarea
                  rows={2}
                  value={bBody}
                  onChange={(e) => setBBody(e.target.value)}
                  placeholder="Supporting editorial copy"
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs sm:col-span-2"
                />
                <div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] cursor-pointer rounded-full bg-olive-700 px-5 text-xs font-semibold text-ivory-50"
                  >
                    Save Content Block
                  </button>
                </div>
              </form>
            )}
          </div>
        </PanelCard>

        <PanelCard title="Business, Legal, GST & Gateway Settings" eyebrow="Protected Store Config">
          <div className="mb-4 rounded-md border border-champagne-500 bg-surface-soft p-3 text-xs text-text-secondary">
            <strong>Security Notice:</strong> Razorpay Key Secret, Webhook Secret, Service-Role key,
            and Email API secrets live exclusively in Vercel server Environment Variables—never in
            database settings.
            {serverStatus && (
              <div className="mt-2 flex flex-wrap gap-2">
                <StatusBadge
                  label={`Razorpay Key ID: ${serverStatus.razorpayKeyConfigured ? serverStatus.razorpayKeyIdPrefix : 'Unconfigured'}`}
                  tone={serverStatus.razorpayKeyConfigured ? 'success' : 'accent'}
                />
                <StatusBadge
                  label={`Key Secret: ${serverStatus.razorpaySecretConfigured ? 'Configured' : 'Missing'}`}
                  tone={serverStatus.razorpaySecretConfigured ? 'success' : 'accent'}
                />
                <StatusBadge
                  label={`Webhook Secret: ${serverStatus.razorpayWebhookConfigured ? 'Configured' : 'Missing'}`}
                  tone={serverStatus.razorpayWebhookConfigured ? 'success' : 'accent'}
                />
                <StatusBadge
                  label={`Email (${serverStatus.emailProvider}): ${serverStatus.emailProviderConfigured ? 'Ready' : 'Pending'}`}
                  tone={serverStatus.emailProviderConfigured ? 'success' : 'accent'}
                />
              </div>
            )}
          </div>

          <form onSubmit={handleSaveSettings} className="grid gap-3 text-xs sm:grid-cols-2">
            <label className="grid gap-1 font-medium">
              Brand Display Name
              <input
                value={ws.brand_name}
                onChange={(e) => setWs({ ...ws, brand_name: e.target.value })}
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
              />
            </label>
            <label className="grid gap-1 font-medium">
              Registered Legal Entity Name
              <input
                value={ws.legal_name}
                onChange={(e) => setWs({ ...ws, legal_name: e.target.value })}
                placeholder="Verified legal entity name"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
              />
            </label>
            <label className="grid gap-1 font-medium sm:col-span-2">
              Registered Business Address
              <input
                value={ws.registered_address}
                onChange={(e) => setWs({ ...ws, registered_address: e.target.value })}
                placeholder="Full registered address for tax invoices"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
              />
            </label>
            <label className="grid gap-1 font-medium">
              Registered State / UT (Place of Supply)
              <input
                value={ws.registered_state}
                onChange={(e) => setWs({ ...ws, registered_state: e.target.value })}
                placeholder="e.g. Maharashtra"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
              />
            </label>
            <label className="grid gap-1 font-medium">
              Seller GSTIN (if registered)
              <input
                value={ws.gstin}
                onChange={(e) => setWs({ ...ws, gstin: e.target.value })}
                placeholder="15-character GSTIN"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
              />
            </label>
            <label className="grid gap-1 font-medium">
              Support Email
              <input
                value={ws.support_email}
                onChange={(e) => setWs({ ...ws, support_email: e.target.value })}
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
              />
            </label>
            <label className="grid gap-1 font-medium">
              Support Phone
              <input
                value={ws.support_phone}
                onChange={(e) => setWs({ ...ws, support_phone: e.target.value })}
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
              />
            </label>
            <label className="grid gap-1 font-medium">
              Invoice Number Prefix
              <input
                value={ws.invoice_prefix}
                onChange={(e) => setWs({ ...ws, invoice_prefix: e.target.value })}
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
              />
            </label>
            <label className="grid gap-1 font-medium">
              Invoice Generation Trigger
              <select
                value={ws.invoice_generation_trigger}
                onChange={(e) => setWs({ ...ws, invoice_generation_trigger: e.target.value })}
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
              >
                <option value="on_payment_capture">Auto-issue on Payment Capture</option>
                <option value="manual_or_dispatch">Manual / On Dispatch</option>
              </select>
            </label>
            <label className="grid gap-1 font-medium">
              Razorpay Mode
              <select
                value={ws.razorpay_mode}
                onChange={(e) => setWs({ ...ws, razorpay_mode: e.target.value })}
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
              >
                <option value="unconfigured">Unconfigured (Setup Required)</option>
                <option value="test">Test Mode</option>
                <option value="live">Live Production Mode</option>
              </select>
            </label>
            <label className="grid gap-1 font-medium">
              COD Maximum Order (INR, optional)
              <input
                type="number"
                value={codMaxInr}
                onChange={(e) => setCodMaxInr(e.target.value)}
                placeholder="No limit"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
              />
            </label>
            <label className="grid gap-1 font-medium sm:col-span-2">
              Announcement Text
              <input
                value={ws.announcement_text}
                onChange={(e) => setWs({ ...ws, announcement_text: e.target.value })}
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
              />
            </label>
            <label className="flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={Boolean(ws.cod_enabled)}
                onChange={(e) => setWs({ ...ws, cod_enabled: e.target.checked })}
              />
              Enable Cash on Delivery (COD)
            </label>
            <label className="flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={Boolean(ws.gst_configured)}
                onChange={(e) => setWs({ ...ws, gst_configured: e.target.checked })}
              />
              Mark Business & GST Details Legal-Approved
            </label>
            {canWriteSettings && (
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] cursor-pointer rounded-full bg-olive-700 px-5 text-xs font-semibold text-ivory-50"
                >
                  Save Business & Website Settings
                </button>
              </div>
            )}
          </form>
        </PanelCard>
      </div>
    );
  }

  if (section === 'staff') {
    return (
      <PanelCard title="Staff & Role Permissions" eyebrow="Admin Access Control">
        <div className="mb-4 rounded-md border border-border-subtle bg-surface-soft p-3 text-xs text-text-secondary">
          Create new staff logins via Supabase Authentication Dashboard (or Admin API), add their
          Auth UUID to <code>public.users</code>, and manage roles, activation, and session
          revocation here.
        </div>
        {staff.length === 0 ? (
          <EmptyState title="No staff profiles loaded" />
        ) : (
          <div className="grid gap-3">
            {staff.map((member) => (
              <div
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded border border-border-subtle bg-surface-page p-3 text-xs"
              >
                <div>
                  <strong>{member.full_name}</strong> ({member.email})
                  <p className="text-text-secondary">
                    Role: {member.role} · Session v{member.token_version}
                  </p>
                </div>
                {canWriteStaff && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Role for ${member.email}`}
                      value={member.role}
                      disabled={member.id === actor.id || busy}
                      onChange={(e) => void handleStaffPatch(member, { role: e.target.value })}
                      className="rounded border border-sand-300 bg-surface-card px-2 py-1"
                    >
                      {STAFF_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleStaffPatch(member, { revokeSessions: true })}
                      className="cursor-pointer rounded-full border border-taupe-400 px-3 py-1 font-semibold"
                    >
                      Revoke Sessions
                    </button>
                    {member.id !== actor.id && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handleStaffPatch(member, { is_active: !member.is_active })
                        }
                        className="cursor-pointer rounded-full border border-error px-3 py-1 font-semibold text-error"
                      >
                        {member.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </PanelCard>
    );
  }

  return (
    <div className="grid gap-6">
      <PanelCard title="Admin Notifications" eyebrow="System Alerts">
        {notifications.length === 0 ? (
          <EmptyState title="No notifications" />
        ) : (
          <div className="grid gap-2 text-xs">
            {notifications.map((n) => (
              <div
                key={n.id}
                className="flex items-center justify-between gap-3 rounded border border-border-subtle bg-surface-page p-3"
              >
                <div>
                  <strong>{n.title}</strong> — {n.message}
                </div>
                <StatusBadge label={n.is_read ? 'Read' : 'Unread'} />
              </div>
            ))}
          </div>
        )}
      </PanelCard>

      <PanelCard title="Immutable Activity Logs" eyebrow="Audit History">
        {activityLogs.length === 0 ? (
          <EmptyState title="No activity logged yet" />
        ) : (
          <div className="grid gap-2 text-xs">
            {activityLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap justify-between gap-2 rounded border border-border-subtle bg-surface-page px-3 py-2"
              >
                <span>
                  <strong>{log.action}</strong> on {log.entity_type} ({log.entity_id})
                </span>
                <span className="text-text-secondary">
                  {log.actor_email} ({log.actor_role})
                </span>
              </div>
            ))}
          </div>
        )}
      </PanelCard>
    </div>
  );
}
