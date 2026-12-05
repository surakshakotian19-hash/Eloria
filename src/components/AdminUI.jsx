export function PanelCard({ title, eyebrow, actions, children }) {
  return (
    <section className="rounded-lg border border-border-subtle bg-surface-card p-5 shadow-soft">
      {(title || eyebrow || actions) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-3">
          <div>
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            {title && <h2 className="mt-0.5 text-2xl">{title}</h2>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatCard({ label, value, hint, tone = 'default' }) {
  const toneClass =
    tone === 'error' ? 'text-error' : tone === 'success' ? 'text-success' : 'text-text-primary';

  return (
    <article className="rounded-lg border border-border-subtle bg-surface-card p-5 shadow-soft">
      <p className="eyebrow">{label}</p>
      <p className={`mt-2 font-display text-3xl ${toneClass}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-text-secondary">{hint}</p>}
    </article>
  );
}

export function FeedbackBanner({ feedback, onDismiss }) {
  if (!feedback) return null;
  const isError = feedback.type === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs font-medium ${
        isError
          ? 'border-error bg-surface-card text-error'
          : 'border-success bg-surface-card text-success'
      }`}
    >
      <span>{feedback.text}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="cursor-pointer font-semibold underline"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, description }) {
  return (
    <div className="rounded-lg border border-dashed border-sand-300 bg-surface-soft p-6 text-center">
      <p className="font-display text-xl text-text-primary">{title}</p>
      {description && <p className="mt-1 text-xs text-text-secondary">{description}</p>}
    </div>
  );
}

export function StatusBadge({ label, tone = 'neutral' }) {
  const classes =
    tone === 'success'
      ? 'bg-success/10 text-success border-success/30'
      : tone === 'error'
        ? 'bg-error/10 text-error border-error/30'
        : tone === 'accent'
          ? 'bg-champagne-500/20 text-brown-800 border-champagne-500/40'
          : 'bg-surface-soft text-text-secondary border-border-subtle';

  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${classes}`}
    >
      {label}
    </span>
  );
}
