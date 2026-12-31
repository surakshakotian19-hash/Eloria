import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { storefrontService } from '../../../services/storefrontService';
import { JewelleryPreview } from '../components/JewelleryPreview';
import { ProductCard } from '../components/ProductCard';

export function HomePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    storefrontService
      .getHomeData()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load storefront.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const heroBanner = data?.banners.find((b) => b.section_type === 'hero');
  const promoBanner =
    data?.banners.find((b) => b.section_type === 'promo_banner') ??
    data?.banners.find((b) => b.section_type === 'editorial');
  const topCategories = (data?.categories ?? []).filter((c) => !c.parent_id);
  const featuredCollections = (data?.collections ?? []).filter((c) => c.is_featured);
  const displayCollections =
    featuredCollections.length > 0 ? featuredCollections : (data?.collections ?? []);

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-border-subtle bg-[#f5ede1]">
        {/* Mobile hero image stacked above copy */}
        <div className="aspect-[16/10] w-full overflow-hidden lg:hidden">
          <img
            src={heroBanner?.image_url || '/hero-editorial.jpg'}
            alt={heroBanner?.title || 'ELORIA Diamond Jewellery'}
            className="h-full w-full object-cover object-left"
          />
        </div>

        {/* Desktop full-bleed editorial background */}
        <div className="pointer-events-none absolute inset-0 hidden lg:block">
          <img
            src={heroBanner?.image_url || '/hero-editorial.jpg'}
            alt=""
            aria-hidden="true"
            className="h-full w-full object-cover object-left"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[#f6efe5]/35 to-[#f7f1e8]/85" />
        </div>

        <div className="relative mx-auto flex max-w-[1320px] items-center px-4 py-10 sm:px-8 lg:min-h-[520px] lg:justify-end lg:py-20 xl:min-h-[580px]">
          <div className="grid max-w-[540px] gap-5 lg:w-[46%] lg:pl-6">
            <p className="eyebrow">{heroBanner?.eyebrow || 'WARM EDITORIAL FINE JEWELLERY'}</p>
            <h1 className="text-[clamp(2.25rem,4.4vw,3.9rem)] leading-[1.08] tracking-[-0.015em]">
              {heroBanner?.title || 'Quiet Brilliance in Every Facet'}
            </h1>
            <p className="max-w-[48ch] text-base leading-relaxed text-text-secondary">
              {heroBanner?.body ||
                'Thoughtfully crafted diamond jewellery balancing understated warmth, enduring settings, and clear stone transparency.'}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                to={heroBanner?.cta_href || '/shop'}
                className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-olive-700 px-7 text-xs font-semibold tracking-wider text-ivory-50 no-underline transition-colors hover:bg-olive-800"
              >
                {heroBanner?.cta_label || 'Explore Collection'}
              </Link>
              <Link
                to="/collections"
                className="inline-flex min-h-[46px] items-center justify-center rounded-full border border-taupe-400 bg-ivory-50/70 px-6 text-xs font-semibold tracking-wider text-text-primary no-underline transition-colors hover:bg-surface-soft"
              >
                Explore Collections
              </Link>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="mx-auto max-w-[1320px] px-4 pt-6 sm:px-8">
          <div
            role="alert"
            className="rounded-lg border border-error bg-surface-card p-4 text-xs text-error"
          >
            {error}
          </div>
        </div>
      )}

      {/* Dynamic Category Tiles */}
      <section className="py-12">
        <div className="mx-auto grid max-w-[1320px] gap-6 px-4 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Explore by Category</p>
              <h2 className="mt-1 text-[clamp(1.625rem,2.4vw,2.25rem)]">Fine Jewellery</h2>
            </div>
            <Link
              to="/shop"
              className="text-xs font-semibold text-olive-700 underline underline-offset-4"
            >
              View All Pieces →
            </Link>
          </div>

          {loading ? (
            <p role="status" className="text-sm text-text-secondary">
              Loading categories...
            </p>
          ) : topCategories.length === 0 ? (
            <div className="rounded-lg border border-border-subtle bg-surface-card p-6 text-xs text-text-secondary">
              No public categories are visible yet. Confirm that{' '}
              <code>database_phase2_customer.sql</code> has been applied in Supabase SQL Editor.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {topCategories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/category/${cat.slug}`}
                  className="group relative aspect-square overflow-hidden rounded-[10px] border border-border-subtle bg-surface-card no-underline"
                >
                  {cat.image_url ? (
                    <img
                      src={cat.image_url}
                      alt={cat.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <JewelleryPreview categorySlug={cat.slug} label={cat.name} />
                  )}
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-brown-800/80 to-transparent px-4 py-3 text-ivory-50">
                    <span className="font-display text-lg">{cat.name}</span>
                    <span
                      aria-hidden="true"
                      className="flex h-6 w-6 items-center justify-center rounded-full border border-ivory-50/70 text-xs"
                    >
                      →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Featured Products */}
      <section className="border-t border-border-subtle py-12">
        <div className="mx-auto grid max-w-[1320px] gap-6 px-4 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Curated Selection</p>
              <h2 className="mt-1 text-[clamp(1.625rem,2.4vw,2.25rem)]">Featured Pieces</h2>
            </div>
            <Link
              to="/shop"
              className="text-xs font-semibold text-olive-700 underline underline-offset-4"
            >
              Browse Catalogue →
            </Link>
          </div>

          {loading ? (
            <p role="status" className="text-sm text-text-secondary">
              Loading featured jewellery...
            </p>
          ) : (data?.featuredProducts ?? []).length === 0 ? (
            <div className="rounded-lg border border-border-subtle bg-surface-card p-8 text-center text-xs text-text-secondary">
              No active products published yet. Add and activate products in the Admin Panel to
              display them here.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {data.featuredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Featured Collections */}
      {displayCollections.length > 0 && (
        <section className="border-t border-border-subtle bg-surface-soft py-12">
          <div className="mx-auto grid max-w-[1320px] gap-6 px-4 sm:px-8">
            <div>
              <p className="eyebrow">Collections</p>
              <h2 className="mt-1 text-[clamp(1.625rem,2.4vw,2.25rem)]">Signature Lines</h2>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {displayCollections.map((col) => (
                <article
                  key={col.id}
                  className="grid gap-4 rounded-lg border border-border-subtle bg-surface-card p-6 sm:grid-cols-[0.9fr_1.1fr] sm:items-center"
                >
                  <div className="aspect-square overflow-hidden rounded-lg border border-border-subtle">
                    {col.hero_image_url ? (
                      <img
                        src={col.hero_image_url}
                        alt={col.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <JewelleryPreview categorySlug="necklaces" label={col.name} />
                    )}
                  </div>
                  <div className="grid gap-3">
                    <p className="eyebrow">{col.brand_line || 'ELORIA'}</p>
                    <h3 className="text-3xl">{col.name}</h3>
                    {col.description && (
                      <p className="text-xs text-text-secondary">{col.description}</p>
                    )}
                    <Link
                      to={`/collections/${col.slug}`}
                      className="w-fit text-xs font-semibold text-olive-700 underline underline-offset-4"
                    >
                      Explore {col.name} →
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Editorial Promotional Split Banner */}
      <section className="py-12">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-8">
          <div className="grid overflow-hidden rounded-xl border border-border-subtle bg-surface-soft md:grid-cols-2">
            <div className="aspect-[4/3] md:aspect-auto">
              {promoBanner?.image_url ? (
                <img
                  src={promoBanner.image_url}
                  alt={promoBanner.title}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <JewelleryPreview categorySlug="jewellery-sets" label="ELORIA Craftsmanship" />
              )}
            </div>
            <div className="flex flex-col justify-center gap-4 p-8 sm:p-12">
              <p className="eyebrow">{promoBanner?.eyebrow || 'CRAFTSMANSHIP & CLARITY'}</p>
              <h2 className="text-3xl">
                {promoBanner?.title || 'Natural & Lab-Grown Diamond Transparency'}
              </h2>
              <p className="text-sm text-text-secondary">
                {promoBanner?.body ||
                  'Every ELORIA piece clearly states diamond origin, carat weight, metal purity, and ready-stock or made-to-order crafting status.'}
              </p>
              <Link
                to={promoBanner?.cta_href || '/shop'}
                className="w-fit rounded-full bg-olive-700 px-6 py-3 text-xs font-semibold tracking-wider text-ivory-50 no-underline hover:bg-olive-800"
              >
                {promoBanner?.cta_label || 'Discover All Pieces'}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
