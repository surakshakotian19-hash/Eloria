import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useStorefront } from '../../../context/StorefrontContext';
import { toMinorUnits } from '../../../lib/money';
import { storefrontService } from '../../../services/storefrontService';
import { ProductCard } from '../components/ProductCard';

const SORT_OPTIONS = [
  { value: 'featured', label: 'Featured' },
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'name_asc', label: 'Name: A to Z' },
];

export function ShopPage() {
  const params = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { chrome } = useStorefront();

  const routeCategorySlug =
    params.slug && !window.location.pathname.startsWith('/collections/') ? params.slug : '';
  const routeSubcategorySlug = params.subcategorySlug || '';
  const routeCollectionSlug = window.location.pathname.startsWith('/collections/')
    ? params.slug || ''
    : '';

  const [searchInput, setSearchInput] = useState(() => searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('q') || '');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [result, setResult] = useState({
    items: [],
    totalCount: 0,
    page: 1,
    pageSize: 12,
    totalPages: 1,
    facets: { shapes: [], metals: [], purities: [], colors: [], sizes: [] },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const urlQ = searchParams.get('q') || '';
    setSearchInput(urlQ);
    setDebouncedSearch(urlQ);
  }, [searchParams]);

  const filters = useMemo(() => {
    const minPriceVal = searchParams.get('minPrice') || '';
    const maxPriceVal = searchParams.get('maxPrice') || '';
    return {
      search: debouncedSearch,
      categorySlug: routeCategorySlug || searchParams.get('category') || '',
      subcategorySlug: routeSubcategorySlug || searchParams.get('subcategory') || '',
      collectionSlug: routeCollectionSlug || searchParams.get('collection') || '',
      diamondType: searchParams.get('diamond') || '',
      shape: searchParams.get('shape') || '',
      minCarat: searchParams.get('minCarat') || '',
      maxCarat: searchParams.get('maxCarat') || '',
      metalType: searchParams.get('metal') || '',
      metalPurity: searchParams.get('purity') || '',
      metalColor: searchParams.get('color') || '',
      ringSize: searchParams.get('size') || '',
      availability: searchParams.get('availability') || '',
      fulfilmentType:
        searchParams.get('availability') === 'ready_stock' ||
        searchParams.get('availability') === 'made_to_order'
          ? searchParams.get('availability')
          : '',
      minPriceMinor: minPriceVal ? toMinorUnits(minPriceVal) : undefined,
      maxPriceMinor: maxPriceVal ? toMinorUnits(maxPriceVal) : undefined,
      sort: searchParams.get('sort') || 'featured',
      page: Number(searchParams.get('page') || 1),
      pageSize: 12,
    };
  }, [debouncedSearch, routeCategorySlug, routeSubcategorySlug, routeCollectionSlug, searchParams]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value) {
      next.delete(key);
    } else {
      next.set(key, String(value));
    }
    if (key !== 'page') {
      next.delete('page');
    }
    setSearchParams(next);
  };

  const clearAllFilters = () => {
    setSearchInput('');
    setSearchParams(new URLSearchParams());
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    storefrontService
      .queryCatalogue(filters)
      .then((res) => {
        if (active) setResult(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load catalogue.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters]);

  const topCategories = chrome.categories.filter((c) => !c.parent_id);
  const selectedCatObj = topCategories.find((c) => c.slug === filters.categorySlug);
  const subcategories = selectedCatObj
    ? chrome.categories.filter((c) => c.parent_id === selectedCatObj.id)
    : [];

  const activeChips = [
    filters.search && { key: 'q', label: `Search: "${filters.search}"` },
    filters.categorySlug &&
      !routeCategorySlug && { key: 'category', label: `Category: ${filters.categorySlug}` },
    filters.collectionSlug &&
      !routeCollectionSlug && { key: 'collection', label: `Collection: ${filters.collectionSlug}` },
    filters.diamondType && { key: 'diamond', label: `Diamond: ${filters.diamondType}` },
    filters.shape && { key: 'shape', label: `Shape: ${filters.shape}` },
    filters.metalType && { key: 'metal', label: `Metal: ${filters.metalType}` },
    filters.metalPurity && { key: 'purity', label: `Purity: ${filters.metalPurity}` },
    filters.metalColor && { key: 'color', label: `Colour: ${filters.metalColor}` },
    filters.ringSize && { key: 'size', label: `Size: ${filters.ringSize}` },
    filters.availability && { key: 'availability', label: `Availability: ${filters.availability}` },
    searchParams.get('minPrice') && {
      key: 'minPrice',
      label: `Min ₹${searchParams.get('minPrice')}`,
    },
    searchParams.get('maxPrice') && {
      key: 'maxPrice',
      label: `Max ₹${searchParams.get('maxPrice')}`,
    },
  ].filter(Boolean);

  const filterPanel = (
    <div className="grid gap-5 text-xs">
      <div className="flex items-center justify-between border-b border-border-subtle pb-3">
        <span className="font-semibold uppercase tracking-wider">Filters</span>
        {activeChips.length > 0 && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="cursor-pointer font-semibold text-olive-700 underline"
          >
            Clear All
          </button>
        )}
      </div>

      {!routeCategorySlug && (
        <label className="grid gap-1.5 font-semibold">
          Category
          <select
            value={filters.categorySlug}
            onChange={(e) => updateParam('category', e.target.value)}
            className="rounded border border-sand-300 bg-surface-card px-2.5 py-2 font-normal"
          >
            <option value="">All Categories</option>
            {topCategories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {subcategories.length > 0 && (
        <label className="grid gap-1.5 font-semibold">
          Subcategory
          <select
            value={filters.subcategorySlug}
            onChange={(e) => updateParam('subcategory', e.target.value)}
            className="rounded border border-sand-300 bg-surface-card px-2.5 py-2 font-normal"
          >
            <option value="">All Subcategories</option>
            {subcategories.map((sc) => (
              <option key={sc.id} value={sc.slug}>
                {sc.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {!routeCollectionSlug && chrome.collections.length > 0 && (
        <label className="grid gap-1.5 font-semibold">
          Collection
          <select
            value={filters.collectionSlug}
            onChange={(e) => updateParam('collection', e.target.value)}
            className="rounded border border-sand-300 bg-surface-card px-2.5 py-2 font-normal"
          >
            <option value="">All Collections</option>
            {chrome.collections.map((col) => (
              <option key={col.id} value={col.slug}>
                {col.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="grid gap-1.5">
        <span className="font-semibold">Price Range (INR ₹)</span>
        <div className="grid grid-cols-2 gap-2">
          <input
            aria-label="Minimum price INR"
            type="number"
            min={0}
            placeholder="Min ₹"
            value={searchParams.get('minPrice') || ''}
            onChange={(e) => updateParam('minPrice', e.target.value)}
            className="rounded border border-sand-300 bg-surface-card px-2.5 py-1.5 font-normal"
          />
          <input
            aria-label="Maximum price INR"
            type="number"
            min={0}
            placeholder="Max ₹"
            value={searchParams.get('maxPrice') || ''}
            onChange={(e) => updateParam('maxPrice', e.target.value)}
            className="rounded border border-sand-300 bg-surface-card px-2.5 py-1.5 font-normal"
          />
        </div>
      </div>

      <label className="grid gap-1.5 font-semibold">
        Diamond Origin
        <select
          value={filters.diamondType}
          onChange={(e) => updateParam('diamond', e.target.value)}
          className="rounded border border-sand-300 bg-surface-card px-2.5 py-2 font-normal"
        >
          <option value="">All Diamonds</option>
          <option value="natural">Natural Diamond</option>
          <option value="lab_grown">Lab-Grown Diamond</option>
        </select>
      </label>

      {result.facets.shapes.length > 0 && (
        <label className="grid gap-1.5 font-semibold">
          Diamond Shape
          <select
            value={filters.shape}
            onChange={(e) => updateParam('shape', e.target.value)}
            className="rounded border border-sand-300 bg-surface-card px-2.5 py-2 font-normal"
          >
            <option value="">All Shapes</option>
            {result.facets.shapes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="grid gap-1.5">
        <span className="font-semibold">Carat Weight</span>
        <div className="grid grid-cols-2 gap-2">
          <input
            aria-label="Minimum carat"
            type="number"
            step="0.05"
            min={0}
            placeholder="Min ct"
            value={filters.minCarat}
            onChange={(e) => updateParam('minCarat', e.target.value)}
            className="rounded border border-sand-300 bg-surface-card px-2.5 py-1.5 font-normal"
          />
          <input
            aria-label="Maximum carat"
            type="number"
            step="0.05"
            min={0}
            placeholder="Max ct"
            value={filters.maxCarat}
            onChange={(e) => updateParam('maxCarat', e.target.value)}
            className="rounded border border-sand-300 bg-surface-card px-2.5 py-1.5 font-normal"
          />
        </div>
      </div>

      {result.facets.metals.length > 0 && (
        <label className="grid gap-1.5 font-semibold">
          Metal Type
          <select
            value={filters.metalType}
            onChange={(e) => updateParam('metal', e.target.value)}
            className="rounded border border-sand-300 bg-surface-card px-2.5 py-2 font-normal"
          >
            <option value="">All Metals</option>
            {result.facets.metals.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
      )}

      {result.facets.purities.length > 0 && (
        <label className="grid gap-1.5 font-semibold">
          Metal Purity
          <select
            value={filters.metalPurity}
            onChange={(e) => updateParam('purity', e.target.value)}
            className="rounded border border-sand-300 bg-surface-card px-2.5 py-2 font-normal"
          >
            <option value="">All Purities</option>
            {result.facets.purities.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
      )}

      {result.facets.colors.length > 0 && (
        <label className="grid gap-1.5 font-semibold">
          Metal Colour
          <select
            value={filters.metalColor}
            onChange={(e) => updateParam('color', e.target.value)}
            className="rounded border border-sand-300 bg-surface-card px-2.5 py-2 font-normal"
          >
            <option value="">All Colours</option>
            {result.facets.colors.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      )}

      {result.facets.sizes.length > 0 && (
        <label className="grid gap-1.5 font-semibold">
          Size
          <select
            value={filters.ringSize}
            onChange={(e) => updateParam('size', e.target.value)}
            className="rounded border border-sand-300 bg-surface-card px-2.5 py-2 font-normal"
          >
            <option value="">All Sizes</option>
            {result.facets.sizes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="grid gap-1.5 font-semibold">
        Availability
        <select
          value={filters.availability}
          onChange={(e) => updateParam('availability', e.target.value)}
          className="rounded border border-sand-300 bg-surface-card px-2.5 py-2 font-normal"
        >
          <option value="">All</option>
          <option value="in_stock">In Stock Now</option>
          <option value="ready_stock">Ready Stock</option>
          <option value="made_to_order">Made to Order</option>
        </select>
      </label>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-10 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <p className="eyebrow">ELORIA Catalogue</p>
          <h1 className="mt-1 text-4xl capitalize">
            {routeCollectionSlug
              ? routeCollectionSlug.replace(/-/g, ' ')
              : routeCategorySlug
                ? routeCategorySlug.replace(/-/g, ' ')
                : 'Shop All Jewellery'}
          </h1>
          <p className="mt-1 text-xs text-text-secondary">
            {result.totalCount} {result.totalCount === 1 ? 'piece' : 'pieces'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            aria-label="Search catalogue"
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              const next = new URLSearchParams(searchParams);
              if (e.target.value.trim()) next.set('q', e.target.value.trim());
              else next.delete('q');
              next.delete('page');
              setSearchParams(next, { replace: true });
            }}
            placeholder="Search name, SKU, metal..."
            className="min-h-[40px] rounded-full border border-sand-300 bg-surface-card px-4 text-xs"
          />

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="min-h-[40px] cursor-pointer rounded-full border border-taupe-400 px-4 text-xs font-semibold md:hidden"
          >
            {mobileFiltersOpen ? 'Hide Filters' : 'Filters'}
          </button>

          <select
            aria-label="Sort products"
            value={filters.sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            className="min-h-[40px] rounded border border-sand-300 bg-surface-card px-3 text-xs"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {activeChips.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => {
                if (chip.key === 'q') setSearchInput('');
                updateParam(chip.key, '');
              }}
              className="cursor-pointer rounded-full border border-sand-300 bg-surface-soft px-3 py-1 text-xs"
            >
              {chip.label} ×
            </button>
          ))}
        </div>
      )}

      {mobileFiltersOpen && (
        <div className="mt-4 rounded-lg border border-border-subtle bg-surface-card p-4 md:hidden">
          {filterPanel}
        </div>
      )}

      <div className="mt-8 grid gap-8 md:grid-cols-[240px_1fr]">
        <aside aria-label="Product filters" className="hidden md:block">
          {filterPanel}
        </aside>

        <div>
          {error && (
            <div
              role="alert"
              className="mb-4 rounded border border-error bg-surface-card p-4 text-xs text-error"
            >
              {error}
            </div>
          )}

          {loading ? (
            <p role="status" className="py-12 text-sm text-text-secondary">
              Loading ELORIA catalogue...
            </p>
          ) : result.items.length === 0 ? (
            <div className="rounded-lg border border-border-subtle bg-surface-card p-10 text-center">
              <h2 className="text-2xl">No matching pieces found</h2>
              <p className="mt-2 text-xs text-text-secondary">
                Try clearing some filters or searching a broader term.
              </p>
              {activeChips.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="mt-4 cursor-pointer rounded-full bg-olive-700 px-5 py-2 text-xs font-semibold text-ivory-50"
                >
                  Clear All Filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-4">
                {result.items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {result.totalPages > 1 && (
                <nav
                  aria-label="Catalogue pagination"
                  className="mt-10 flex items-center justify-center gap-4 text-xs"
                >
                  <button
                    type="button"
                    disabled={result.page <= 1}
                    onClick={() => updateParam('page', result.page - 1)}
                    className="cursor-pointer rounded-full border border-taupe-400 px-4 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span>
                    Page {result.page} of {result.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={result.page >= result.totalPages}
                    onClick={() => updateParam('page', result.page + 1)}
                    className="cursor-pointer rounded-full border border-taupe-400 px-4 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
