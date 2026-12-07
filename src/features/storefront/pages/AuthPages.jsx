import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useStorefront } from '../../../context/StorefrontContext';
import { validateEmail } from '../../../lib/validators';
import { customerAuthService } from '../../../services/storefrontService';

export function CustomerLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { notify } = useStorefront();
  const redirectTo = location.state?.from || '/account';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!validateEmail(email) || password.length < 8) {
      setError('Enter a valid email address and password (at least 8 characters).');
      return;
    }

    setSubmitting(true);
    try {
      await customerAuthService.login({ email, password });
      notify('success', 'Signed in to ELORIA.');
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-xl border border-border-subtle bg-surface-card p-8 shadow-soft">
        <p className="eyebrow">ELORIA Account</p>
        <h1 className="mt-1 text-3xl">Customer Sign In</h1>

        {error && (
          <div role="alert" className="mt-4 rounded border border-error p-3 text-xs text-error">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 grid gap-4 text-xs">
          <label className="grid gap-1 font-semibold">
            Email Address
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-[42px] rounded border border-sand-300 bg-surface-page px-3 text-sm font-normal"
            />
          </label>
          <label className="grid gap-1 font-semibold">
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-[42px] rounded border border-sand-300 bg-surface-page px-3 text-sm font-normal"
            />
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] cursor-pointer rounded-full bg-olive-700 px-6 font-semibold text-ivory-50 hover:bg-olive-800 disabled:opacity-55"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-5 flex flex-wrap justify-between gap-2 text-xs text-text-secondary">
          <Link to="/forgot-password" className="underline">
            Forgot password?
          </Link>
          <Link to="/register" className="font-semibold text-olive-700 underline">
            Create an account
          </Link>
        </div>
      </div>
    </section>
  );
}

export function CustomerRegisterPage() {
  const navigate = useNavigate();
  const { notify } = useStorefront();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!validateEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await customerAuthService.register({ fullName, email, password });
      if (res.session) {
        notify('success', 'Welcome to ELORIA!');
        navigate('/account', { replace: true });
      } else {
        setInfo(
          'Registration submitted. Please check your email to verify your address before signing in.',
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-xl border border-border-subtle bg-surface-card p-8 shadow-soft">
        <p className="eyebrow">ELORIA Account</p>
        <h1 className="mt-1 text-3xl">Create Account</h1>

        {error && (
          <div role="alert" className="mt-4 rounded border border-error p-3 text-xs text-error">
            {error}
          </div>
        )}
        {info && (
          <div
            role="status"
            className="mt-4 rounded border border-success p-3 text-xs text-success"
          >
            {info}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 grid gap-4 text-xs">
          <label className="grid gap-1 font-semibold">
            Full Name
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="min-h-[42px] rounded border border-sand-300 bg-surface-page px-3 text-sm font-normal"
            />
          </label>
          <label className="grid gap-1 font-semibold">
            Email Address
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-[42px] rounded border border-sand-300 bg-surface-page px-3 text-sm font-normal"
            />
          </label>
          <label className="grid gap-1 font-semibold">
            Password (8+ characters)
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-[42px] rounded border border-sand-300 bg-surface-page px-3 text-sm font-normal"
            />
          </label>
          <label className="grid gap-1 font-semibold">
            Confirm Password
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="min-h-[42px] rounded border border-sand-300 bg-surface-page px-3 text-sm font-normal"
            />
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] cursor-pointer rounded-full bg-olive-700 px-6 font-semibold text-ivory-50 hover:bg-olive-800 disabled:opacity-55"
          >
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-5 text-xs text-text-secondary">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-olive-700 underline">
            Sign in
          </Link>
        </p>
      </div>
    </section>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setStatus(null);
    if (!validateEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      await customerAuthService.requestPasswordReset(email);
      setStatus('If an account exists for that email, a password reset link has been sent.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-xl border border-border-subtle bg-surface-card p-8 shadow-soft">
        <p className="eyebrow">Account Recovery</p>
        <h1 className="mt-1 text-3xl">Reset Password</h1>
        {error && (
          <div role="alert" className="mt-4 rounded border border-error p-3 text-xs text-error">
            {error}
          </div>
        )}
        {status && (
          <div
            role="status"
            className="mt-4 rounded border border-success p-3 text-xs text-success"
          >
            {status}
          </div>
        )}
        <form onSubmit={handleSubmit} className="mt-6 grid gap-4 text-xs">
          <label className="grid gap-1 font-semibold">
            Email Address
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-[42px] rounded border border-sand-300 bg-surface-page px-3 text-sm font-normal"
            />
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] cursor-pointer rounded-full bg-olive-700 px-6 font-semibold text-ivory-50"
          >
            {submitting ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>
      </div>
    </section>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const { notify } = useStorefront();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await customerAuthService.updatePassword(password);
      notify('success', 'Your password has been updated.');
      navigate('/account', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-xl border border-border-subtle bg-surface-card p-8 shadow-soft">
        <p className="eyebrow">Account Recovery</p>
        <h1 className="mt-1 text-3xl">Set New Password</h1>
        {error && (
          <div role="alert" className="mt-4 rounded border border-error p-3 text-xs text-error">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="mt-6 grid gap-4 text-xs">
          <label className="grid gap-1 font-semibold">
            New Password (8+ characters)
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-[42px] rounded border border-sand-300 bg-surface-page px-3 text-sm font-normal"
            />
          </label>
          <label className="grid gap-1 font-semibold">
            Confirm New Password
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="min-h-[42px] rounded border border-sand-300 bg-surface-page px-3 text-sm font-normal"
            />
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] cursor-pointer rounded-full bg-olive-700 px-6 font-semibold text-ivory-50"
          >
            {submitting ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </section>
  );
}
