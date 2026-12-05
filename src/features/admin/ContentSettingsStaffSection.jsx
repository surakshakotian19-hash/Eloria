import { useState } from 'react';
import { EmptyState, PanelCard, StatusBadge } from '../../components/AdminUI';
import { hasPermission, STAFF_ROLES } from '../../lib/rbac';
import { validateSlug } from '../../lib/validators';
import { adminService } from '../../services/adminService';

export function ContentSettingsStaffSection({
  actor,
  section,
  banners,
  websiteSettings,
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

  // Website settings state
  const [ws, setWs] = useState(
    websiteSettings ?? {
      brand_name: 'ELORIA',
      tagline: '',
      support_email: '',
      support_phone: '',
      currency_code: 'INR',
      primary_logo_url: '',
      announcement_text: '',
      maintenance_mode: false,
    },
  );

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
    setBusy(true);
    try {
      await adminService.updateWebsiteSettings(actor, ws);
      onFeedback('success', 'Website settings updated.');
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

        <PanelCard title="Website Settings" eyebrow="Store Configuration">
          <form onSubmit={handleSaveSettings} className="grid gap-3 sm:grid-cols-2 text-xs">
            <label className="grid gap-1 font-medium">
              Brand Name
              <input
                value={ws.brand_name}
                onChange={(e) => setWs({ ...ws, brand_name: e.target.value })}
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
              />
            </label>
            <label className="grid gap-1 font-medium">
              Tagline
              <input
                value={ws.tagline}
                onChange={(e) => setWs({ ...ws, tagline: e.target.value })}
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
            <label className="grid gap-1 font-medium sm:col-span-2">
              Announcement Text
              <input
                value={ws.announcement_text}
                onChange={(e) => setWs({ ...ws, announcement_text: e.target.value })}
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
              />
            </label>
            {canWriteSettings && (
              <div>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] cursor-pointer rounded-full bg-olive-700 px-5 text-xs font-semibold text-ivory-50"
                >
                  Save Website Settings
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
