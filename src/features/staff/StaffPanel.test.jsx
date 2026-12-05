import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasPermission } from '../../lib/rbac';
import { adminService } from '../../services/adminService';
import { StaffPanelApp } from './StaffPanel';

describe('ELORIA Phase 4 Staff Panel & RBAC Enforcement', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces allowed and denied permissions across every staff role', () => {
    const orderManager = { role: 'order_manager', isActive: true };
    expect(hasPermission(orderManager, 'orders:write')).toBe(true);
    expect(hasPermission(orderManager, 'catalogue:write')).toBe(false);
    expect(hasPermission(orderManager, 'staff:write')).toBe(false);

    const inventoryManager = { role: 'inventory_manager', isActive: true };
    expect(hasPermission(inventoryManager, 'inventory:write')).toBe(true);
    expect(hasPermission(inventoryManager, 'orders:write')).toBe(false);
    expect(hasPermission(inventoryManager, 'tax:write')).toBe(false);

    const support = { role: 'customer_support', isActive: true };
    expect(hasPermission(support, 'reviews:moderate')).toBe(true);
    expect(hasPermission(support, 'customers:write')).toBe(true);
    expect(hasPermission(support, 'pricing:write')).toBe(false);
  });

  it('renders only role-permitted navigation tabs for order_manager', async () => {
    vi.spyOn(adminService, 'assertSessionActive').mockResolvedValue({ is_active: true });
    vi.spyOn(adminService, 'getDashboardStats').mockResolvedValue({
      activeProducts: 2,
      totalProducts: 2,
      lowStockCount: 0,
      totalOrders: 1,
      pendingOrders: 1,
      orderVolumeMinor: 5000000,
      recentNotifications: [],
      recentActivity: [],
    });
    vi.spyOn(adminService, 'listOrders').mockResolvedValue([]);

    render(
      <StaffPanelApp
        initialActor={{
          id: 'staff-1',
          email: 'orders@eloria.test',
          fullName: 'Order Desk',
          role: 'order_manager',
          isActive: true,
          tokenVersion: 1,
          permissions: [
            'dashboard:read',
            'orders:read',
            'orders:write',
            'customers:read',
            'invoices:read',
          ],
        }}
      />,
    );

    expect(
      await screen.findByRole('button', { name: 'Orders & Support Desk' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Catalogue Desk' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Inventory & Pricing Desk' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Review Moderation' })).not.toBeInTheDocument();
  });

  it('allows customer_support to moderate reviews and logs out on revoked session', async () => {
    const user = userEvent.setup();
    const assertSpy = vi
      .spyOn(adminService, 'assertSessionActive')
      .mockResolvedValue({ is_active: true });
    vi.spyOn(adminService, 'getDashboardStats').mockResolvedValue({
      activeProducts: 1,
      totalProducts: 1,
      lowStockCount: 0,
      totalOrders: 0,
      pendingOrders: 0,
      orderVolumeMinor: 0,
      recentNotifications: [],
      recentActivity: [],
    });
    vi.spyOn(adminService, 'listOrders').mockResolvedValue([]);
    vi.spyOn(adminService, 'listCustomers').mockResolvedValue([]);
    vi.spyOn(adminService, 'listSupportNotes').mockResolvedValue([]);
    vi.spyOn(adminService, 'listReviews').mockResolvedValue([
      {
        id: 'rev-1',
        title: 'Lovely sparkle',
        body: 'Great craftsmanship.',
        rating: 5,
        author_name: 'Priya',
        moderation_status: 'pending',
        is_verified_purchase: true,
        product: { title: 'Solitaire Ring' },
      },
    ]);
    const moderateSpy = vi.spyOn(adminService, 'moderateReview').mockResolvedValue({
      id: 'rev-1',
      moderation_status: 'approved',
    });

    render(
      <StaffPanelApp
        initialActor={{
          id: 'staff-2',
          email: 'support@eloria.test',
          fullName: 'Support Lead',
          role: 'customer_support',
          isActive: true,
          tokenVersion: 1,
          permissions: [
            'dashboard:read',
            'orders:read',
            'customers:read',
            'customers:write',
            'reviews:read',
            'reviews:moderate',
            'invoices:read',
          ],
        }}
      />,
    );

    await user.click(await screen.findByRole('button', { name: 'Review Moderation' }));
    expect(await screen.findByText(/Lovely sparkle/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => {
      expect(moderateSpy).toHaveBeenCalledWith(expect.any(Object), 'rev-1', 'approved');
    });

    // Simulate session revocation (token_version mismatch) on refresh
    assertSpy.mockRejectedValueOnce(
      new Error('Your staff session has been revoked or deactivated. Please sign in again.'),
    );
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: /admin & staff sign in/i }),
    ).toBeInTheDocument();
  });
});
