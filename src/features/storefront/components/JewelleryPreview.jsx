export function JewelleryPreview({ categorySlug = 'rings', label = 'ELORIA Jewellery' }) {
  return (
    <div
      role="img"
      aria-label={label}
      className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-ivory-100 via-cream-200/70 to-sand-300/40 p-6 text-center"
    >
      <svg
        viewBox="0 0 96 96"
        className="h-20 w-20 text-olive-700"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        aria-hidden="true"
      >
        {categorySlug === 'rings' && (
          <>
            <circle cx="48" cy="56" r="22" />
            <polygon
              points="48,18 60,30 48,40 36,30"
              stroke="#C4A878"
              fill="rgba(196,168,120,0.16)"
            />
          </>
        )}
        {(categorySlug === 'necklaces' || categorySlug === 'pendants') && (
          <>
            <path d="M22 24 C22 58, 74 58, 74 24" />
            <polygon
              points="48,48 56,58 48,70 40,58"
              stroke="#C4A878"
              fill="rgba(196,168,120,0.16)"
            />
          </>
        )}
        {categorySlug === 'earrings' && (
          <>
            <circle cx="34" cy="36" r="7" stroke="#C4A878" fill="rgba(196,168,120,0.16)" />
            <path d="M34 43 L34 68" />
            <circle cx="62" cy="36" r="7" stroke="#C4A878" fill="rgba(196,168,120,0.16)" />
            <path d="M62 43 L62 68" />
          </>
        )}
        {categorySlug === 'bracelets' && (
          <>
            <ellipse cx="48" cy="48" rx="28" ry="18" />
            <circle cx="48" cy="30" r="3.5" fill="#C4A878" stroke="none" />
            <circle cx="34" cy="33" r="3" fill="#C4A878" stroke="none" />
            <circle cx="62" cy="33" r="3" fill="#C4A878" stroke="none" />
          </>
        )}
        {categorySlug !== 'rings' &&
          categorySlug !== 'necklaces' &&
          categorySlug !== 'pendants' &&
          categorySlug !== 'earrings' &&
          categorySlug !== 'bracelets' && (
            <>
              <polygon
                points="48,20 68,40 48,74 28,40"
                stroke="#C4A878"
                fill="rgba(196,168,120,0.16)"
              />
              <path d="M28 40 H68" />
            </>
          )}
      </svg>
      <span className="mt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">
        Studio Preview
      </span>
    </div>
  );
}
