import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { FeedbackBanner } from './components/AdminUI';
import { StorefrontProvider } from './context/StorefrontContext';
import { CatalogueSection } from './features/admin/CatalogueSection';
import { ContentSettingsStaffSection } from './features/admin/ContentSettingsStaffSection';
import { DashboardSection } from './features/admin/DashboardSection';
import { InventoryPricingSection } from './features/admin/InventoryPricingSection';
import { OrdersCustomersSection } from './features/admin/OrdersCustomersSection';
import { PaymentsRefundsSection } from './features/admin/PaymentsRefundsSection';
import { ReviewsModerationCard } from './features/admin/ReviewsModerationCard';
import { TaxShippingSection } from './features/admin/TaxShippingSection';
import { AdminLogin } from './features/auth/AdminLogin';
import { StorefrontLayout } from './features/storefront/components/StorefrontLayout';
import { AccountPage } from './features/storefront/pages/AccountPage';
import {
  CustomerLoginPage,
  CustomerRegisterPage,
  ForgotPasswordPage,
  ResetPasswordPage,
} from './features/storefront/pages/AuthPages';
import { CartPage } from './features/storefront/pages/CartPage';
import { CheckoutPage } from './features/storefront/pages/CheckoutPage';
import { CollectionsPage } from './features/storefront/pages/CollectionsPage';
import { HomePage } from './features/storefront/pages/HomePage';
import { InfoPage } from './features/storefront/pages/InfoPages';
import { ProductDetailPage } from './features/storefront/pages/ProductDetailPage';
import { ShopPage } from './features/storefront/pages/ShopPage';
import { WishlistPage } from './features/storefront/pages/WishlistPage';
import { hasPermission } from './lib/rbac';
import { getSupabaseClient } from './lib/supabase';
import { adminService, authService } from './services/adminService';

const StaffPanelApp = lazy(() =>
  import('./features/staff/StaffPanel').then((m) => ({ default: m.StaffPanelApp })),
);

