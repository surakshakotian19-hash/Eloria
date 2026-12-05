import { useState } from 'react';
import { isSupabaseConfigured } from '../../lib/supabase';
import { authService } from '../../services/adminService';

export function AdminLogin({ onSignedIn }) {
  const configured = isSupabaseConfigured();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || password.length < 8) {
      setError('Enter your staff email and password (at least 8 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const actor = await authService.signIn(email.trim(), password);
      onSignedIn(actor);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface-page">
      <div className="bg-olive-700 px-4 py-2 text-center text-xs tracking-wider text-ivory-50">
        ELORIA Fine Diamond Jewellery — Phase 1 Admin & Database Operations
      </div>

      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-12">
        <section className="w-full rounded-lg border border-border-subtle bg-surface-card p-8 shadow-soft">
          <p className="font-display text-3xl tracking-[0.18em] text-text-primary">ELORIA</p>
          <p className="eyebrow mt-3">Administration Console</p>
          <h1 className="mt-1 text-3xl">Admin & Staff Sign In</h1>
          <p className="mt-2 text-xs text-text-secondary">
            Secured via Supabase Auth and PostgreSQL Row-Level Security.
          </p>

          {!configured && (
            <div
              role="status"
              className="mt-4 rounded-md border border-champagne-500 bg-surface-soft p-3 text-xs text-text-primary"
            >
              <strong>Supabase setup pending:</strong> Execute <code>database_setup.sql</code> in
              Supabase SQL Editor and set <code>VITE_SUPABASE_URL</code> and{' '}
              <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> in <code>.env</code>.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-md border border-error bg-surface-soft px-3 py-2 text-xs text-error"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-6 grid gap-4">
            <label className="grid gap-1.5 text-xs font-semibold text-text-primary">
              Staff Email
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@yourdomain.com"
                className="min-h-[42px] rounded-md border border-sand-300 bg-surface-page px-3 text-sm font-normal"
              />
            </label>

            <label className="grid gap-1.5 text-xs font-semibold text-text-primary">
              Password
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-[42px] rounded-md border border-sand-300 bg-surface-page px-3 text-sm font-normal"
              />
            </label>

            <button
              type="submit"
              disabled={submitting || !configured}
              className="mt-2 min-h-[44px] cursor-pointer rounded-full bg-olive-700 px-6 text-xs font-semibold tracking-wider text-ivory-50 transition-colors hover:bg-olive-800 disabled:cursor-not-allowed disabled:opacity-55"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
