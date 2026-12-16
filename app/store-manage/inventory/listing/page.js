'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@iconify/react';
import { useSession } from 'next-auth/react';
import S3Image from '../../../components/S3Image';
import { Spinner, TableSkeleton } from '../../../components/ui/Loader';
import { apiError } from '../../../utils/apiError';
import { addProductHref } from '../../../utils/sellerLinks';
import productApi from '../_components/api';
import ProductDetailsModal from '../_components/ProductDetailsModal';
import QuickInventoryModal from '../_components/QuickInventoryModal';
import {
  TABS, STATUS, StatusBadge, StockBadge, PriceCell, btn, fmtDate, canArchive, canSubmit, canDelete, liveAt, tipOf,
} from '../_components/productUi';

const PAGE_SIZE = 20;
const select = 'rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-700 focus:border-primary focus:outline-none';

function editHref(session, productId) {
  // The [sellerid] URL segment is cosmetic: the API knows the seller from the login.
  return addProductHref(session).replace(/\/add$/, `/edit/${productId}`);
}

/** CSV cell: quote everything, double inner quotes, and defuse spreadsheet formulas. */
const csvCell = (v) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

function RowMenu({ product, onView, onQuickEdit, onStatus, onDelete, href }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const item = 'block w-full text-left !px-3 !py-2 text-sm text-gray-700 hover:bg-gray-50';
  const run = (fn) => () => { setOpen(false); fn(); };

  return (
    <div ref={ref} className="relative inline-block text-left">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More actions"
        onClick={() => setOpen((o) => !o)}
        className="rounded-md !p-1.5 text-gray-600 hover:bg-gray-100"
      >
        <Icon icon="mdi:dots-vertical" width="18" height="18" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-1 w-52 overflow-hidden rounded-md border border-gray-200 bg-white py-1 shadow-lg">
          <button type="button" role="menuitem" className={item} onClick={run(onView)}>View details</button>
          <Link role="menuitem" href={href} className={item} onClick={() => setOpen(false)}>Edit product</Link>
          <Link role="menuitem" href={href.replace('/edit/', '/story/')} className={item} onClick={() => setOpen(false)}>Product story</Link>
          {product.complete && (
            <button type="button" role="menuitem" className={item} onClick={run(onQuickEdit)}>Update price &amp; stock</button>
          )}
          {canSubmit(product.status) && product.complete && (
            <button type="button" role="menuitem" className={item} onClick={run(() => onStatus(product, 'in-review'))}>Publish</button>
          )}
          {canArchive(product.status) && (
            <button type="button" role="menuitem" className={item} onClick={run(() => onStatus(product, 'archived'))}>Archive</button>
          )}
          {canDelete(product.status) && (
            <button type="button" role="menuitem" className={`${item} !text-red-700 hover:!bg-red-50`} onClick={run(() => onDelete(product))}>Delete</button>
          )}
        </div>
      )}
    </div>
  );
}

