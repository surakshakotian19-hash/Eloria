import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useStorefront } from '../../../context/StorefrontContext';

export function StorefrontLayout({ children }) {
  const navigate = useNavigate();
  const { user, chrome, wishlistIds, cartCount, toast, clearToast } = useStorefront();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const announcementBanner = chrome.banners.find((b) => b.section_type === 'announcement');
  const announcementText =
    announcementBanner?.title ||
    chrome.settings?.announcement_text ||
    'ELORIA — Fine Diamond Jewellery';
  const topCategories = chrome.categories.filter((c) => !c.parent_id).slice(0, 6);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchInput.trim();
    setSearchOpen(false);
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/shop');
  };

  const navClass = ({ isActive }) =>
    `no-underline transition-colors pb-1 ${
      isActive
        ? 'text-text-primary border-b border-olive-700 font-semibold'
        : 'text-text-secondary hover:text-text-primary'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-surface-page text-text-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:rounded focus:bg-olive-700 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-ivory-50"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30">
        <div
          role="region"
          aria-label="Store announcement"
          className="bg-olive-700 px-4 py-2 text-center text-[11px] tracking-wider text-ivory-50"
        >
          {announcementText}
        </div>

        <div className="border-b border-border-subtle bg-surface-page/95 backdrop-blur-sm">
          <div className="mx-auto flex min-h-[70px] max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="cursor-pointer rounded border border-border-subtle px-2.5 py-1.5 text-xs font-medium md:hidden"
              >
                {mobileMenuOpen ? 'Close' : 'Menu'}
              </button>

              <Link
                to="/"
                className="font-display text-[1.75rem] tracking-[0.18em] text-text-primary no-underline"
              >
                ELORIA
              </Link>
            </div>

            <nav aria-label="Primary navigation" className="hidden md:block">
              <ul className="m-0 flex list-none items-center gap-7 p-0 text-[13px] font-medium">
                <li>
                  <NavLink to="/" end className={navClass}>
                    Home
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/shop" className={navClass}>
                    Shop
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/collections" className={navClass}>
                    Collections
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/about" className={navClass}>
                    About
                  </NavLink>
                </li>
              </ul>
            </nav>

            <div className="flex items-center gap-2 text-xs font-medium">
              <button
                type="button"
                aria-label="Search jewellery"
                aria-expanded={searchOpen}
                onClick={() => setSearchOpen((v) => !v)}
                className="min-h-[38px] cursor-pointer rounded-full border border-border-subtle px-3 hover:bg-surface-soft"
              >
                Search
              </button>

              <Link
                to={user ? '/account' : '/login'}
                aria-label="Account"
                className="inline-flex min-h-[38px] items-center rounded-full border border-border-subtle px-3 text-text-primary no-underline hover:bg-surface-soft"
              >
                {user ? 'Account' : 'Sign In'}
              </Link>

              <Link
                to="/wishlist"
                aria-label={`Wishlist (${wishlistIds.length} saved)`}
                className="inline-flex min-h-[38px] items-center rounded-full border border-border-subtle px-3 text-text-primary no-underline hover:bg-surface-soft"
              >
                Wishlist{wishlistIds.length > 0 ? ` (${wishlistIds.length})` : ''}
              </Link>

              <Link
                to="/cart"
                aria-label={`Shopping bag (${cartCount} items)`}
                className="inline-flex min-h-[38px] items-center rounded-full bg-olive-700 px-4 font-semibold text-ivory-50 no-underline hover:bg-olive-800"
              >
                Bag{cartCount > 0 ? ` (${cartCount})` : ''}
              </Link>
            </div>
          </div>

          {searchOpen && (
            <div className="border-t border-border-subtle bg-surface-soft py-3">
              <form
                onSubmit={handleSearchSubmit}
                className="mx-auto flex max-w-[1320px] items-center gap-3 px-4 sm:px-8"
              >
                <label htmlFor="header-search-input" className="sr-only">
                  Search ELORIA jewellery
                </label>
                <input
                  id="header-search-input"
                  type="search"
                  autoFocus
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search solitaire, pendant, lab-grown, 18K gold, SKU..."
                  className="min-h-[40px] flex-1 rounded border border-sand-300 bg-surface-card px-3 text-sm"
                />
                <button
                  type="submit"
                  className="min-h-[40px] cursor-pointer rounded-full bg-olive-700 px-5 text-xs font-semibold text-ivory-50"
                >
                  Search
                </button>
              </form>
            </div>
          )}

          {mobileMenuOpen && (
            <nav
              aria-label="Mobile navigation"
              className="border-t border-border-subtle bg-surface-page px-4 py-4 md:hidden"
            >
              <ul className="m-0 grid list-none gap-3 p-0 text-sm font-medium">
                <li>
                  <Link
                    to="/"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block text-text-primary no-underline"
                  >
                    Home
                  </Link>
                </li>
                <li>
                  <Link
                    to="/shop"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block text-text-primary no-underline"
                  >
                    Shop All Jewellery
                  </Link>
                </li>
                <li>
                  <Link
                    to="/collections"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block text-text-primary no-underline"
                  >
                    Collections
                  </Link>
                </li>
                <li>
                  <Link
                    to="/about"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block text-text-primary no-underline"
                  >
                    About ELORIA
                  </Link>
                </li>
                {topCategories.length > 0 && (
                  <li className="border-t border-border-subtle pt-2">
                    <p className="eyebrow mb-2">Categories</p>
                    <div className="flex flex-wrap gap-2">
                      {topCategories.map((c) => (
                        <Link
                          key={c.id}
                          to={`/category/${c.slug}`}
                          onClick={() => setMobileMenuOpen(false)}
                          className="rounded-full border border-border-subtle bg-surface-soft px-3 py-1 text-xs no-underline"
                        >
                          {c.name}
                        </Link>
                      ))}
                    </div>
                  </li>
                )}
              </ul>
            </nav>
          )}
        </div>
      </header>

      {toast && (
        <div
          role={toast.type === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-lg border bg-surface-card px-4 py-3 text-xs font-medium shadow-soft ${
            toast.type === 'error'
              ? 'border-error text-error'
              : 'border-olive-700 text-text-primary'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={clearToast}
            aria-label="Dismiss notification"
            className="cursor-pointer font-semibold underline"
          >
            Close
          </button>
        </div>
      )}

      <main id="main-content" className="flex-1">
        {children}
      </main>

      <footer className="mt-16 bg-brown-800 py-14 text-ivory-100">
        <div className="mx-auto grid max-w-[1320px] gap-10 px-4 sm:px-8 md:grid-cols-4">
          <div className="grid content-start gap-3">
            <p className="font-display text-2xl tracking-[0.16em] text-ivory-50">ELORIA</p>
            <p className="text-xs text-cream-200">
              {chrome.settings?.tagline ||
                'Warm Editorial Fine Jewellery crafted with transparent diamond specifications.'}
            </p>
            {chrome.settings?.support_email && (
              <p className="text-xs text-cream-200">{chrome.settings.support_email}</p>
            )}
            {chrome.settings?.support_phone && (
              <p className="text-xs text-cream-200">{chrome.settings.support_phone}</p>
            )}
          </div>

          <div className="grid content-start gap-2 text-xs">
            <p className="eyebrow text-champagne-500">Shop</p>
            <Link to="/shop" className="text-cream-200 no-underline hover:text-ivory-50">
              All Diamond Jewellery
            </Link>
            <Link to="/collections" className="text-cream-200 no-underline hover:text-ivory-50">
              Collections
            </Link>
            {topCategories.map((c) => (
              <Link
                key={c.id}
                to={`/category/${c.slug}`}
                className="text-cream-200 no-underline hover:text-ivory-50"
              >
                {c.name}
              </Link>
            ))}
          </div>

          <div className="grid content-start gap-2 text-xs">
            <p className="eyebrow text-champagne-500">Customer Care</p>
            <Link to="/about" className="text-cream-200 no-underline hover:text-ivory-50">
              About ELORIA
            </Link>
            <Link to="/contact" className="text-cream-200 no-underline hover:text-ivory-50">
              Contact & Concierge
            </Link>
            <Link to="/faq" className="text-cream-200 no-underline hover:text-ivory-50">
              Diamond & Care FAQ
            </Link>
          </div>

          <div className="grid content-start gap-2 text-xs">
            <p className="eyebrow text-champagne-500">Policies</p>
            <Link to="/privacy-policy" className="text-cream-200 no-underline hover:text-ivory-50">
              Privacy Policy
            </Link>
            <Link
              to="/terms-and-conditions"
              className="text-cream-200 no-underline hover:text-ivory-50"
            >
              Terms & Conditions
            </Link>
            <Link to="/shipping-policy" className="text-cream-200 no-underline hover:text-ivory-50">
              Shipping Policy
            </Link>
            <Link to="/return-policy" className="text-cream-200 no-underline hover:text-ivory-50">
              Return Policy
            </Link>
          </div>
        </div>

        <div className="mx-auto mt-10 max-w-[1320px] border-t border-brown-600/40 px-4 pt-6 text-[11px] text-cream-200/80 sm:px-8">
          © {new Date().getFullYear()} ELORIA.
        </div>
      </footer>
    </div>
  );
}
