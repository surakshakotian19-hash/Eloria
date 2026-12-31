import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { StorefrontProvider } from '../../context/StorefrontContext';
import { validateAddressInput, validateReviewInput } from '../../lib/validators';
import {
  computeReviewSummary,
  customerAccountService,
  getVariantAvailableStock,
  storefrontService,
} from '../../services/storefrontService';
import { StorefrontLayout } from './components/StorefrontLayout';
import { CustomerRegisterPage, ResetPasswordPage } from './pages/AuthPages';
import { CheckoutPage } from './pages/CheckoutPage';
import { InfoPage } from './pages/InfoPages';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ShopPage } from './pages/ShopPage';

const SAMPLE_PRODUCT = {
  id: 'prod-1',
  slug: 'solitaire-ring',
  title: '[DEMO SEED] Solitaire Ring',
  subtitle: 'Architectural four-prong ring',
  description: 'Sample diamond ring description.',
  fulfilment_type: 'ready_stock',
  status: 'active',
  is_demo_seed: true,
  care_instructions: 'Store gently.',
  created_at: '2026-12-04T00:00:00Z',
  category: { id: 'cat-1', name: 'Rings', slug: 'rings', parent_id: null },
  collection: {
    id: 'col-1',
    name: 'Signature Solitaires',
    slug: 'signature-solitaires',
    brand_line: 'ELORIA',
  },
  diamond_attributes: [
    {
      diamond_type: 'natural',
      carat_weight: 0.75,
      shape: 'Round',
      cut_grade: 'Ideal',
      color_grade: 'G',
      clarity_grade: 'VS1',
      setting_type: '4-Prong',
    },
  ],
  certificates: [],
  product_images: [],
  reviews: [{ id: 'rev-1', rating: 5, moderation_status: 'approved' }],
  product_variants: [
    {
      id: 'var-1',
      sku: 'ELR-RING-001',
      metal_type: '18K Gold',
      metal_purity: '750',
      metal_color: 'Yellow Gold',
      ring_size: '12',
      mrp_minor: 9000000,
      selling_price_minor: 8100000,
      is_active: true,
      inventory_items: [{ quantity_on_hand: 3, quantity_reserved: 0 }],
    },
    {
      id: 'var-2',
      sku: 'ELR-RING-002',
      metal_type: '18K Gold',
      metal_purity: '750',
      metal_color: 'Rose Gold',
      ring_size: '14',
      mrp_minor: 9000000,
      selling_price_minor: 8500000,
      is_active: true,
      inventory_items: [{ quantity_on_hand: 0, quantity_reserved: 0 }],
    },
  ],
};

