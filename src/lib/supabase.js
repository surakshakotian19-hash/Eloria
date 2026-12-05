import { createClient } from '@supabase/supabase-js';

let cachedClient = null;

function readSupabaseConfig(env = import.meta.env) {
  const url = env.VITE_SUPABASE_URL?.trim() ?? '';
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || env.VITE_SUPABASE_ANON_KEY?.trim() || '';
  return { url, key };
}

export function isSupabaseConfigured(env = import.meta.env) {
  const { url, key } = readSupabaseConfig(env);
  return url.length > 0 && key.length > 0;
}

export function getSupabaseClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!cachedClient) {
    const { url, key } = readSupabaseConfig();
    cachedClient = createClient(url, key);
  }
  return cachedClient;
}

export function requireSupabase() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      'Supabase environment variables (VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY) are not configured.',
    );
  }
  return client;
}
