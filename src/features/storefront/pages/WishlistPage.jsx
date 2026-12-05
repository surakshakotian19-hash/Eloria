import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStorefront } from '../../../context/StorefrontContext';
import { formatINR } from '../../../lib/money';
import {
  customerAccountService,
  getLowestActiveVariant,
  getPrimaryProductImage,
} from '../../../services/storefrontService';
import { JewelleryPreview } from '../components/JewelleryPreview';

export function WishlistPage() {
  const { wishlistIds, toggleWishlist, addToCart } = useStorefront();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    customerAccountService
      .listWishlistProducts(wishlistIds)
      .then((res) => {
        if (active) setProducts(res);
      })
      .catch(() => {
        if (active) setProducts([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [wishlistIds]);

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-12 sm:px-8">
      <div className="border-b border-border-subtle pb-5">
        <p className="eyebrow">Saved Pieces</p>
        <h1 className="mt-1 text-4xl">Your Wishlist ({wishlistIds.length})</h1>
      </div>

      {loading ? (
        <p role="status" className="py-12 text-sm text-text-secondary">
          Loading saved pieces...
        </p>
      ) : products.length === 0 ? (
        <div className="mt-8 rounded-lg border border-border-subtle bg-surface-card p-10 text-center">
          <h2 className="text-2xl">Your wishlist is empty</h2>
          <p className="mt-2 text-xs text-text-secondary">
            Save diamond rings, necklaces, earrings, or bracelets as you browse.
          </p>
          <Link
            to="/shop"
            className="mt-4 inline-block rounded-full bg-olive-700 px-6 py-2.5 text-xs font-semibold text-ivory-50 no-underline"
          >
            Explore Jewellery
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => {
            const variant = getLowestActiveVariant(product);
            const img = getPrimaryProductImage(product, variant?.id);
            return (
              <article
                key={product.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-border-subtle bg-surface-card p-4"
              >
                <Link
                  to={`/product/${product.slug}`}
                  className="aspect-square overflow-hidden rounded border border-border-subtle no-underline"
                >
                  {img?.public_url ? (
                    <img
                      src={img.public_url}
                      alt={img.alt_text}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <JewelleryPreview categorySlug={product.category?.slug} label={product.title} />
                  )}
                </Link>
                <div>
                  <Link
                    to={`/product/${product.slug}`}
                    className="text-sm font-medium text-text-primary no-underline"
                  >
                    {product.title}
                  </Link>
                  {variant && (
                    <p className="mt-1 text-sm font-semibold">
                      {formatINR(variant.selling_price_minor)}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  {variant && (
                    <button
                      type="button"
                      onClick={() => void addToCart(product, variant, 1)}
                      className="flex-1 cursor-pointer rounded-full bg-olive-700 py-2 text-xs font-semibold text-ivory-50"
                    >
                      Move to Bag
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void toggleWishlist(product.id)}
                    className="cursor-pointer rounded-full border border-taupe-400 px-3 py-2 text-xs"
                  >
                    Remove
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
