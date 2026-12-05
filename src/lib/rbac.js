export const STAFF_ROLES = [
  'super_admin',
  'product_manager',
  'order_manager',
  'inventory_manager',
  'customer_support',
];

export const ORDER_STATUS_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['in_production', 'packed', 'cancelled'],
  in_production: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['delivered', 'refund_pending'],
  delivered: ['refund_pending'],
  cancelled: ['refund_pending'],
  refund_pending: [],
};

export const ROLE_PERMISSIONS_FALLBACK = {
  customer: [],
  super_admin: [
    'dashboard:read',
    'catalogue:read',
    'catalogue:write',
    'suppliers:read',
    'suppliers:write',
    'inventory:read',
    'inventory:write',
    'pricing:write',
    'tax:read',
    'tax:write',
    'shipping:read',
    'shipping:write',
    'coupons:read',
    'coupons:write',
    'orders:read',
    'orders:write',
    'invoices:read',
    'customers:read',
    'customers:write',
    'reviews:read',
    'reviews:moderate',
    'content:read',
    'content:write',
    'settings:write',
    'staff:read',
    'staff:write',
    'audit:read',
  ],
  product_manager: [
    'dashboard:read',
    'catalogue:read',
    'catalogue:write',
    'suppliers:read',
    'inventory:read',
    'pricing:write',
    'reviews:read',
    'content:read',
    'content:write',
  ],
  order_manager: [
    'dashboard:read',
    'orders:read',
    'orders:write',
    'customers:read',
    'invoices:read',
  ],
  inventory_manager: [
    'dashboard:read',
    'catalogue:read',
    'suppliers:read',
    'suppliers:write',
    'inventory:read',
    'inventory:write',
  ],
  customer_support: [
    'dashboard:read',
    'orders:read',
    'customers:read',
    'customers:write',
    'reviews:read',
    'reviews:moderate',
    'invoices:read',
  ],
};

export function hasPermission(actor, permission) {
  if (!actor || !actor.isActive || actor.role === 'customer') {
    return false;
  }
  const perms =
    actor.permissions?.length > 0
      ? actor.permissions
      : (ROLE_PERMISSIONS_FALLBACK[actor.role] ?? []);
  return perms.includes(permission);
}
