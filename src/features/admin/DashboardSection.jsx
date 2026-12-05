import { EmptyState, PanelCard, StatCard, StatusBadge } from '../../components/AdminUI';
import { formatINR } from '../../lib/money';
import { adminService } from '../../services/adminService';

export function DashboardSection({ stats, onRefresh, onNavigate }) {
  if (!stats) {
    return <EmptyState title="No dashboard metrics loaded" />;
  }

  const handleMarkRead = async (id) => {
    await adminService.markNotificationRead(id);
    await onRefresh();
  };

  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4">
        <StatCard
          label="Active Products"
          value={stats.activeProducts}
          hint={`${stats.totalProducts} total catalogue pieces`}
        />
        <StatCard
          label="Low Stock Alerts"
          value={stats.lowStockCount}
          tone={stats.lowStockCount > 0 ? 'error' : 'success'}
          hint="Variants at or below threshold"
        />
        <StatCard
          label="Pending Orders"
          value={stats.pendingOrders}
          hint={`${stats.totalOrders} total recorded orders`}
        />
        <StatCard
          label="Order Volume (INR)"
          value={formatINR(stats.orderVolumeMinor)}
          hint="Live payment gateway gated until Phase 5"
        />
      </div>

      <div className="rounded-lg border border-champagne-500 bg-surface-soft p-4 text-xs text-text-secondary">
        <strong>Phase 1 Scope Notice:</strong> Customer storefront, standalone staff portal, and
        live payment gateways are intentionally deferred. GST rates and shipping policies remain
        unconfigured by default until confirmed.
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <PanelCard
          title="Notifications"
          eyebrow="Alerts"
          actions={
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="cursor-pointer text-xs font-semibold text-olive-700 underline"
            >
              View All
            </button>
          }
        >
          {stats.recentNotifications.length === 0 ? (
            <EmptyState
              title="No notifications"
              description="Low stock alerts and new order notices appear here automatically."
            />
          ) : (
            <div className="grid gap-2">
              {stats.recentNotifications.map((n) => (
                <div
                  key={n.id}
                  className="flex items-start justify-between gap-3 rounded border border-border-subtle bg-surface-page p-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <strong>{n.title}</strong>
                      <StatusBadge
                        label={n.is_read ? 'Read' : 'Unread'}
                        tone={n.is_read ? 'neutral' : 'accent'}
                      />
                    </div>
                    <p className="mt-1 text-text-secondary">{n.message}</p>
                  </div>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => void handleMarkRead(n.id)}
                      className="cursor-pointer text-xs font-semibold text-olive-700 underline"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </PanelCard>

        <PanelCard
          title="Recent Activity"
          eyebrow="Audit Trail"
          actions={
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="cursor-pointer text-xs font-semibold text-olive-700 underline"
            >
              Full Log
            </button>
          }
        >
          {stats.recentActivity.length === 0 ? (
            <EmptyState
              title="No activity logged yet"
              description="Sensitive admin mutations record immutable audit entries here."
            />
          ) : (
            <div className="grid gap-2">
              {stats.recentActivity.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap justify-between gap-2 rounded border border-border-subtle bg-surface-page px-3 py-2 text-xs"
                >
                  <span>
                    <strong>{log.action}</strong> ({log.entity_type})
                  </span>
                  <span className="text-text-secondary">{log.actor_email}</span>
                </div>
              ))}
            </div>
          )}
        </PanelCard>
      </div>
    </div>
  );
}
