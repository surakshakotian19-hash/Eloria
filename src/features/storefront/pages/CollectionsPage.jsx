import { Link } from 'react-router-dom';
import { useStorefront } from '../../../context/StorefrontContext';
import { JewelleryPreview } from '../components/JewelleryPreview';

export function CollectionsPage() {
  const { chrome } = useStorefront();
  const collections = chrome.collections ?? [];

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-12 sm:px-8">
      <div className="border-b border-border-subtle pb-6">
        <p className="eyebrow">ELORIA Fine Jewellery</p>
        <h1 className="mt-2 text-4xl">Collections</h1>
        <p className="mt-2 max-w-[58ch] text-sm text-text-secondary">
          Explore signature diamond lines curated from our live catalogue.
        </p>
      </div>

      {collections.length === 0 ? (
        <p className="py-12 text-sm text-text-secondary">No active collections found.</p>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {collections.map((col) => (
            <article
              key={col.id}
              className="grid gap-5 rounded-xl border border-border-subtle bg-surface-card p-6 shadow-soft sm:grid-cols-[0.9fr_1.1fr] sm:items-center"
            >
              <div className="aspect-square overflow-hidden rounded-lg border border-border-subtle">
                {col.hero_image_url ? (
                  <img
                    src={col.hero_image_url}
                    alt={col.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <JewelleryPreview categorySlug="necklaces" label={col.name} />
                )}
              </div>
              <div className="grid gap-3">
                <p className="eyebrow">{col.brand_line || 'ELORIA'}</p>
                <h2 className="text-3xl">{col.name}</h2>
                {col.description && (
                  <p className="text-xs text-text-secondary">{col.description}</p>
                )}
                <Link
                  to={`/collections/${col.slug}`}
                  className="w-fit rounded-full bg-olive-700 px-5 py-2 text-xs font-semibold text-ivory-50 no-underline hover:bg-olive-800"
                >
                  Shop Collection
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
