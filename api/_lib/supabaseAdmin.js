import { createClient } from '@supabase/supabase-js';
import { ROLE_PERMISSIONS_FALLBACK } from '../../src/lib/rbac.js';

export function getSupabaseAdmin() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) {
    throw new Error(
      'Server configuration error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.',
    );
  }
  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function authenticateRequest(req, adminClient) {
  const authHeader = String(req.headers?.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    const err = new Error('Authentication token missing.');
    err.statusCode = 401;
    throw err;
  }

  const { data: authData, error: authErr } = await adminClient.auth.getUser(token);
  if (authErr || !authData?.user) {
    const err = new Error('Invalid or expired session token.');
    err.statusCode = 401;
    throw err;
  }

  const { data: profile, error: profErr } = await adminClient
    .from('users')
    .select('*')
    .eq('id', authData.user.id)
    .maybeSingle();

  if (profErr || !profile || !profile.is_active) {
    const err = new Error('Active user account required.');
    err.statusCode = 403;
    throw err;
  }

  let permissions = [];
  if (profile.role !== 'customer') {
    const { data: permRows } = await adminClient
      .from('role_permissions')
      .select('permission')
      .eq('role', profile.role);
    permissions =
      permRows?.length > 0
        ? permRows.map((r) => r.permission)
        : (ROLE_PERMISSIONS_FALLBACK[profile.role] ?? []);
  }

  return { user: profile, permissions };
}

export async function requireStaffPermission(req, adminClient, requiredPermission) {
  const actor = await authenticateRequest(req, adminClient);
  if (actor.user.role === 'customer' || !actor.permissions.includes(requiredPermission)) {
    const err = new Error(`Forbidden: ${requiredPermission} permission required.`);
    err.statusCode = 403;
    throw err;
  }
  return actor;
}