export default function ProductListing() {
  const { data: session, status: authStatus } = useSession();

  const [tab, setTab] = useState('all');
  const [category, setCategory] = useState('');
  const [stock, setStock] = useState('');
  const [sort, setSort] = useState('newest');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null); // { tone: 'ok' | 'error', text }
  const [viewing, setViewing] = useState(null);
  const [quickEdit, setQuickEdit] = useState(null);
  const [busy, setBusy] = useState(null);
  const [exporting, setExporting] = useState(false);

  // A message from the add-product flow ("Saved. Your product is live.").
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('oykloom-listing-flash') || 'null');
      sessionStorage.removeItem('oykloom-listing-flash');
      if (saved?.text) setNotice({ tone: saved.tone === 'error' ? 'error' : 'ok', text: saved.text });
    } catch { /* nothing to show */ }
  }, []);

  // Deep links from elsewhere in the panel: ?status=draft, ?stock=low
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('status') && STATUS[params.get('status')]) setTab(params.get('status'));
    if (['in', 'low', 'out'].includes(params.get('stock'))) setStock(params.get('stock'));
  }, []);

  // Search waits for the seller to stop typing.
  useEffect(() => {
    const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const params = useCallback((extra = {}) => ({
    status: tab === 'all' ? undefined : tab,
    category: category || undefined,
    stock: stock || undefined,
    sort,
    q: q || undefined,
    ...extra,
  }), [tab, category, stock, sort, q]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await productApi.list(params({ page, limit: PAGE_SIZE })));
    } catch (err) {
      setError(apiError(err, 'Could not load your products'));
    } finally {
      setLoading(false);
    }
  }, [params, page]);

  useEffect(() => {
    if (authStatus === 'authenticated') load();
  }, [authStatus, load]);

  // While listings are being checked, refresh quietly so they move to Live on their own.
  const checking = (data?.products || []).some((p) => p.status === 'in-review' && p.review?.state === 'checking');
  const polls = useRef(0);
  useEffect(() => {
    if (!checking) { polls.current = 0; return undefined; }
    if (polls.current >= 20) return undefined;
    const t = setTimeout(async () => {
      polls.current += 1;
      try { setData(await productApi.list(params({ page, limit: PAGE_SIZE }))); } catch { /* the next full load shows errors */ }
    }, 4000);
    return () => clearTimeout(t);
  }, [checking, data, params, page]);

  const flash = (tone, text) => {
    setNotice({ tone, text });
    if (tone === 'ok') setTimeout(() => setNotice((n) => (n?.text === text ? null : n)), 5000);
  };

  const changeStatus = async (product, next) => {
    const title = product.title || product.descriptions?.[0]?.title || product.product_id;
    if (next === 'archived' && product.status === 'published'
      && !window.confirm(`Archive “${title}”? Buyers won’t see it until you publish it again.`)) return;
    setBusy(product.product_id);
    try {
      const res = await productApi.setStatus(product.product_id, next);
      flash('ok', `${title}: ${res.message}`);
      setViewing(null);
      await load();
    } catch (err) {
      flash('error', apiError(err, 'Could not change the status'));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (product) => {
    const title = product.title || product.product_id;
    if (!window.confirm(`Delete “${title}”? It disappears from your listings.`)) return;
    setBusy(product.product_id);
    try {
      await productApi.remove(product.product_id);
      flash('ok', `${title} deleted`);
      await load();
    } catch (err) {
      flash('error', apiError(err, 'Could not delete the product'));
    } finally {
      setBusy(null);
    }
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const rows = [];
      for (let p = 1; p <= 50; p += 1) {
        const chunk = await productApi.list(params({ page: p, limit: 100 }));
        rows.push(...chunk.products);
        if (p >= chunk.pagination.pages) break;
      }
      const header = ['Product ID', 'Oykloom SKU', 'Catalogue SKU', 'Title', 'Category', 'Brand', 'Status', 'MRP', 'Selling price', 'Max variant price', 'Stock', 'Variants', 'Listed on', 'Last updated'];
      const lines = rows.map((r) => [
        r.product_id, r.snapzo_sku, r.unified_sku, r.title, r.category?.name, r.brand, STATUS[r.status]?.label || r.status,
        r.price?.mrp, r.price?.selling_price, r.price?.max, r.stock, r.variants || '', fmtDate(r.createdAt), fmtDate(r.updatedAt),
      ].map(csvCell).join(','));
      const blob = new Blob([`﻿${[header.map(csvCell).join(','), ...lines].join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `oykloom-products-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      flash('ok', `Exported ${rows.length} product${rows.length === 1 ? '' : 's'}`);
    } catch (err) {
      flash('error', apiError(err, 'Could not export your products'));
    } finally {
      setExporting(false);
    }
  };

  const counts = data?.counts || {};
  const products = data?.products || [];
  const pg = data?.pagination;
  const filtered = Boolean(category || stock || q);

  return (
    <div className="mx-auto max-w-7xl p-3">
      {/* Header with tabs */}
      <div className="mb-4 rounded-lg border border-gray-300 bg-white px-3 py-2 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center">
            <Icon icon="system-uicons:box-open" className="mr-1 text-blue-600" width="34" height="34" />
            <h1 className="!text-lg font-semibold">Products</h1>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={exportCsv} disabled={exporting || !counts.all} className={btn.secondary}>
              {exporting ? <Spinner size={14} /> : <Icon icon="mdi:download" width="16" />}
              Export CSV
            </button>
            <Link href={addProductHref(session)} className={btn.primary}>
              <Icon icon="mdi:plus" width="16" /> Add product
            </Link>
          </div>
        </div>
        <div className="mt-2 flex gap-1 overflow-x-auto border-t border-gray-100 pt-2" role="tablist">
          {TABS.map((t) => {
            const active = tab === t.key;
            const n = counts[t.key] ?? 0;
            if (t.key !== 'all' && t.key !== 'published' && t.key !== 'draft' && n === 0 && !active) return null;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => { setTab(t.key); setPage(1); }}
                className={`whitespace-nowrap rounded-md !px-3 !py-1.5 text-sm font-semibold ${active ? 'bg-primary-light text-primary' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-800'}`}
              >
                {t.label} <span className={`ml-1 rounded-full px-1.5 text-xs ${active ? 'bg-white text-primary' : 'bg-gray-100 text-gray-600'}`}>{n}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters and search */}
      <div className="mb-4 rounded-lg border border-gray-100 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm text-gray-500">Filter by:</span>
          <select aria-label="Category" className={select} value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="">All categories</option>
            {(data?.categories || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
          <select aria-label="Stock" className={select} value={stock} onChange={(e) => { setStock(e.target.value); setPage(1); }}>
            <option value="">Any stock</option>
            <option value="in">In stock</option>
            <option value="low">Low stock (≤ {data?.lowStockThreshold ?? 5})</option>
            <option value="out">Out of stock</option>
          </select>
          <select aria-label="Sort" className={select} value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="updated">Recently updated</option>
          </select>
          {filtered && (
            <button type="button" className="text-xs font-medium text-primary hover:underline !px-1" onClick={() => { setCategory(''); setStock(''); setSearch(''); setPage(1); }}>
              Clear filters
            </button>
          )}
          <div className="flex-1" />
          <div className="relative w-full sm:w-80">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-md border border-gray-300 py-1.5 pl-8 pr-3 text-xs focus:border-primary focus:outline-none"
              placeholder="Search by name, brand, SKU or product ID"
              aria-label="Search products"
            />
            <Icon icon="mdi:magnify" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" width="16" />
          </div>
        </div>
      </div>

      {notice && (
        <div role="status" className={`mb-4 flex items-start justify-between gap-3 rounded-md border px-4 py-2.5 text-sm ${notice.tone === 'ok' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
          <span>{notice.text}</span>
          <button type="button" aria-label="Dismiss" className="!p-0 text-current opacity-70 hover:opacity-100" onClick={() => setNotice(null)}>✕</button>
        </div>
      )}

      {/* Products table */}
      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
        {error ? (
          <div className="flex flex-col items-center gap-3 p-8 text-center text-sm text-red-600">
            {error}
            <button type="button" className={btn.secondary} onClick={load}>Try again</button>
          </div>
        ) : loading && !data ? (
          <TableSkeleton rows={6} cols={6} />
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center gap-3 p-10 text-center">
            <Icon icon="system-uicons:box-open" width="40" className="text-gray-300" />
            <p className="text-sm text-gray-600">
              {counts.all === 0 ? 'You haven’t listed any products yet.' : 'No products match these filters.'}
            </p>
            {counts.all === 0 ? (
              <Link href={addProductHref(session)} className={btn.primary}>Add your first product</Link>
            ) : (
              <button type="button" className={btn.secondary} onClick={() => { setTab('all'); setCategory(''); setStock(''); setSearch(''); setPage(1); }}>Show all products</button>
            )}
          </div>
        ) : (
          <table className={`min-w-full text-left text-sm text-gray-600 ${loading ? 'opacity-60' : ''}`}>
            <thead className="border-b border-gray-200 bg-gray-100 text-xs uppercase text-gray-700">
              <tr>
                <th className="p-2 pl-3">Product</th>
                <th className="p-2">Status</th>
                <th className="p-2">Price</th>
                <th className="p-2">Stock</th>
                <th className="p-2">SKU</th>
                <th className="p-2">Updated</th>
                <th className="p-2 pr-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr
                  key={p._id}
                  className="cursor-pointer border-t border-gray-200 hover:bg-gray-50"
                  onClick={() => setViewing(p)}
                >
                  <td className="p-2 pl-3">
                    <div className="flex items-center gap-3">
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md border border-gray-200 bg-gray-50">
                        {p.thumbnail
                          ? <S3Image src={p.thumbnail} alt={p.title || ''} width={56} height={56} className="h-full w-full" />
                          : <div className="flex h-full w-full items-center justify-center text-[10px] text-gray-400">No photo</div>}
                      </div>
                      <div className="min-w-0 max-w-[18rem]">
                        <div className="truncate font-medium text-gray-900 hover:text-primary" title={p.title || ''}>{p.title || 'Untitled product'}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1">
                          {p.category?.name && <span className="rounded-full border border-gray-300 bg-gray-50 px-2 text-[11px] text-gray-600">{p.category.name}</span>}
                          {p.variants > 0 && <span className="rounded-full bg-indigo-50 px-2 text-[11px] text-indigo-700">{p.variants} variants</span>}
                          {p.brand && <span className="text-[11px] text-gray-500">{p.brand}</span>}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="p-2">
                    <StatusBadge status={p.status} />
                    {!p.complete && <div className="mt-1 text-[11px] text-yellow-700">Details missing</div>}
                    {p.complete && p.status === 'in-review' && p.review?.state && (
                      <div className="mt-1 max-w-[12rem] text-[11px] text-gray-600">
                        {p.review.state === 'scheduled' && p.review.live_at
                          ? `Checked. Goes live ${liveAt(p.review.live_at)}`
                          : { checking: 'Checking now…', seller: 'Goes live when your seller account is approved', team: 'Oykloom’s team is taking a look' }[p.review.state] || ''}
                      </div>
                    )}
                    {p.status === 'published' && p.review?.warnings?.length > 0 && (
                      <div className="mt-1 max-w-[12rem] text-[11px] text-amber-800" title={p.review.warnings.map((w) => w.text).join('\n')}>
                        {tipOf(p.review.warnings)}
                      </div>
                    )}
                    {p.status === 'varification_failed' && p.review?.reasons?.length > 0 && (
                      <div className="mt-1 max-w-[12rem] text-[11px] text-red-700" title={p.review.reasons.join('\n')}>
                        {p.review.reasons[0]}{p.review.reasons.length > 1 ? ` (+${p.review.reasons.length - 1} more)` : ''}
                      </div>
                    )}
                  </td>
                  <td className="p-2"><PriceCell price={p.complete ? p.price : null} /></td>
                  <td className="p-2">
                    {p.complete ? (
                      <div className="leading-tight">
                        <span className="font-semibold text-gray-900">{p.stock}</span>
                        <StockBadge stock={p.stock} low={p.low_stock} className="ml-1.5" />
                        {p.variants > 0 && <div className="text-[11px] text-gray-500">{p.variants_in_stock} of {p.variants} variants</div>}
                      </div>
                    ) : <span className="text-xs text-gray-400">Not set</span>}
                  </td>
                  <td className="p-2 text-xs">
                    <div className="text-gray-900">{p.snapzo_sku || '—'}</div>
                    <div className="text-gray-500">{p.product_id}</div>
                  </td>
                  <td className="whitespace-nowrap p-2 text-xs text-gray-500">{fmtDate(p.updatedAt)}</td>
                  <td className="p-2 pr-3" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1">
                      {busy === p.product_id ? <Spinner size={16} /> : null}
                      <Link href={editHref(session, p.product_id)} className={`${btn.secondary} !px-2.5 !py-1 text-xs`}>
                        <Icon icon="mdi:pencil-outline" width="14" /> Edit
                      </Link>
                      <RowMenu
                        product={p}
                        href={editHref(session, p.product_id)}
                        onView={() => setViewing(p)}
                        onQuickEdit={() => setQuickEdit(p)}
                        onStatus={changeStatus}
                        onDelete={remove}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pg && pg.total > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600">
          <span>
            Showing {(pg.page - 1) * pg.limit + 1}–{Math.min(pg.page * pg.limit, pg.total)} of {pg.total}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" className={btn.secondary} disabled={pg.page <= 1 || loading} onClick={() => setPage((n) => n - 1)}>Previous</button>
            <span className="text-xs">Page {pg.page} of {pg.pages}</span>
            <button type="button" className={btn.secondary} disabled={pg.page >= pg.pages || loading} onClick={() => setPage((n) => n + 1)}>Next</button>
          </div>
        </div>
      )}

      {viewing && (
        <ProductDetailsModal
          productId={viewing.product_id}
          editHref={editHref(session, viewing.product_id)}
          onClose={() => setViewing(null)}
          onQuickEdit={() => { setQuickEdit(viewing); setViewing(null); }}
          onStatus={(product, next) => changeStatus({ ...viewing, ...product, title: viewing.title }, next)}
        />
      )}

      {quickEdit && (
        <QuickInventoryModal
          productId={quickEdit.product_id}
          title={quickEdit.title}
          onClose={() => setQuickEdit(null)}
          onSaved={(_, message) => {
            flash('ok', `${quickEdit.title || quickEdit.product_id}: ${message || 'saved'}`);
            setQuickEdit(null);
            load();
          }}
        />
      )}
    </div>
  );
}