export function AdminPanelApp() {
  const [actor, setActor] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeNav, setActiveNav] = useState('dashboard');
  const [loadingData, setLoadingData] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [stats, setStats] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [collections, setCollections] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [movements, setMovements] = useState([]);
  const [taxConfigs, setTaxConfigs] = useState([]);
  const [shippingSettings, setShippingSettings] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [orders, setOrders] = useState([]);
  const [payments, setPayments] = useState([]);
  const [webhookEvents, setWebhookEvents] = useState([]);
  const [serverStatus, setServerStatus] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [supportNotes, setSupportNotes] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [banners, setBanners] = useState([]);
  const [websiteSettings, setWebsiteSettings] = useState(null);
  const [staff, setStaff] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);

  useEffect(() => {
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
  }, []);

  const loadAdminData = useCallback(async () => {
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
      if (hasPermission(actor, 'tax:read')) {
        tasks.push(adminService.listTaxConfigs().then(setTaxConfigs));
      }
      if (hasPermission(actor, 'shipping:read')) {
        tasks.push(adminService.listShippingSettings().then(setShippingSettings));
      }
      if (hasPermission(actor, 'coupons:read')) {
        tasks.push(adminService.listCoupons().then(setCoupons));
      }
      if (hasPermission(actor, 'orders:read')) {
        tasks.push(adminService.listOrders().then(setOrders));
      }
      if (hasPermission(actor, 'payments:read')) {
        tasks.push(adminService.listPayments().then(setPayments));
      }
      if (hasPermission(actor, 'payments:reconcile') || hasPermission(actor, 'audit:read')) {
        tasks.push(adminService.listWebhookEvents().then(setWebhookEvents));
      }
      if (hasPermission(actor, 'customers:read')) {
        tasks.push(adminService.listCustomers().then(setCustomers));
        tasks.push(adminService.listSupportNotes().then(setSupportNotes));
      }
      if (hasPermission(actor, 'reviews:read')) {
        tasks.push(adminService.listReviews().then(setReviews));
      }
      if (hasPermission(actor, 'content:read')) {
        tasks.push(adminService.listBanners().then(setBanners));
      }
      if (hasPermission(actor, 'settings:write')) {
        tasks.push(adminService.getWebsiteSettings().then(setWebsiteSettings));
        tasks.push(
          adminService
            .getServerBusinessStatus()
            .then(setServerStatus)
            .catch(() => null),
        );
      }
      if (hasPermission(actor, 'staff:read')) {
        tasks.push(adminService.listStaff().then(setStaff));
      }
      tasks.push(adminService.listNotifications().then(setNotifications));
      tasks.push(adminService.listActivityLogs().then(setActivityLogs));

      await Promise.all(tasks);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load admin operations data.';
      if (msg.includes('revoked') || msg.includes('deactivated')) {
        setActor(null);
      }
      setFeedback({ type: 'error', text: msg });
    } finally {
      setLoadingData(false);
    }
  }, [actor]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  if (checkingAuth) {
    return (
      <p role="status" className="p-12 text-center text-sm text-text-secondary">
        Verifying ELORIA admin session...
      </p>
    );
  }

  if (!actor) {
    return <AdminLogin onSignedIn={setActor} />;
  }

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', visible: hasPermission(actor, 'dashboard:read') },
    {
      id: 'catalogue',
      label: 'Catalogue & Suppliers',
      visible: hasPermission(actor, 'catalogue:read'),
    },
    {
      id: 'inventory',
      label: 'Inventory & Pricing',
      visible: hasPermission(actor, 'inventory:read'),
    },
    {
      id: 'tax-shipping',
      label: 'GST, Shipping & Coupons',
      visible:
        hasPermission(actor, 'tax:read') ||
        hasPermission(actor, 'shipping:read') ||
        hasPermission(actor, 'coupons:read'),
    },
    {
      id: 'orders',
      label: 'Orders & Customers',
      visible: hasPermission(actor, 'orders:read') || hasPermission(actor, 'customers:read'),
    },
    {
      id: 'payments',
      label: 'Payments & Refunds',
      visible: hasPermission(actor, 'payments:read'),
    },
    {
      id: 'reviews',
      label: 'Review Moderation',
      visible: hasPermission(actor, 'reviews:read'),
    },
    {
      id: 'content',
      label: 'Banners & Website',
      visible: hasPermission(actor, 'content:read') || hasPermission(actor, 'settings:write'),
    },
    { id: 'staff', label: 'Staff & Roles', visible: hasPermission(actor, 'staff:read') },
    { id: 'notifications', label: 'Notifications & Logs', visible: true },
  ].filter((n) => n.visible);

  return (
    <div className="min-h-screen bg-surface-page text-text-primary">
      <header className="sticky top-0 z-20 border-b border-border-subtle bg-surface-page">
        <div className="bg-olive-700 px-4 py-1.5 text-center text-[11px] tracking-wider text-ivory-50">
          ELORIA Admin Operations — Governance & Store Management
        </div>
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-8">
          <div className="flex items-baseline gap-3">
            <span className="font-display text-2xl tracking-[0.18em]">ELORIA</span>
            <span className="eyebrow">{actor.role.replace('_', ' ')}</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="hidden text-text-secondary sm:inline">{actor.email}</span>
            <button
              type="button"
              onClick={() => void loadAdminData()}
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

      <div className="mx-auto grid max-w-[1380px] gap-6 px-4 py-8 sm:px-8 lg:grid-cols-[240px_1fr]">
        <nav aria-label="Admin navigation" className="flex flex-row flex-wrap gap-2 lg:flex-col">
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
              Loading ELORIA data from Supabase...
            </p>
          ) : (
            <>
              {activeNav === 'dashboard' && (
                <DashboardSection
                  stats={stats}
                  onRefresh={loadAdminData}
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
                  taxConfigs={taxConfigs}
                  onRefresh={loadAdminData}
                  onFeedback={(type, text) => setFeedback({ type, text })}
                />
              )}
              {activeNav === 'inventory' && (
                <InventoryPricingSection
                  actor={actor}
                  products={products}
                  suppliers={suppliers}
                  movements={movements}
                  onRefresh={loadAdminData}
                  onFeedback={(type, text) => setFeedback({ type, text })}
                />
              )}
              {activeNav === 'tax-shipping' && (
                <TaxShippingSection
                  actor={actor}
                  taxConfigs={taxConfigs}
                  shippingSettings={shippingSettings}
                  coupons={coupons}
                  onRefresh={loadAdminData}
                  onFeedback={(type, text) => setFeedback({ type, text })}
                />
              )}
              {activeNav === 'orders' && (
                <OrdersCustomersSection
                  actor={actor}
                  orders={orders}
                  customers={customers}
                  supportNotes={supportNotes}
                  onRefresh={loadAdminData}
                  onFeedback={(type, text) => setFeedback({ type, text })}
                />
              )}
              {activeNav === 'payments' && (
                <PaymentsRefundsSection
                  actor={actor}
                  payments={payments}
                  orders={orders}
                  webhookEvents={webhookEvents}
                  onRefresh={loadAdminData}
                  onFeedback={(type, text) => setFeedback({ type, text })}
                />
              )}
              {activeNav === 'reviews' && (
                <ReviewsModerationCard
                  actor={actor}
                  reviews={reviews}
                  onRefresh={loadAdminData}
                  onFeedback={(type, text) => setFeedback({ type, text })}
                />
              )}
              {(activeNav === 'content' ||
                activeNav === 'staff' ||
                activeNav === 'notifications') && (
                <ContentSettingsStaffSection
                  actor={actor}
                  section={activeNav}
                  banners={banners}
                  websiteSettings={websiteSettings}
                  serverStatus={serverStatus}
                  staff={staff}
                  notifications={notifications}
                  activityLogs={activityLogs}
                  onRefresh={loadAdminData}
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

function StorefrontRoutes() {
  return (
    <StorefrontProvider>
      <StorefrontLayout>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/shop" element={<ShopPage />} />
          <Route path="/search" element={<ShopPage />} />
          <Route path="/collections" element={<CollectionsPage />} />
          <Route path="/collections/:slug" element={<ShopPage />} />
          <Route path="/category/:slug" element={<ShopPage />} />
          <Route path="/category/:slug/:subcategorySlug" element={<ShopPage />} />
          <Route path="/product/:slug" element={<ProductDetailPage />} />
          <Route path="/wishlist" element={<WishlistPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/login" element={<CustomerLoginPage />} />
          <Route path="/register" element={<CustomerRegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/account" element={<AccountPage section="overview" />} />
          <Route path="/account/profile" element={<AccountPage section="profile" />} />
          <Route path="/account/addresses" element={<AccountPage section="addresses" />} />
          <Route path="/account/orders" element={<AccountPage section="orders" />} />
          <Route path="/account/orders/:orderId" element={<AccountPage section="order-detail" />} />
          <Route path="/about" element={<InfoPage pageKey="about" />} />
          <Route path="/contact" element={<InfoPage pageKey="contact" />} />
          <Route path="/faq" element={<InfoPage pageKey="faq" />} />
          <Route path="/privacy-policy" element={<InfoPage pageKey="privacy" />} />
          <Route path="/terms-and-conditions" element={<InfoPage pageKey="terms" />} />
          <Route path="/shipping-policy" element={<InfoPage pageKey="shipping" />} />
          <Route path="/return-policy" element={<InfoPage pageKey="returns" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </StorefrontLayout>
    </StorefrontProvider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <p role="status" className="p-12 text-center text-sm text-text-secondary">
            Loading ELORIA...
          </p>
        }
      >
        <Routes>
          <Route path="/admin/*" element={<AdminPanelApp />} />
          <Route path="/staff/*" element={<StaffPanelApp />} />
          <Route path="/*" element={<StorefrontRoutes />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
