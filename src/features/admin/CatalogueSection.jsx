import { useState } from 'react';
import { EmptyState, PanelCard, StatusBadge } from '../../components/AdminUI';
import { calculateDiscountPercent, formatINR, toMinorUnits } from '../../lib/money';
import { hasPermission } from '../../lib/rbac';
import { validateImageFile, validateSlug, validateVariantPricing } from '../../lib/validators';
import { adminService } from '../../services/adminService';

export function CatalogueSection({
  actor,
  products,
  categories,
  collections,
  suppliers,
  taxConfigs = [],
  onRefresh,
  onFeedback,
}) {
  const canWrite = hasPermission(actor, 'catalogue:write');
  const canWriteSuppliers = hasPermission(actor, 'suppliers:write');
  const [subTab, setSubTab] = useState('products');
  const [busy, setBusy] = useState(false);

  // Product form
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [collectionId, setCollectionId] = useState(collections[0]?.id ?? '');
  const [supplierId, setSupplierId] = useState('');
  const [fulfilmentType, setFulfilmentType] = useState('ready_stock');
  const [diamondType, setDiamondType] = useState('natural');
  const [caratWeight, setCaratWeight] = useState('0.50');
  const [shape, setShape] = useState('Round');
  const [sku, setSku] = useState('');
  const [metalType, setMetalType] = useState('18K Gold');
  const [metalPurity, setMetalPurity] = useState('750');
  const [metalColor, setMetalColor] = useState('Yellow Gold');
  const [ringSize, setRingSize] = useState('');
  const [mrpInr, setMrpInr] = useState('85000');
  const [sellingInr, setSellingInr] = useState('79000');
  const [initialStock, setInitialStock] = useState('3');
  const [hsnCode, setHsnCode] = useState('');
  const [taxConfigId, setTaxConfigId] = useState('');

  // Image upload
  const [imageAlt, setImageAlt] = useState('');

  // Category form
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catParentId, setCatParentId] = useState('');

  // Collection form
  const [colName, setColName] = useState('');
  const [colSlug, setColSlug] = useState('');

  // Supplier form
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supCity, setSupCity] = useState('');

  const topCategories = categories.filter((c) => !c.parent_id);
  const subcategories = categories.filter((c) => c.parent_id === categoryId);

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    if (!title.trim() || !validateSlug(slug) || !sku.trim()) {
      onFeedback('error', 'Enter a product title, lowercase-hyphen slug, and SKU.');
      return;
    }
    const mrpMinor = toMinorUnits(mrpInr);
    const sellingMinor = toMinorUnits(sellingInr);
    const priceError = validateVariantPricing(mrpMinor, sellingMinor);
    if (priceError) {
      onFeedback('error', priceError);
      return;
    }
    const carat = Number(caratWeight);
    if (!Number.isFinite(carat) || carat <= 0) {
      onFeedback('error', 'Enter a valid positive carat weight.');
      return;
    }

    setBusy(true);
    try {
      await adminService.createProduct(actor, {
        title: title.trim(),
        slug: slug.trim(),
        category_id: categoryId || categories[0]?.id,
        subcategory_id: subcategoryId || null,
        collection_id: collectionId || null,
        supplier_id: supplierId || null,
        fulfilment_type: fulfilmentType,
        status: 'active',
        hsn_code: hsnCode.trim(),
        tax_config_id: taxConfigId || null,
        is_demo_seed: true,
        diamond: {
          diamond_type: diamondType,
          carat_weight: carat,
          shape: shape.trim() || 'Round',
        },
        variant: {
          sku: sku.trim().toUpperCase(),
          metal_type: metalType.trim(),
          metal_purity: metalPurity.trim(),
          metal_color: metalColor.trim(),
          ring_size: ringSize.trim() || null,
          mrp_minor: mrpMinor,
          selling_price_minor: sellingMinor,
          made_to_order_lead_days: fulfilmentType === 'made_to_order' ? 14 : null,
          initial_stock: Math.max(0, Number(initialStock) || 0),
        },
      });
      setTitle('');
      setSlug('');
      setSku('');
      onFeedback('success', 'Product, diamond attributes, variant, and initial stock saved.');
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Failed to create product');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadImage = async (productId, file) => {
    const fileError = validateImageFile(file);
    if (fileError) {
      onFeedback('error', fileError);
      return;
    }
    setBusy(true);
    try {
      await adminService.uploadProductImage(
        actor,
        productId,
        file,
        imageAlt.trim() || 'ELORIA diamond jewellery product image',
        false,
      );
      setImageAlt('');
      onFeedback('success', 'Image uploaded to Supabase Storage.');
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!catName.trim() || !validateSlug(catSlug)) {
      onFeedback('error', 'Category name and lowercase-hyphen slug are required.');
      return;
    }
    setBusy(true);
    try {
      await adminService.saveCategory(actor, {
        name: catName.trim(),
        slug: catSlug.trim(),
        parent_id: catParentId || null,
        sort_order: categories.length + 1,
        is_active: true,
      });
      setCatName('');
      setCatSlug('');
      onFeedback('success', 'Category saved.');
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Failed to save category');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCollection = async (e) => {
    e.preventDefault();
    if (!colName.trim() || !validateSlug(colSlug)) {
      onFeedback('error', 'Collection name and lowercase-hyphen slug are required.');
      return;
    }
    setBusy(true);
    try {
      await adminService.saveCollection(actor, {
        name: colName.trim(),
        slug: colSlug.trim(),
        brand_line: 'ELORIA',
        is_featured: true,
        is_active: true,
      });
      setColName('');
      setColSlug('');
      onFeedback('success', 'ELORIA collection saved.');
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Failed to save collection');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    if (!supName.trim()) {
      onFeedback('error', 'Supplier or workshop name is required.');
      return;
    }
    setBusy(true);
    try {
      await adminService.saveSupplier(actor, {
        name: supName.trim(),
        contact_person: supContact.trim(),
        email: supEmail.trim(),
        phone: supPhone.trim(),
        city: supCity.trim(),
      });
      setSupName('');
      setSupContact('');
      setSupEmail('');
      setSupPhone('');
      setSupCity('');
      onFeedback('success', 'Supplier saved.');
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Failed to save supplier');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'products', label: `Products & Images (${products.length})` },
          { id: 'categories', label: `Categories & Subcategories (${categories.length})` },
          { id: 'collections', label: `Collections / Brand Lines (${collections.length})` },
          { id: 'suppliers', label: `Dealers & Suppliers (${suppliers.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold ${
              subTab === t.id
                ? 'bg-olive-700 text-ivory-50'
                : 'border border-border-subtle bg-surface-card text-text-primary'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'products' && (
        <div className="grid gap-6">
          {canWrite && (
            <PanelCard title="Add Diamond Jewellery Product" eyebrow="Catalogue CRUD">
              <form onSubmit={handleCreateProduct} className="grid gap-3 sm:grid-cols-3">
                <label className="grid gap-1 text-xs font-medium">
                  Product Title
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Solitaire Diamond Ring"
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Slug (lowercase-hyphen)
                  <input
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="solitaire-diamond-ring"
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Category
                  <select
                    value={categoryId}
                    onChange={(e) => {
                      setCategoryId(e.target.value);
                      setSubcategoryId('');
                    }}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  >
                    {topCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Subcategory (optional)
                  <select
                    value={subcategoryId}
                    onChange={(e) => setSubcategoryId(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  >
                    <option value="">None</option>
                    {subcategories.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Product HSN Code (optional)
                  <input
                    value={hsnCode}
                    onChange={(e) => setHsnCode(e.target.value)}
                    placeholder="4-8 digits (e.g. 7113)"
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  />
                </label>
                {taxConfigs.length > 0 && (
                  <label className="grid gap-1 text-xs font-medium">
                    Product GST Rule Override (optional)
                    <select
                      value={taxConfigId}
                      onChange={(e) => setTaxConfigId(e.target.value)}
                      className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                    >
                      <option value="">Use store default active tax rule</option>
                      {taxConfigs.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({(t.gst_rate_bps / 100).toFixed(2)}%)
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="grid gap-1 text-xs font-medium">
                  Collection / Line
                  <select
                    value={collectionId}
                    onChange={(e) => setCollectionId(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  >
                    <option value="">None</option>
                    {collections.map((col) => (
                      <option key={col.id} value={col.id}>
                        {col.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Dealer / Supplier
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  >
                    <option value="">Unassigned</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Fulfilment Type
                  <select
                    value={fulfilmentType}
                    onChange={(e) => setFulfilmentType(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  >
                    <option value="ready_stock">Ready Stock</option>
                    <option value="made_to_order">Made to Order</option>
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Diamond Origin
                  <select
                    value={diamondType}
                    onChange={(e) => setDiamondType(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  >
                    <option value="natural">Natural Diamond</option>
                    <option value="lab_grown">Lab-Grown Diamond</option>
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Carat & Shape
                  <div className="flex gap-2">
                    <input
                      value={caratWeight}
                      onChange={(e) => setCaratWeight(e.target.value)}
                      className="w-20 rounded border border-sand-300 bg-surface-page px-2 py-2 text-sm"
                    />
                    <input
                      value={shape}
                      onChange={(e) => setShape(e.target.value)}
                      className="flex-1 rounded border border-sand-300 bg-surface-page px-2 py-2 text-sm"
                    />
                  </div>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Variant SKU
                  <input
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="ELR-RING-001"
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Metal & Purity
                  <div className="flex gap-2">
                    <input
                      value={metalType}
                      onChange={(e) => setMetalType(e.target.value)}
                      className="flex-1 rounded border border-sand-300 bg-surface-page px-2 py-2 text-sm"
                    />
                    <input
                      value={metalPurity}
                      onChange={(e) => setMetalPurity(e.target.value)}
                      className="w-20 rounded border border-sand-300 bg-surface-page px-2 py-2 text-sm"
                    />
                  </div>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Metal Colour & Size
                  <div className="flex gap-2">
                    <input
                      value={metalColor}
                      onChange={(e) => setMetalColor(e.target.value)}
                      className="flex-1 rounded border border-sand-300 bg-surface-page px-2 py-2 text-sm"
                    />
                    <input
                      value={ringSize}
                      onChange={(e) => setRingSize(e.target.value)}
                      placeholder="Size"
                      className="w-20 rounded border border-sand-300 bg-surface-page px-2 py-2 text-sm"
                    />
                  </div>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  MRP (INR ₹)
                  <input
                    type="number"
                    min={0}
                    value={mrpInr}
                    onChange={(e) => setMrpInr(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Selling Price (INR ₹)
                  <input
                    type="number"
                    min={0}
                    value={sellingInr}
                    onChange={(e) => setSellingInr(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Initial Stock
                  <input
                    type="number"
                    min={0}
                    value={initialStock}
                    onChange={(e) => setInitialStock(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  />
                </label>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[42px] cursor-pointer rounded-full bg-olive-700 px-6 text-xs font-semibold text-ivory-50 hover:bg-olive-800 disabled:opacity-55"
                  >
                    {busy ? 'Saving...' : 'Create Product'}
                  </button>
                </div>
              </form>
            </PanelCard>
          )}

          {products.length === 0 ? (
            <EmptyState
              title="No products created yet"
              description="Add your first diamond jewellery product above."
            />
          ) : (
            products.map((product) => (
              <PanelCard
                key={product.id}
                title={product.title}
                eyebrow={`${product.category?.name ?? 'Category'} · ${product.fulfilment_type}`}
                actions={
                  <div className="flex items-center gap-2">
                    {product.is_demo_seed && <StatusBadge label="Demo Seed" tone="accent" />}
                    <StatusBadge
                      label={product.status}
                      tone={product.status === 'active' ? 'success' : 'neutral'}
                    />
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() =>
                          void adminService
                            .updateProductStatus(
                              actor,
                              product.id,
                              product.status === 'active' ? 'archived' : 'active',
                            )
                            .then(onRefresh)
                        }
                        className="cursor-pointer rounded-full border border-taupe-400 px-3 py-1 text-xs font-semibold"
                      >
                        {product.status === 'active' ? 'Archive' : 'Activate'}
                      </button>
                    )}
                  </div>
                }
              >
                <div className="grid gap-4 text-xs">
                  {product.product_variants?.map((v) => {
                    const inv = Array.isArray(v.inventory_items)
                      ? v.inventory_items[0]
                      : v.inventory_items;
                    const discountPct = calculateDiscountPercent(
                      v.mrp_minor,
                      v.selling_price_minor,
                    );
                    return (
                      <div
                        key={v.id}
                        className="flex flex-wrap justify-between gap-2 rounded border border-border-subtle bg-surface-page px-3 py-2"
                      >
                        <span>
                          <strong>{v.sku}</strong> — {v.metal_color} {v.metal_type} (
                          {v.metal_purity}) {v.ring_size ? `· Size ${v.ring_size}` : ''}
                        </span>
                        <span>
                          MRP: {formatINR(v.mrp_minor)} · Sell:{' '}
                          <strong>{formatINR(v.selling_price_minor)}</strong>
                          {discountPct > 0 ? ` (${discountPct}% off)` : ''} · Stock:{' '}
                          <strong>{inv?.quantity_on_hand ?? 0}</strong>
                        </span>
                      </div>
                    );
                  })}

                  <div className="border-t border-border-subtle pt-3">
                    <p className="font-semibold">
                      Product Images ({product.product_images?.length ?? 0})
                    </p>
                    <div className="mt-2 flex flex-wrap gap-3">
                      {product.product_images?.map((img) => (
                        <div
                          key={img.id}
                          className="w-28 rounded border border-border-subtle bg-surface-page p-2"
                        >
                          <img
                            src={img.public_url}
                            alt={img.alt_text}
                            className="aspect-square w-full rounded object-cover"
                          />
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() =>
                                void adminService.deleteProductImage(actor, img).then(onRefresh)
                              }
                              className="mt-1 w-full cursor-pointer text-[11px] text-error underline"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    {canWrite && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <input
                          value={imageAlt}
                          onChange={(e) => setImageAlt(e.target.value)}
                          placeholder="Image alt text"
                          className="rounded border border-sand-300 bg-surface-page px-2.5 py-1.5 text-xs"
                        />
                        <label className="cursor-pointer rounded-full border border-taupe-400 px-3 py-1.5 text-xs font-semibold hover:bg-surface-soft">
                          Upload Image
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/avif"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handleUploadImage(product.id, file);
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              </PanelCard>
            ))
          )}
        </div>
      )}

      {subTab === 'categories' && (
        <PanelCard title="Categories & Subcategories" eyebrow="Taxonomy">
          <div className="grid gap-4">
            <div className="grid gap-2 text-xs">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="flex justify-between rounded border border-border-subtle bg-surface-page px-3 py-2"
                >
                  <span>
                    {c.parent_id ? '↳ ' : ''}
                    <strong>{c.name}</strong> ({c.slug})
                  </span>
                  <StatusBadge label={c.is_active ? 'Active' : 'Inactive'} />
                </div>
              ))}
            </div>
            {canWrite && (
              <form
                onSubmit={handleSaveCategory}
                className="grid gap-3 sm:grid-cols-4 sm:items-end"
              >
                <label className="grid gap-1 text-xs font-medium">
                  Name
                  <input
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Slug
                  <input
                    value={catSlug}
                    onChange={(e) => setCatSlug(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Parent Category
                  <select
                    value={catParentId}
                    onChange={(e) => setCatParentId(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  >
                    <option value="">Top-level Category</option>
                    {topCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] cursor-pointer rounded-full bg-olive-700 px-4 text-xs font-semibold text-ivory-50"
                >
                  Save Category
                </button>
              </form>
            )}
          </div>
        </PanelCard>
      )}

      {subTab === 'collections' && (
        <PanelCard title="ELORIA Collections / Brand Lines" eyebrow="Single-Brand Lines">
          <div className="grid gap-4">
            <div className="grid gap-2 text-xs">
              {collections.map((col) => (
                <div
                  key={col.id}
                  className="flex justify-between rounded border border-border-subtle bg-surface-page px-3 py-2"
                >
                  <span>
                    <strong>{col.name}</strong> ({col.slug}) — {col.brand_line}
                  </span>
                  <StatusBadge label={col.is_featured ? 'Featured' : 'Standard'} />
                </div>
              ))}
            </div>
            {canWrite && (
              <form
                onSubmit={handleSaveCollection}
                className="grid gap-3 sm:grid-cols-3 sm:items-end"
              >
                <label className="grid gap-1 text-xs font-medium">
                  Collection Name
                  <input
                    value={colName}
                    onChange={(e) => setColName(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Slug
                  <input
                    value={colSlug}
                    onChange={(e) => setColSlug(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] cursor-pointer rounded-full bg-olive-700 px-4 text-xs font-semibold text-ivory-50"
                >
                  Save Collection
                </button>
              </form>
            )}
          </div>
        </PanelCard>
      )}

      {subTab === 'suppliers' && (
        <PanelCard title="Jewellery Dealers & Suppliers" eyebrow="Supply Chain">
          <div className="grid gap-4">
            {suppliers.length === 0 ? (
              <EmptyState
                title="No suppliers recorded"
                description="Add workshops or diamond suppliers below."
              />
            ) : (
              <div className="grid gap-2 text-xs">
                {suppliers.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap justify-between gap-2 rounded border border-border-subtle bg-surface-page px-3 py-2"
                  >
                    <span>
                      <strong>{s.name}</strong> {s.contact_person ? `· ${s.contact_person}` : ''}{' '}
                      {s.city ? `· ${s.city}` : ''}
                    </span>
                    <span className="text-text-secondary">
                      {s.email} {s.phone}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {canWriteSuppliers && (
              <form onSubmit={handleSaveSupplier} className="grid gap-3 sm:grid-cols-3">
                <input
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="Supplier / Workshop Name"
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                />
                <input
                  value={supContact}
                  onChange={(e) => setSupContact(e.target.value)}
                  placeholder="Contact Person"
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                />
                <input
                  value={supEmail}
                  onChange={(e) => setSupEmail(e.target.value)}
                  placeholder="Email"
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                />
                <input
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  placeholder="Phone"
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                />
                <input
                  value={supCity}
                  onChange={(e) => setSupCity(e.target.value)}
                  placeholder="City"
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] cursor-pointer rounded-full bg-olive-700 px-4 text-xs font-semibold text-ivory-50"
                >
                  Add Supplier
                </button>
              </form>
            )}
          </div>
        </PanelCard>
      )}
    </div>
  );
}
