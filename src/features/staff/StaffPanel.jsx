import { useCallback, useEffect, useState } from 'react';
import { FeedbackBanner } from '../../components/AdminUI';
import { hasPermission } from '../../lib/rbac';
import { getSupabaseClient } from '../../lib/supabase';
import { adminService, authService } from '../../services/adminService';
import { CatalogueSection } from '../admin/CatalogueSection';
import { DashboardSection } from '../admin/DashboardSection';
import { InventoryPricingSection } from '../admin/InventoryPricingSection';
import { OrdersCustomersSection } from '../admin/OrdersCustomersSection';
import { PaymentsRefundsSection } from '../admin/PaymentsRefundsSection';
import { ReviewsModerationCard } from '../admin/ReviewsModerationCard';
import { AdminLogin } from '../auth/AdminLogin';

export function StaffPanelApp({ initialActor = null }) {
  const [actor, setActor] = useState(initialActor);
  const [checkingAuth, setCheckingAuth] = useState(!initialActor);
  const [activeNav, setActiveNav] = useState('dashboard');
  const [loadingData, setLoadingData] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [stats, setStats] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [collections, setCollections] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [movements, setMovements] = useState([]);
  const [orders, setOrders] = useState([]);
  const [payments, setPayments] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [supportNotes, setSupportNotes] = useState([]);
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    if (initialActor) return;
    const supabase = getSupabaseClient();
    if (!supabase) {
      setCheckingAuth(false);
      return;
    }

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (data.session?.user) {
          return authService.loadActorContext(data.session.user.id).then(setActor);
        }
        return null;
      })
      .catch(() => setActor(null))
      .finally(() => setCheckingAuth(false));
  }, [initialActor]);

  const loadStaffWorkspace = useCallback(async () => {
    if (!actor) return;
    setLoadingData(true);
    try {
      await adminService.assertSessionActive(actor);

      const tasks = [];
      if (hasPermission(actor, 'dashboard:read')) {
        tasks.push(adminService.getDashboardStats().then(setStats));
      }
      if (hasPermission(actor, 'catalogue:read')) {
        tasks.push(adminService.listProducts().then(setProducts));
        tasks.push(adminService.listCategories().then(setCategories));
        tasks.push(adminService.listCollections().then(setCollections));
      }
      if (hasPermission(actor, 'suppliers:read')) {
        tasks.push(adminService.listSuppliers().then(setSuppliers));
      }
      if (hasPermission(actor, 'inventory:read')) {
        tasks.push(adminService.listInventoryMovements().then(setMovements));
      }
      if (hasPermission(actor, 'orders:read')) {
        tasks.push(adminService.listOrders().then(setOrders));
      }
      if (hasPermission(actor, 'payments:read')) {
        tasks.push(adminService.listPayments().then(setPayments));
      }
      if (hasPermission(actor, 'customers:read')) {
        tasks.push(adminService.listCustomers().then(setCustomers));
        tasks.push(adminService.listSupportNotes().then(setSupportNotes));
      }
      if (hasPermission(actor, 'reviews:read')) {
        tasks.push(adminService.listReviews().then(setReviews));
      }
      await Promise.all(tasks);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load staff operations.';
      if (msg.includes('revoked') || msg.includes('deactivated')) {
        setActor(null);
      }
      setFeedback({ type: 'error', text: msg });
    } finally {
      setLoadingData(false);
    }
  }, [actor]);

  useEffect(() => {
    void loadStaffWorkspace();
  }, [loadStaffWorkspace]);

  if (checkingAuth) {
    return (
      <p role="status" className="p-12 text-center text-sm text-text-secondary">
        Verifying ELORIA staff session...
      </p>
    );
  }

  if (!actor) {
    return <AdminLogin onSignedIn={setActor} />;
  }

  const navItems = [
    { id: 'dashboard', label: 'Staff Overview', visible: hasPermission(actor, 'dashboard:read') },
    {
      id: 'catalogue',
      label: 'Catalogue Desk',
      visible: hasPermission(actor, 'catalogue:read'),
    },
    {
      id: 'inventory',
      label: 'Inventory & Pricing Desk',
      visible: hasPermission(actor, 'inventory:read'),
    },
    {
      id: 'orders',
      label: 'Orders & Support Desk',
      visible: hasPermission(actor, 'orders:read') || hasPermission(actor, 'customers:read'),
    },
    {
      id: 'payments',
      label: 'Payments Desk',
      visible: hasPermission(actor, 'payments:read'),
    },
    {
      id: 'reviews',
      label: 'Review Moderation',
      visible: hasPermission(actor, 'reviews:read'),
    },
  ].filter((n) => n.visible);

  return (
    <div className="min-h-screen bg-surface-page text-text-primary">
      <header className="sticky top-0 z-20 border-b border-border-subtle bg-surface-page">
        <div className="bg-olive-700 px-4 py-1.5 text-center text-[11px] tracking-wider text-ivory-50">
          ELORIA Staff Operations Portal — Role-Scoped Access ({actor.role.replace('_', ' ')})
        </div>
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-8">
          <div className="flex items-baseline gap-3">
            <span className="font-display text-2xl tracking-[0.18em]">ELORIA</span>
            <span className="eyebrow">Staff Portal</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="hidden text-text-secondary sm:inline">
              {actor.fullName} ({actor.email})
            </span>
            <button
              type="button"
              onClick={() => void loadStaffWorkspace()}
              className="cursor-pointer rounded-full border border-taupe-400 px-3 py-1.5 font-semibold hover:bg-surface-soft"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => void authService.signOut(actor).then(() => setActor(null))}
              className="cursor-pointer rounded-full bg-brown-800 px-4 py-1.5 font-semibold text-ivory-50 hover:bg-olive-800"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1380px] gap-6 px-4 py-8 sm:px-8 lg:grid-cols-[230px_1fr]">
        <nav aria-label="Staff navigation" className="flex flex-row flex-wrap gap-2 lg:flex-col">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={activeNav === item.id ? 'page' : undefined}
              onClick={() => setActiveNav(item.id)}
              className={`cursor-pointer rounded-lg px-4 py-2.5 text-left text-xs font-semibold transition-colors ${
                activeNav === item.id
                  ? 'bg-olive-700 text-ivory-50'
                  : 'border border-border-subtle bg-surface-card text-text-primary hover:bg-surface-soft'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <main className="grid content-start gap-6">
          <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

          {loadingData ? (
            <p role="status" className="py-12 text-sm text-text-secondary">
              Loading ELORIA staff workspace...
            </p>
          ) : (
            <>
              {activeNav === 'dashboard' && (
                <DashboardSection
                  stats={stats}
                  onRefresh={loadStaffWorkspace}
                  onNavigate={setActiveNav}
                />
              )}
              {activeNav === 'catalogue' && (
                <CatalogueSection
                  actor={actor}
                  products={products}
                  categories={categories}
                  collections={collections}
                  suppliers={suppliers}
                  onRefresh={loadStaffWorkspace}
                  onFeedback={(type, text) => setFeedback({ type, text })}
                />
              )}
              {activeNav === 'inventory' && (
                <InventoryPricingSection
                  actor={actor}
                  products={products}
                  suppliers={suppliers}
                  movements={movements}
                  onRefresh={loadStaffWorkspace}
                  onFeedback={(type, text) => setFeedback({ type, text })}
                />
              )}
              {activeNav === 'orders' && (
                <OrdersCustomersSection
                  actor={actor}
                  orders={orders}
                  customers={customers}
                  supportNotes={supportNotes}
                  onRefresh={loadStaffWorkspace}
                  onFeedback={(type, text) => setFeedback({ type, text })}
                />
              )}
              {activeNav === 'payments' && (
                <PaymentsRefundsSection
                  actor={actor}
                  payments={payments}
                  orders={orders}
                  webhookEvents={[]}
                  onRefresh={loadStaffWorkspace}
                  onFeedback={(type, text) => setFeedback({ type, text })}
                />
              )}
              {activeNav === 'reviews' && (
                <ReviewsModerationCard
                  actor={actor}
                  reviews={reviews}
                  onRefresh={loadStaffWorkspace}
                  onFeedback={(type, text) => setFeedback({ type, text })}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
