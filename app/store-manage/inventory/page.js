'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@iconify/react';
import { useSession } from 'next-auth/react';
import S3Image from '../../components/S3Image';
import { Spinner, TableSkeleton } from '../../components/ui/Loader';
import { apiError } from '../../utils/apiError';
import { addProductHref } from '../../utils/sellerLinks';
import productApi from './_components/api';
import { StatusBadge, StockBadge, btn, inr } from './_components/productUi';

const PAGE_SIZE = 25;
const select = 'rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-700 focus:border-primary focus:outline-none';

const STOCK_TABS = [
  { id: '', label: 'All' },
  { id: 'low', label: 'Low stock' },
  { id: 'out', label: 'Out of stock' },
  { id: 'in', label: 'In stock' },
];

const SORTS = [
  { id: 'stock_asc', label: 'Lowest stock first' },
  { id: 'stock_desc', label: 'Highest stock first' },
  { id: 'title', label: 'Name (A–Z)' },
  { id: 'updated', label: 'Recently updated' },
];

const STATUS_FILTERS = [
  { id: '', label: 'All except archived' },
  { id: 'published', label: 'Live' },
  { id: 'in-review', label: 'In review' },
  { id: 'draft', label: 'Draft' },
  { id: 'varification_failed', label: 'Needs fixing' },
  { id: 'suspended', label: 'Suspended' },
  { id: 'archived', label: 'Archived' },
];

const editHref = (session, productId) => addProductHref(session).replace(/\/add$/, `/edit/${productId}`);

/** '' when the value is a valid stock count, otherwise the problem. */
const stockError = (v) => (/^\d{1,6}$/.test(String(v).trim()) ? '' : 'Whole number, 0 or more');

