/**
 * Canonical public website URL helpers.
 * Uses VITE_APP_URL (browser/build) or APP_URL (server) and normalizes trailing slashes.
 */
export function normalizeBaseUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function getCanonicalAppUrl(env = import.meta.env) {
  const fromEnv = normalizeBaseUrl(env?.VITE_APP_URL || env?.APP_URL || '');
  if (fromEnv) return fromEnv;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return normalizeBaseUrl(window.location.origin);
  }
  return '';
}

export function buildAppUrl(path = '/', env = import.meta.env) {
  const cleanPath = String(path || '/').startsWith('/') ? String(path || '/') : `/${path}`;
  const base = getCanonicalAppUrl(env);
  if (!base) return cleanPath;
  return `${base}${cleanPath}`;
}