describe('ELORIA Phase 2 Customer Storefront', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    localStorage.clear();
  });

  it('computes genuine review summaries, stock availability, and validates customer inputs', () => {
    expect(
      computeReviewSummary([
        { rating: 5, moderation_status: 'approved' },
        { rating: 1, moderation_status: 'pending' },
      ]),
    ).toEqual({ count: 1, average: 5 });

    expect(getVariantAvailableStock(SAMPLE_PRODUCT.product_variants[0], 'ready_stock')).toBe(3);
    expect(getVariantAvailableStock(SAMPLE_PRODUCT.product_variants[1], 'ready_stock')).toBe(0);
    expect(getVariantAvailableStock(SAMPLE_PRODUCT.product_variants[1], 'made_to_order')).toBe(20);

    expect(
      validateAddressInput({
        recipient_name: 'Ananya Rao',
        phone: '9876543210',
        line1: '12 Marine Drive',
        city: 'Mumbai',
        state: 'Maharashtra',
        postal_code: '400001',
      }),
    ).toBeNull();
    expect(validateAddressInput({ recipient_name: 'A' })).toMatch(/Recipient full name/);

    expect(
      validateReviewInput({
        rating: 5,
        title: 'Stunning clarity',
        body: 'Very refined setting and craftsmanship.',
      }),
    ).toBeNull();
    expect(validateReviewInput({ rating: 6, title: 'x', body: 'short' })).toMatch(
      /between 1 and 5/,
    );
  });

  it('renders storefront homepage navigation, hero, categories, and featured products', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');

    vi.spyOn(storefrontService, 'getPublicChrome').mockResolvedValue({
      settings: { announcement_text: 'ELORIA Fine Diamond Jewellery' },
      banners: [
        {
          id: 'b1',
          section_type: 'hero',
          eyebrow: 'EDITORIAL',
          title: 'Quiet Brilliance',
          body: 'Warm fine jewellery.',
          cta_label: 'Shop Now',
          cta_href: '/shop',
        },
      ],
      categories: [{ id: 'cat-1', name: 'Rings', slug: 'rings', parent_id: null }],
      collections: [
        {
          id: 'col-1',
          name: 'Signature Solitaires',
          slug: 'signature-solitaires',
          brand_line: 'ELORIA',
          is_featured: true,
        },
      ],
    });
    vi.spyOn(storefrontService, 'getHomeData').mockResolvedValue({
      settings: null,
      banners: [
        {
          id: 'b1',
          section_type: 'hero',
          eyebrow: 'EDITORIAL',
          title: 'Quiet Brilliance',
          body: 'Warm fine jewellery.',
          cta_label: 'Shop Now',
          cta_href: '/shop',
        },
      ],
      categories: [{ id: 'cat-1', name: 'Rings', slug: 'rings', parent_id: null }],
      collections: [
        {
          id: 'col-1',
          name: 'Signature Solitaires',
          slug: 'signature-solitaires',
          brand_line: 'ELORIA',
          is_featured: true,
        },
      ],
      featuredProducts: [SAMPLE_PRODUCT],
      newArrivals: [SAMPLE_PRODUCT],
    });

    render(<App />);

    expect(
      await screen.findByRole('heading', { level: 1, name: /quiet brilliance/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('[DEMO SEED] Solitaire Ring')).toBeInTheDocument();
    expect(screen.getByText('₹81,000.00')).toBeInTheDocument();
    expect(screen.getByText('10% off')).toBeInTheDocument();
  });

  it('supports catalogue sorting, pagination, and product detail variant + bag flow', async () => {
    const user = userEvent.setup();

    vi.spyOn(storefrontService, 'getPublicChrome').mockResolvedValue({
      settings: null,
      banners: [],
      categories: [{ id: 'cat-1', name: 'Rings', slug: 'rings', parent_id: null }],
      collections: [],
    });
    const querySpy = vi.spyOn(storefrontService, 'queryCatalogue').mockResolvedValue({
      items: [SAMPLE_PRODUCT],
      totalCount: 15,
      page: 1,
      pageSize: 12,
      totalPages: 2,
      facets: {
        shapes: ['Round'],
        metals: ['18K Gold'],
        purities: ['750'],
        colors: ['Yellow Gold'],
        sizes: ['12'],
      },
    });
    vi.spyOn(storefrontService, 'getProductBySlug').mockResolvedValue({
      product: SAMPLE_PRODUCT,
      reviews: [
        {
          id: 'rev-1',
          author_name: 'Aarav',
          rating: 5,
          title: 'Refined',
          body: 'Beautiful ring.',
          moderation_status: 'approved',
          is_verified_purchase: true,
        },
      ],
      relatedProducts: [],
    });
    vi.spyOn(storefrontService, 'getActiveTaxAndShipping').mockResolvedValue({
      taxConfig: null,
      shippingMethod: null,
    });

    render(
      <MemoryRouter initialEntries={['/shop']}>
        <StorefrontProvider>
          <StorefrontLayout>
            <Routes>
              <Route path="/shop" element={<ShopPage />} />
              <Route path="/product/:slug" element={<ProductDetailPage />} />
            </Routes>
          </StorefrontLayout>
        </StorefrontProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('[DEMO SEED] Solitaire Ring')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/sort products/i), 'price_desc');
    await waitFor(() => {
      expect(querySpy).toHaveBeenCalledWith(expect.objectContaining({ sort: 'price_desc' }));
    });

    await user.click(screen.getByRole('link', { name: '[DEMO SEED] Solitaire Ring' }));
    expect(await screen.findByText('Verified Diamond & Metal Specifications')).toBeInTheDocument();

    // Unavailable Rose Gold variant is disabled
    expect(screen.getByRole('button', { name: /Rose Gold.*Unavailable/i })).toBeDisabled();

    // Add to bag updates header bag counter
    await user.click(screen.getByRole('button', { name: /add to bag/i }));
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /shopping bag \(1 items\)/i })).toBeInTheDocument();
    });
  });

  it('validates registration password confirmation mismatch', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <StorefrontProvider>
          <CustomerRegisterPage />
        </StorefrontProvider>
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText(/full name/i), 'Priya Sharma');
    await user.type(screen.getByLabelText(/email address/i), 'priya@example.com');
    await user.type(screen.getByLabelText(/^password/i), 'Password123');
    await user.type(screen.getByLabelText(/confirm password/i), 'Mismatch123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/do not match/i);
  });

  it('validates reset-password confirmation mismatch on /reset-password', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <StorefrontProvider>
          <ResetPasswordPage />
        </StorefrontProvider>
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText(/^new password/i), 'NewSecret123');
    await user.type(screen.getByLabelText(/confirm new password/i), 'OtherSecret123');
    await user.click(screen.getByRole('button', { name: /update password/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/do not match/i);
  });

  it('displays Cash on Delivery option on Checkout when enabled and places COD order', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      'eloria_guest_cart_v1',
      JSON.stringify([
        {
          variantId: 'var-1',
          productId: 'prod-1',
          slug: 'solitaire-ring',
          title: 'Solitaire Ring',
          sku: 'ELR-RING-001',
          variantLabel: 'Yellow Gold',
          unitPriceMinor: 2500000,
          quantity: 1,
        },
      ]),
    );

    vi.spyOn(storefrontService, 'getPublicChrome').mockResolvedValue({
      settings: { brand_name: 'ELORIA', cod_enabled: true, razorpay_mode: 'test' },
      banners: [],
      categories: [],
      collections: [],
    });
    vi.spyOn(storefrontService, 'getActiveTaxAndShipping').mockResolvedValue({
      taxConfig: null,
      shippingMethod: {
        flat_fee_minor: 0,
        free_shipping_threshold_minor: null,
        cod_fee_minor: 20000,
      },
      storeConfig: { cod_enabled: true, cod_max_order_minor: 5000000, razorpay_mode: 'test' },
    });

    vi.spyOn(customerAccountService, 'listAddresses').mockResolvedValue([
      {
        id: 'addr-1',
        label: 'Home',
        recipient_name: 'Ananya Rao',
        phone: '9876543210',
        line1: '12 Marine Drive',
        city: 'Mumbai',
        state: 'Maharashtra',
        postal_code: '400001',
      },
    ]);
    const createOrderSpy = vi
      .spyOn(customerAccountService, 'createPaymentOrder')
      .mockResolvedValue({
        paymentMethod: 'cod',
        orderId: 'ord-cod-1',
        order: {
          id: 'ord-cod-1',
          order_number: 'ELR-COD-001',
          status: 'confirmed',
          payment_status: 'cod_pending',
          total_minor: 2520000,
        },
      });

    // Render with simulated signed-in customer session via mock supabase getSession/getProfile
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test_key');
    const supaMod = await import('../../lib/supabase');
    vi.spyOn(supaMod, 'getSupabaseClient').mockReturnValue({
      auth: {
        getSession: async () => ({ data: { session: { user: { id: 'cust-1' } } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      },
    });
    const authSvc = await import('../../services/storefrontService');
    vi.spyOn(authSvc.customerAuthService, 'getProfile').mockResolvedValue({
      id: 'cust-1',
      email: 'ananya@example.com',
      full_name: 'Ananya Rao',
      role: 'customer',
      is_active: true,
    });
    vi.spyOn(customerAccountService, 'listWishlist').mockResolvedValue([]);
    vi.spyOn(customerAccountService, 'syncCartItem').mockResolvedValue(undefined);
    vi.spyOn(customerAccountService, 'loadDbCart').mockResolvedValue({
      cartId: 'c1',
      items: [
        {
          quantity: 1,
          variant: {
            ...SAMPLE_PRODUCT.product_variants[0],
            selling_price_minor: 2500000,
            product: SAMPLE_PRODUCT,
          },
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/checkout']}>
        <StorefrontProvider>
          <CheckoutPage />
        </StorefrontProvider>
      </MemoryRouter>,
    );

    const codRadio = await screen.findByRole('radio', { name: /Cash on Delivery \(COD\)/i });
    expect(codRadio).toBeEnabled();
    await user.click(codRadio);

    expect(await screen.findByText('COD Handling Fee')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Confirm COD Order/i }));

    await waitFor(() => {
      expect(createOrderSpy).toHaveBeenCalledWith(
        expect.objectContaining({ paymentMethod: 'cod' }),
      );
      expect(screen.getByText(/Order Placed \(COD Pending Collection\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Order Placed — ELR-COD-001/i)).toBeInTheDocument();
    });
  });

  it('renders complete Return, Exchange & Refund Policy page', () => {
    render(
      <MemoryRouter>
        <StorefrontProvider>
          <InfoPage pageKey="returns" />
        </StorefrontProvider>
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: /Return, Exchange & Refund Policy/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/15 Days from Delivery/i)).toBeInTheDocument();
    expect(screen.getAllByText(/5–7 Business Days/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/1\. Return & Exchange Eligibility/i)).toBeInTheDocument();
    expect(screen.getByText(/5\. Refund Methods & Timelines/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Request Return \/ Support/i })).toHaveAttribute(
      'href',
      '/contact',
    );
  });
});
