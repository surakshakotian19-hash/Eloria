import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminPanelApp } from './App';
import { DashboardSection } from './features/admin/DashboardSection';
import { OrdersCustomersSection } from './features/admin/OrdersCustomersSection';
import { PaymentsRefundsSection } from './features/admin/PaymentsRefundsSection';
import { TaxShippingSection } from './features/admin/TaxShippingSection';
import { AdminLogin } from './features/auth/AdminLogin';
import { adminService } from './services/adminService';

describe('ELORIA Admin Panel UI (JavaScript + React + Tailwind)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('renders AdminLogin with setup notice when Supabase env vars are unconfigured', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');

    const user = userEvent.setup();
    render(<AdminLogin onSignedIn={vi.fn()} />);

    expect(screen.getByText('ELORIA')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: /admin & staff sign in/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Supabase setup pending:/i)).toBeInTheDocument();

    const signInBtn = screen.getByRole('button', { name: /sign in/i });
    expect(signInBtn).toBeDisabled();
    await user.type(screen.getByLabelText(/staff email/i), 'owner@eloria.test');
    expect(screen.getByLabelText(/staff email/i)).toHaveValue('owner@eloria.test');
  });

  it('enables AdminLogin submit and validates short password when Supabase env vars are configured', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test_key');

    const user = userEvent.setup();
    render(<AdminPanelApp />);

    const signInBtn = await screen.findByRole('button', { name: /sign in/i });
    expect(signInBtn).toBeEnabled();

    await user.type(screen.getByLabelText(/staff email/i), 'owner@eloria.test');
    await user.type(screen.getByLabelText(/password/i), 'short');
    await user.click(signInBtn);

    expect(screen.getByRole('alert')).toHaveTextContent(/at least 8 characters/i);
  });

  it('renders DashboardSection business stats, notifications, and recent activity', () => {
    render(
      <DashboardSection
        stats={{
          activeProducts: 4,
          totalProducts: 5,
          lowStockCount: 1,
          totalOrders: 2,
          pendingOrders: 1,
          orderVolumeMinor: 12650000,
          recentNotifications: [
            {
              id: 'n1',
              title: 'Low stock alert',
              message: 'SKU ELR-001 has 1 left',
              is_read: false,
            },
          ],
          recentActivity: [
            {
              id: 'a1',
              action: 'product.created',
              entity_type: 'product',
              actor_email: 'owner@eloria.test',
            },
          ],
        }}
        onRefresh={vi.fn()}
        onNavigate={vi.fn()}
      />,
    );

    expect(screen.getByText('₹1,26,500.00')).toBeInTheDocument();
    expect(screen.getByText('Low stock alert')).toBeInTheDocument();
    expect(screen.getByText('product.created')).toBeInTheDocument();
  });

  it('renders TaxShippingSection with statutory guard and validation', async () => {
    const user = userEvent.setup();
    const onFeedback = vi.fn();

    render(
      <TaxShippingSection
        actor={{
          id: '1',
          role: 'super_admin',
          isActive: true,
          permissions: [
            'tax:read',
            'tax:write',
            'shipping:read',
            'shipping:write',
            'coupons:read',
            'coupons:write',
          ],
        }}
        taxConfigs={[]}
        shippingSettings={[]}
        coupons={[]}
        onRefresh={vi.fn()}
        onFeedback={onFeedback}
      />,
    );

    expect(screen.getByText(/No default GST rates are pre-seeded/i)).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('Rule Name'), 'Diamond Jewellery');
    await user.clear(screen.getByLabelText(/Total GST/i));
    await user.type(screen.getByLabelText(/Total GST/i), '3');
    await user.click(screen.getByRole('button', { name: /save tax rule/i }));

    expect(onFeedback).toHaveBeenCalledWith('error', expect.stringMatching(/CGST \+ SGST/));
  });

  it('renders PaymentsRefundsSection with search, status filtering, and refund validation', async () => {
    const user = userEvent.setup();
    const onFeedback = vi.fn();

    render(
      <PaymentsRefundsSection
        actor={{
          id: '1',
          role: 'super_admin',
          isActive: true,
          permissions: ['payments:read', 'payments:reconcile', 'refunds:write'],
        }}
        payments={[
          {
            id: 'pa-1',
            attempt_number: 1,
            provider: 'razorpay',
            razorpay_order_id: 'order_rzp_111',
            razorpay_payment_id: 'pay_rzp_222',
            payment_method_detail: 'upi',
            amount_minor: 5150000,
            status: 'paid',
            created_at: '2026-12-07T06:00:00Z',
            confirmed_at: '2026-12-07T06:01:00Z',
            order: {
              id: 'ord-1',
              order_number: 'ELR-261207-ABC123',
              customer_name: 'Ananya Rao',
              customer_email: 'ananya@example.com',
              status: 'confirmed',
              payment_status: 'paid',
              amount_paid_minor: 5150000,
              amount_refunded_minor: 0,
              payment_refunds: [],
            },
          },
        ]}
        orders={[
          {
            id: 'ord-1',
            order_number: 'ELR-261207-ABC123',
            payment_status: 'paid',
            amount_paid_minor: 5150000,
            amount_refunded_minor: 0,
            payment_refunds: [],
          },
        ]}
        webhookEvents={[]}
        onRefresh={vi.fn()}
        onFeedback={onFeedback}
      />,
    );

    expect(screen.getByText('ELR-261207-ABC123')).toBeInTheDocument();
    expect(screen.getByText('₹51,500.00')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /details & refunds/i }));
    await user.click(screen.getByRole('button', { name: /initiate refund/i }));
    expect(onFeedback).toHaveBeenCalledWith('error', expect.stringMatching(/greater than zero/i));

    await user.selectOptions(screen.getByLabelText(/filter payment status/i), 'failed');
    expect(screen.getByText(/No payment transactions found/i)).toBeInTheDocument();
  });

  it('allows order_manager to confirm COD collection directly inside OrdersCustomersSection', async () => {
    const user = userEvent.setup();
    const onFeedback = vi.fn();
    const codSpy = vi
      .spyOn(adminService, 'confirmCodCollection')
      .mockResolvedValue({ reconciled: true });

    render(
      <OrdersCustomersSection
        actor={{
          id: 'staff-1',
          role: 'order_manager',
          isActive: true,
          permissions: ['orders:read', 'orders:write', 'customers:read', 'invoices:read'],
        }}
        orders={[
          {
            id: 'ord-cod-9',
            order_number: 'ELR-COD-009',
            customer_name: 'Riya Patel',
            customer_email: 'riya@example.com',
            status: 'confirmed',
            payment_method: 'cod',
            payment_status: 'cod_pending',
            tax_total_minor: 0,
            shipping_minor: 20000,
            total_minor: 2520000,
            order_items: [],
          },
        ]}
        customers={[]}
        supportNotes={[]}
        onRefresh={vi.fn()}
        onFeedback={onFeedback}
      />,
    );

    const codBtn = screen.getByRole('button', { name: /confirm cod collected/i });
    await user.click(codBtn);

    expect(codSpy).toHaveBeenCalledWith('ord-cod-9', 2520000);
    codSpy.mockRestore();
  });
});
