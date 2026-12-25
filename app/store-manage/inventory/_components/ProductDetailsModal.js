'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import DOMPurify from 'dompurify';
import S3Image from '../../../components/S3Image';
import { PageLoader } from '../../../components/ui/Loader';
import { apiError } from '../../../utils/apiError';
import productApi from './api';
import { brandOf } from './brand';
import {
  Modal, StatusBadge, StockBadge, PriceCell, STATUS, btn, inr, fmtDate, discountPct, variantLabel,
  canArchive, canSubmit,
} from './productUi';

function Fact({ label, children }) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-gray-900 break-words">{children || '—'}</dd>
    </div>
  );
}

function Gallery({ images, title }) {
  const list = [images?.thumbnail_image, ...(images?.gallery_images || [])].filter(Boolean);
  const [active, setActive] = useState(0);
  if (!list.length) {
    return <div className="flex aspect-square w-full items-center justify-center rounded-lg bg-gray-100 text-sm text-gray-400">No photos</div>;
  }
  const current = list[Math.min(active, list.length - 1)];
  return (
    <div>
      <div className="aspect-square w-full overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
        <S3Image key={current} src={current} alt={title} width={480} height={480} className="h-full w-full" />
      </div>
      {list.length > 1 && (
        <div className="mt-2 grid grid-cols-5 gap-2">
          {list.map((src, i) => (
            <button
              key={src + i}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show photo ${i + 1}`}
              className={`aspect-square overflow-hidden rounded-md border-2 !p-0 ${i === active ? 'border-primary' : 'border-transparent hover:border-gray-300'}`}
            >
              <S3Image src={src} alt="" width={80} height={80} className="h-full w-full" />
            </button>
          ))}
        </div>
      )}
      <p className="mt-1 text-xs text-gray-500">{list.length} photo{list.length === 1 ? '' : 's'} · the first one is the cover</p>
    </div>
  );
}

/**
 * Everything about one listing. Loads its own data; the page passes the
 * actions (edit link, quick price & stock, archive, publish).
 */
export default function ProductDetailsModal({ productId, editHref, onClose, onQuickEdit, onStatus }) {
  const [product, setProduct] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    productApi.details(productId)
      .then((p) => live && setProduct(p))
      .catch((err) => live && setError(apiError(err, 'Could not load this product')));
    return () => { live = false; };
  }, [productId]);

  const title = product?.descriptions?.find((d) => d.language === 'en')?.title || product?.descriptions?.[0]?.title;
  const description = product?.descriptions?.find((d) => d.language === 'en')?.description || product?.descriptions?.[0]?.description;
  const combos = product?.combinations || [];
  const variable = combos.length > 0;
  const lowAt = product?.low_stock_threshold ?? 5;
  const stock = variable ? combos.reduce((s, c) => s + (c.stock || 0), 0) : product?.meta?.stock;
  const hasDetails = Boolean(product?.price?.mrp);
  const prices = variable ? combos.map((c) => c.price).filter((n) => n != null) : [];
  const priceSummary = hasDetails ? {
    mrp: product.price.mrp,
    selling_price: variable ? Math.min(...prices) : product.price.selling_price,
    max: variable ? Math.max(...prices) : null,
  } : null;
  const brand = product?.meta?.brand_details || {};
  const said = product ? brandOf(product) : {};
  const attrs = (product?.meta?.attributes || []).filter((a) => a?.name);

  const footer = product ? (
    <>
      {canArchive(product.status) && (
        <button type="button" className={btn.secondary} onClick={() => onStatus(product, 'archived')}>Archive</button>
      )}
      {canSubmit(product.status) && hasDetails && (
        <button type="button" className={btn.secondary} onClick={() => onStatus(product, 'in-review')}>Publish</button>
      )}
      {hasDetails && (
        <button type="button" className={btn.secondary} onClick={() => onQuickEdit(product)}>Update price &amp; stock</button>
      )}
      <Link href={editHref.replace('/edit/', '/story/')} className={btn.secondary}>Product story</Link>
      <Link href={editHref} className={btn.primary}>Edit product</Link>
    </>
  ) : null;

  return (
    <Modal
      title={product ? (title || 'Untitled product') : 'Product details'}
      labelId="product-details-title"
      subtitle={product ? (
        <span className="flex flex-wrap items-center gap-2">
          <StatusBadge status={product.status} />
          <span>Product ID {product.product_id}</span>
          {product.snapzo_sku && <span>· Oykloom SKU {product.snapzo_sku}</span>}
        </span>
      ) : null}
      onClose={onClose}
      footer={footer}
      size="max-w-5xl"
    >
      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
      ) : !product ? (
        <PageLoader label="Loading product…" />
      ) : (
        <div className="space-y-6">
          <div className={`rounded-md px-3 py-2 text-sm ${STATUS[product.status]?.tone || 'bg-gray-100 text-gray-700'}`}>
            {STATUS[product.status]?.help || 'Status unknown.'}
          </div>

          <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Gallery images={product.images} title={title} />

            <div className="space-y-5">
              <div className="rounded-lg border border-gray-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-xs text-gray-500">{variable ? 'Selling price (by variant)' : 'Selling price'}</div>
                    {priceSummary ? <PriceCell price={priceSummary} large /> : <div className="text-sm text-gray-500">Price not set yet</div>}
                    {product.price?.wdrp ? <div className="mt-1 text-xs text-gray-500">WDRP {inr(product.price.wdrp)}</div> : null}
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-gray-500">In stock</div>
                    <div className="text-2xl font-semibold text-gray-900">{hasDetails ? (stock ?? 0) : '—'}</div>
                    {hasDetails && <StockBadge stock={stock ?? 0} low={stock > 0 && stock <= lowAt} />}
                    {variable && (
                      <div className="mt-1 text-xs text-gray-500">
                        {combos.filter((c) => c.stock > 0).length} of {combos.length} variants in stock
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                <Fact label="Category">{product.category_path?.map((c) => c.name).join(' › ')}</Fact>
                <Fact label="Brand">{said.noBrand ? 'No brand' : said.brand}</Fact>
                <Fact label="Condition"><span className="capitalize">{product.condition}</span></Fact>
                <Fact label="Manufacturer">{brand.manufacturer}</Fact>
                <Fact label="Packer">{brand.packer}</Fact>
                <Fact label="Weight">{product.meta?.weight ? `${product.meta.weight} g` : null}</Fact>
                <Fact label="Catalogue SKU">{product.unified_sku}</Fact>
                <Fact label="Listed on">{fmtDate(product.createdAt)}</Fact>
                <Fact label="Last updated">{fmtDate(product.updatedAt, true)}</Fact>
              </dl>

              {attrs.length > 0 && (
                <div>
                  <h3 className="!text-sm font-semibold text-gray-800">Attributes</h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {attrs.map((a) => (
                      <span key={a.name} className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs text-gray-700">
                        <span className="text-gray-500">{a.name}:</span> <span className="font-medium">{a.value || '—'}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {variable && (
            <div>
              <h3 className="!text-sm font-semibold text-gray-800">Variants ({combos.length})</h3>
              <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 text-left text-xs uppercase text-gray-600">
                    <tr>
                      <th className="px-3 py-2">Variant</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2 text-right">Price</th>
                      <th className="px-3 py-2 text-right">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {combos.map((c) => (
                      <tr key={c._id}>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            {c.imageUrl?.[0] ? (
                              <S3Image src={c.imageUrl[0]} alt="" width={32} height={32} className="h-8 w-8 overflow-hidden rounded" />
                            ) : null}
                            <span className="text-gray-900">{variantLabel(c.variant)}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-xs text-gray-500">{c.sku || '—'}</td>
                        <td className="px-3 py-2 text-right">
                          {inr(c.price)}
                          {discountPct(product.price?.mrp, c.price) > 0 && (
                            <span className="ml-1 text-xs text-green-700">{discountPct(product.price.mrp, c.price)}% off</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <span className="mr-2">{c.stock ?? 0}</span>
                          <StockBadge stock={c.stock ?? 0} low={c.stock > 0 && c.stock <= lowAt} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div>
            <h3 className="!text-sm font-semibold text-gray-800">Description</h3>
            {description && /<\/?[a-zA-Z][^>]*>/.test(description) ? (
              <div
                className="prose prose-sm mt-2 max-w-none rounded-lg bg-gray-50 p-4 text-sm text-gray-700"
                // older descriptions hold HTML: sanitised before it is shown
                // eslint-disable-next-line react/no-danger
                dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(description) }}
              />
            ) : description ? (
              <div className="mt-2 whitespace-pre-line rounded-lg bg-gray-50 p-4 text-sm text-gray-700">{description}</div>
            ) : (
              <p className="mt-2 text-sm text-gray-500">No description yet. Add one from Edit product.</p>
            )}
          </div>

          {!hasDetails && (
            <div className="rounded-md border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">
              This listing has no price or stock yet. Open <strong>Edit product</strong> to finish it.
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