function Card({ label, value, tone = 'text-gray-900', hint, onClick, active }) {
  const body = (
    <>
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`mt-1 text-xl font-semibold ${tone}`}>{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-gray-400">{hint}</div>}
    </>
  );
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg border bg-white !p-3 text-left transition-colors hover:border-primary ${active ? 'border-primary ring-1 ring-primary' : 'border-gray-200'}`}
    >
      {body}
    </button>
  ) : (
    <div className="rounded-lg border border-gray-200 bg-white p-3">{body}</div>
  );
}

export default function InventoryPage() {
  const { data: session } = useSession();
  const [filters, setFilters] = useState({ stock: '', status: '', sort: 'stock_asc', q: '' });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [edits, setEdits] = useState({}); // row key -> typed stock
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null); // { tone, text }

  // Deep links: /store-manage/inventory?stock=out, ?q=<product title> (from Advertising)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const stock = params.get('stock');
    if (['low', 'out', 'in'].includes(stock)) setFilters((f) => ({ ...f, stock }));
    const q = (params.get('q') || '').trim().slice(0, 80);
    if (q) setSearch(q);
  }, []);

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === search.trim() ? f : { ...f, q: search.trim() }));
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: PAGE_SIZE, sort: filters.sort };
      if (filters.stock) params.stock = filters.stock;
      if (filters.status) params.status = filters.status;
      if (filters.q) params.q = filters.q;
      setData(await productApi.inventory(params));
    } catch (err) {
      setError(apiError(err, 'Could not load your stock'));
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => { load(); }, [load]);

  const setFilter = (key, value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const rows = data?.rows || [];
  const summary = data?.summary;
  const pages = data?.pagination?.pages || 1;
  const lowAt = data?.lowStockThreshold ?? 5;

  const changed = useMemo(() => rows.filter((r) => edits[r.key] !== undefined && String(edits[r.key]).trim() !== String(r.stock)), [rows, edits]);
  const invalid = changed.some((r) => stockError(edits[r.key]));

  const setStock = (row, value) => setEdits((e) => ({ ...e, [row.key]: value }));
  const step = (row, delta) => {
    const current = edits[row.key] !== undefined && !stockError(edits[row.key]) ? Number(edits[row.key]) : row.stock;
    setStock(row, String(Math.max(0, current + delta)));
  };
  const discard = (row) => setEdits((e) => {
    const next = { ...e };
    delete next[row.key];
    return next;
  });

  /** Saves the given rows, one request per product (variants of one product go together). */
  const save = async (list) => {
    if (!list.length || list.some((r) => stockError(edits[r.key]))) return;
    setSaving(true);
    setNotice(null);
    const byProduct = new Map();
    for (const r of list) {
      if (!byProduct.has(r.product_id)) byProduct.set(r.product_id, []);
      byProduct.get(r.product_id).push(r);
    }
    const failed = [];
    let saved = 0;
    for (const [productId, items] of byProduct) {
      const body = items[0].combination_id
        ? { combinations: items.map((r) => ({ _id: r.combination_id, stock: Number(edits[r.key]) })) }
        : { stock: Number(edits[items[0].key]) };
      try {
        await productApi.updateInventory(productId, body);
        saved += items.length;
        setEdits((e) => {
          const next = { ...e };
          for (const r of items) delete next[r.key];
          return next;
        });
      } catch (err) {
        failed.push(`${items[0].title}: ${apiError(err, 'not saved')}`);
      }
    }
    setSaving(false);
    setNotice(failed.length
      ? { tone: 'error', text: `${saved ? `Saved ${saved}. ` : ''}Could not save ${failed.join('; ')}` }
      : { tone: 'success', text: `Stock updated for ${saved} item${saved === 1 ? '' : 's'}. Buyers see it within about a minute.` });
    load();
  };

  return (
    <div className="p-3 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-2 mb-4 border border-gray-300 bg-white shadow-sm rounded-lg px-3 py-2">
        <div className="flex items-center pr-3">
          <Icon icon="solar:box-linear" className="text-blue-600 mr-1" width="34" height="34" />
          <div>
            <h1 className="!text-lg font-semibold leading-tight">Inventory</h1>
            <p className="text-xs text-gray-500">Stock for every product and variant you sell</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/store-manage/inventory/listing" className={btn.secondary}>All listings</Link>
          <Link href={addProductHref(session)} className={btn.primary}>
            <Icon icon="solar:add-circle-linear" width="16" height="16" className="mr-1 inline" />Add product
          </Link>
        </div>
      </div>

      {summary?.live_out_of_stock > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <span>
            <Icon icon="solar:danger-triangle-linear" className="mr-1 inline" width="16" height="16" />
            {summary.live_out_of_stock === 1 ? '1 live item is' : `${summary.live_out_of_stock} live items are`} out of stock, so buyers can’t order {summary.live_out_of_stock === 1 ? 'it' : 'them'}.
          </span>
          {filters.stock !== 'out' && (
            <button type="button" onClick={() => setFilter('stock', 'out')} className="font-medium underline">Show out of stock</button>
          )}
        </div>
      )}

      {/* Summary */}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Card label="Items in stock" value={summary ? (summary.skus - summary.out_of_stock).toLocaleString('en-IN') : '…'} hint={summary ? `of ${summary.skus} products & variants` : null} onClick={() => setFilter('stock', 'in')} active={filters.stock === 'in'} />
        <Card label="Units in stock" value={summary ? summary.units.toLocaleString('en-IN') : '…'} />
        <Card label={`Low stock (≤ ${lowAt})`} value={summary ? summary.low_stock : '…'} tone={summary?.low_stock ? 'text-yellow-700' : 'text-gray-900'} onClick={() => setFilter('stock', 'low')} active={filters.stock === 'low'} />
        <Card label="Out of stock" value={summary ? summary.out_of_stock : '…'} tone={summary?.out_of_stock ? 'text-red-600' : 'text-gray-900'} onClick={() => setFilter('stock', 'out')} active={filters.stock === 'out'} />
        <Card label="Stock value" value={summary ? inr(summary.stock_value) : '…'} hint="At your selling prices" />
      </div>

      {/* Filters */}
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-white p-2">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Stock filter">
          {STOCK_TABS.map((t) => (
            <button
              key={t.id || 'all'}
              type="button"
              role="tab"
              aria-selected={filters.stock === t.id}
              onClick={() => setFilter('stock', t.id)}
              className={`rounded-md !px-3 !py-1 !text-xs font-medium ${filters.stock === t.id ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-100'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative ml-auto">
          <Icon icon="solar:magnifer-linear" className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" width="14" height="14" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, SKU or variant"
            aria-label="Search stock"
            className="w-56 rounded-md border border-gray-300 py-1.5 pl-7 pr-2 !text-xs focus:border-primary focus:outline-none"
          />
        </div>
        <select aria-label="Listing status" className={select} value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
          {STATUS_FILTERS.map((s) => <option key={s.id || 'any'} value={s.id}>{s.label}</option>)}
        </select>
        <select aria-label="Sort" className={select} value={filters.sort} onChange={(e) => setFilter('sort', e.target.value)}>
          {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>

      {notice && (
        <div className={`mb-3 flex items-center justify-between rounded-md border px-3 py-2 text-sm ${notice.tone === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-green-200 bg-green-50 text-green-800'}`}>
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="!p-0 text-current opacity-70 hover:opacity-100">
            <Icon icon="solar:close-circle-linear" width="18" height="18" />
          </button>
        </div>
      )}

      {changed.length > 0 && (
        <div className="sticky top-2 z-10 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900 shadow-sm">
          <span>{changed.length} unsaved stock change{changed.length === 1 ? '' : 's'} on this page{invalid ? ' — fix the highlighted values' : ''}</span>
          <div className="flex gap-2">
            <button type="button" className={btn.secondary} onClick={() => setEdits({})} disabled={saving}>Discard</button>
            <button type="button" className={btn.primary} onClick={() => save(changed)} disabled={saving || invalid}>
              {saving ? <><Spinner size={14} className="mr-1 inline" />Saving…</> : `Save ${changed.length} change${changed.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-3 flex items-center justify-between rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-medium underline">Try again</button>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        {loading && !data ? (
          <TableSkeleton rows={6} cols={6} />
        ) : rows.length === 0 ? (
          <div className="p-10 text-center">
            <Icon icon="solar:box-minimalistic-linear" className="mx-auto mb-2 text-gray-300" width="44" height="44" />
            <p className="text-sm font-medium text-gray-700">
              {filters.q || filters.stock || filters.status ? 'Nothing matches these filters.' : 'No stock to show yet.'}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {summary?.incomplete
                ? `${summary.incomplete} listing${summary.incomplete === 1 ? ' has' : 's have'} no price or stock yet — finish ${summary.incomplete === 1 ? 'it' : 'them'} from All listings.`
                : 'Products appear here once they have a price and stock.'}
            </p>
          </div>
        ) : (
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-600">
              <tr>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2">SKU</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Price</th>
                <th className="px-3 py-2">Stock</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-gray-100 ${loading ? 'opacity-60' : ''}`}>
              {rows.map((r) => {
                const typed = edits[r.key];
                const dirty = typed !== undefined && String(typed).trim() !== String(r.stock);
                const err = dirty ? stockError(typed) : '';
                return (
                  <tr key={r.key} className={dirty ? 'bg-blue-50/40' : ''}>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 flex-shrink-0 overflow-hidden rounded border border-gray-200 bg-gray-50">
                          {r.thumbnail ? <S3Image src={r.thumbnail} alt="" width={40} height={40} className="h-full w-full" /> : null}
                        </div>
                        <div className="min-w-0">
                          <div className="max-w-[260px] truncate font-medium text-gray-900" title={r.title}>{r.title}</div>
                          <div className="text-xs text-gray-500">
                            {r.variant_label ? <span className="font-medium text-gray-700">{r.variant_label}</span> : null}
                            {r.variant_label && r.category ? ' · ' : ''}
                            {r.category}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-500">{r.sku || '—'}</td>
                    <td className="px-3 py-2"><StatusBadge status={r.status} /></td>
                    <td className="px-3 py-2 text-right">
                      {inr(r.price)}
                      {r.mrp && r.price && r.mrp > r.price ? <div className="text-[11px] text-gray-400 line-through">{inr(r.mrp)}</div> : null}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className={`inline-flex items-center rounded-md border ${err ? 'border-red-400' : dirty ? 'border-blue-400' : 'border-gray-300'}`}>
                          <button type="button" aria-label={`One less ${r.title}${r.variant_label ? ` ${r.variant_label}` : ''}`} onClick={() => step(r, -1)} disabled={saving} className="!px-2 !py-1 text-gray-500 hover:text-gray-900">−</button>
                          <input
                            inputMode="numeric"
                            aria-label={`Stock for ${r.title}${r.variant_label ? ` ${r.variant_label}` : ''}`}
                            aria-invalid={Boolean(err)}
                            value={typed ?? String(r.stock)}
                            onChange={(e) => setStock(r, e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter' && dirty && !err) save([r]); }}
                            disabled={saving}
                            className="w-16 border-x border-gray-200 py-1 text-center !text-sm focus:outline-none"
                          />
                          <button type="button" aria-label={`One more ${r.title}${r.variant_label ? ` ${r.variant_label}` : ''}`} onClick={() => step(r, 1)} disabled={saving} className="!px-2 !py-1 text-gray-500 hover:text-gray-900">+</button>
                        </div>
                        {!dirty && <StockBadge stock={r.stock} low={r.low_stock} />}
                      </div>
                      {err && <div className="mt-1 text-[11px] text-red-600">{err}</div>}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {dirty ? (
                        <div className="flex justify-end gap-1">
                          <button type="button" className={`${btn.secondary} !px-2.5 !py-1 !text-xs`} onClick={() => discard(r)} disabled={saving}>Undo</button>
                          <button type="button" className={`${btn.primary} !px-2.5 !py-1 !text-xs`} onClick={() => save([r])} disabled={saving || Boolean(err)}>Save</button>
                        </div>
                      ) : (
                        <Link href={editHref(session, r.product_id)} className={`${btn.secondary} !px-2.5 !py-1 !text-xs`}>Edit product</Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-between text-sm text-gray-600">
          <span>{data.pagination.total} items · page {page} of {pages}</span>
          <div className="flex gap-2">
            <button type="button" className={btn.secondary} disabled={page === 1 || loading} onClick={() => setPage((n) => n - 1)}>Previous</button>
            <button type="button" className={btn.secondary} disabled={page === pages || loading} onClick={() => setPage((n) => n + 1)}>Next</button>
          </div>
        </div>
      )}
      {changed.length > 0 && pages > 1 && (
        <p className="mt-2 text-xs text-gray-500">Save your changes before moving to another page; unsaved values on this page are kept until you leave.</p>
      )}
    </div>
  );
}
