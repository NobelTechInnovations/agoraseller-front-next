'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { getSession } from 'next-auth/react';
import axiosInstance from '../../utils/axios';
import { apiError } from '../../utils/apiError';
import { PageLoader, Spinner, TableSkeleton } from '../../components/ui/Loader';
import S3Image from '../../components/S3Image';

const PERIODS = [
  { value: '1m', label: 'Last 1 month' },
  { value: '3m', label: 'Last 3 months' },
  { value: '6m', label: 'Last 6 months' },
];

const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const shortDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' }) : '—');
const pct = (n) => `${Number(n || 0).toFixed(2)}%`;

async function api(path, params) {
  const session = await getSession();
  const res = await axiosInstance.get(path, { headers: { Authorization: `Bearer ${session?.accessToken}` }, params });
  if (!res.data?.success) throw new Error(res.data?.message || 'Unexpected response from the server');
  return res.data.data;
}

const STATUS_STYLE = {
  delivered: 'bg-green-100 text-green-800',
  returned: 'bg-red-100 text-red-800',
  refunded: 'bg-red-100 text-red-800',
  return_requested: 'bg-amber-100 text-amber-800',
  return_in_process: 'bg-amber-100 text-amber-800',
  rto_return: 'bg-purple-100 text-purple-800',
  cancelled: 'bg-gray-100 text-gray-600',
  rejected: 'bg-gray-100 text-gray-600',
};
function StatusBadge({ status, label }) {
  return (
    <span className={`inline-flex rounded-full px-2 text-xs font-semibold leading-5 ${STATUS_STYLE[status] || 'bg-info-100 text-info-800'}`}>
      {label || status}
    </span>
  );
}

// "↑ 4.20 pts vs previous period" — up is bad for return rates, so it is red.
function Change({ now, before }) {
  if (before === null || before === undefined) return <span className="text-xs text-gray-400">No earlier data</span>;
  const diff = Math.round((now - before) * 100) / 100;
  if (diff === 0) return <span className="text-xs text-gray-500">Same as previous period</span>;
  return (
    <span className={`text-xs font-medium ${diff > 0 ? 'text-red-600' : 'text-green-600'}`}>
      {diff > 0 ? '↑' : '↓'} {Math.abs(diff).toFixed(2)} pts vs previous period
    </span>
  );
}

function OrdersTable({ title, rows, empty }) {
  return (
    <div className="mt-5">
      <h4 className="mb-2 text-sm font-medium text-gray-700">{title} <span className="text-gray-400">({rows.length})</span></h4>
      {rows.length === 0 ? (
        <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-500">{empty}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-gray-200">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Order</th>
                <th className="px-3 py-2 text-left font-medium">Customer</th>
                <th className="px-3 py-2 text-center font-medium">Placed</th>
                <th className="px-3 py-2 text-center font-medium">Qty</th>
                <th className="px-3 py-2 text-right font-medium">Amount</th>
                <th className="px-3 py-2 text-center font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {rows.map((o) => (
                <tr key={`${o.orderId}-${o.variant || ''}`}>
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-gray-900">
                    {o.orderNumber}
                    {o.variant && <span className="block text-xs font-normal text-gray-500">{o.variant}</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-gray-600">
                    {o.customer || '—'}
                    {o.pincode && <span className="block text-xs text-gray-400">PIN {o.pincode}</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-center text-gray-600">{shortDate(o.placedAt)}</td>
                  <td className="px-3 py-2 text-center text-gray-600">{o.qty}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right text-gray-900">{money(o.amount)}</td>
                  <td className="px-3 py-2 text-center"><StatusBadge status={o.status} label={o.statusLabel} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ProductReturnsModal({ product, period, onClose }) {
  const [details, setDetails] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let live = true;
    api(`/v1/seller/return/product/${encodeURIComponent(product.productId)}`, { period })
      .then((d) => live && setDetails(d))
      .catch((err) => live && setError(apiError(err, 'Could not load this product’s orders')));
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => { live = false; window.removeEventListener('keydown', onKey); };
  }, [product.productId, period, onClose]);

  const t = details?.totals;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:p-8" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="return-details-title"
        className="relative w-full max-w-4xl rounded-xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 !p-1 text-gray-400 hover:text-gray-600">
          <Icon icon="solar:close-circle-bold" width="26" height="26" />
        </button>
        <h3 id="return-details-title" className="mb-4 text-lg font-semibold text-gray-800">Product return details</h3>

        <div className="mb-4 flex gap-4 border-b border-gray-200 pb-4">
          <div className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-md border border-gray-200">
            <S3Image src={product.image} alt={product.name} width={80} height={80} className="h-full w-full" objectFit="cover" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-gray-800">{product.name}</p>
            <p className="text-sm text-gray-600">Product ID: {product.productId}</p>
            {product.sku && <p className="text-sm text-gray-600">SKU: {product.sku}</p>}
            {product.category && <p className="text-sm text-gray-600">Category: {product.category}</p>}
          </div>
        </div>

        {error ? (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error}</p>
        ) : !details ? (
          <PageLoader label="Loading orders…" className="py-10" />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              {[
                ['Orders', t.lines],
                ['Delivered', t.delivered],
                ['Customer returns', t.returned],
                ['Courier returns (RTO)', t.rto],
                ['Return rate', pct(t.returnRate)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">{label}</p>
                  <p className={`text-lg font-semibold ${label === 'Customer returns' && value > 0 ? 'text-red-600' : ''}`}>{value}</p>
                </div>
              ))}
            </div>
            <OrdersTable title="Returned by customers" rows={details.returned} empty="No customer returns in this period." />
            <OrdersTable title="Returned by courier (RTO)" rows={details.rto} empty="No courier returns in this period." />
            <OrdersTable title="Delivered" rows={details.delivered} empty="No delivered orders in this period." />
            <OrdersTable title="Still in progress" rows={details.inProgress} empty="Nothing in progress." />
          </>
        )}
      </div>
    </div>
  );
}

export default function ReturnsPage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [period, setPeriod] = useState('1m');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [performance, setPerformance] = useState('all');
  const [sortBy, setSortBy] = useState('recent');
  const [selected, setSelected] = useState(null);
  const latest = useRef(0); // only the newest period's answer may fill the page

  const load = useCallback(async (p) => {
    const id = ++latest.current;
    setLoading(true);
    try {
      const d = await api('/v1/seller/return/statistics', { period: p });
      if (id !== latest.current) return;
      setData(d);
      setError(null);
    } catch (err) {
      if (id === latest.current) setError(apiError(err, 'Could not load return statistics'));
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => { load(period); }, [period, load]);

  const rangeLabel = data ? `${shortDate(data.range.from)} – ${shortDate(data.range.to)}` : '';
  const s = data?.summary;
  const q = search.trim().toLowerCase();

  const products = useMemo(() => {
    let list = data?.products || [];
    if (category !== 'all') list = list.filter((p) => p.categoryId === category);
    if (performance === 'with-returns') list = list.filter((p) => p.returned > 0);
    if (performance === 'no-returns') list = list.filter((p) => p.returned === 0);
    if (q) list = list.filter((p) => [p.name, p.sku, p.productId].some((v) => String(v || '').toLowerCase().includes(q)));
    const sorters = {
      recent: (a, b) => new Date(b.lastOrderAt) - new Date(a.lastOrderAt),
      highest: (a, b) => b.returnRate - a.returnRate || b.returned - a.returned,
      lowest: (a, b) => a.returnRate - b.returnRate || b.delivered - a.delivered,
      orders: (a, b) => b.orders - a.orders,
    };
    return [...list].sort(sorters[sortBy]);
  }, [data, category, performance, sortBy, q]);

  const returns = useMemo(() => {
    const list = data?.returns || [];
    if (!q) return list;
    return list.filter((r) => [r.orderNumber, r.sku, r.productName, r.customer].some((v) => String(v || '').toLowerCase().includes(q)));
  }, [data, q]);

  const closeModal = useCallback(() => setSelected(null), []);

  return (
    <div className="p-3 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-300 bg-white px-3 py-2 shadow-sm">
        <div className="flex">
          <div className="mr-1 flex items-center justify-between border-r border-gray-400 pr-3">
            <Icon icon="solar:box-minimalistic-broken" className="mr-1 text-blue-600" width="34" height="34" />
            <h1 className="text-lg font-semibold">Return/RTO Orders</h1>
          </div>
          <div className="-mb-px flex text-sm font-medium" role="tablist">
            {[
              ['overview', 'Overview'],
              ['tracking', `Return tracking${data ? ` (${data.returns.length})` : ''}`],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                className={`!px-4 !py-2 border-b-2 ${activeTab === key ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-blue-500'}`}
                onClick={() => setActiveTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="relative">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-[270px] rounded border border-gray-300 !py-1.5 !pl-9 !pr-3 text-xs"
            placeholder={activeTab === 'overview' ? 'Search products by name, SKU or ID' : 'Search by order no., SKU, product or customer'}
            aria-label="Search"
          />
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
            <Icon icon="solar:magnifer-linear" className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => load(period)} className="font-medium underline">Try again</button>
        </div>
      )}

      {(() => {
        const count = (status) => (data?.returns || []).filter((r) => r.status === status).length;
        const waiting = count('return_requested');
        const coming = count('return_in_process');
        return (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
            <span className="flex items-center gap-2">
              <Icon icon="mdi:clipboard-text-clock-outline" width={18} aria-hidden="true" />
              {waiting > 0
                ? `${waiting} return ${waiting === 1 ? 'request is' : 'requests are'} waiting for your decision.`
                : coming > 0
                  ? `${coming} ${coming === 1 ? 'return is' : 'returns are'} on the way back. The code for the driver is in the order.`
                  : 'Approve or reject return requests, and take returned items back, from your orders.'}
            </span>
            <a href="/store-manage/orders?tab=returns" className="font-medium text-blue-700 underline">Open Returns in Orders</a>
          </div>
        );
      })()}

      {/* Summary (both tabs share the period) */}
      <div className="mb-6 rounded-lg border-gray-300 bg-white px-3 py-2 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-medium text-gray-800">Summary</h2>
            {rangeLabel && <span className="text-xs text-gray-500">({rangeLabel})</span>}
            {loading && data && <Spinner size={14} />}
          </div>
          <select
            className="rounded border border-gray-300 !px-3 !py-1.5 text-xs"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            aria-label="Period"
          >
            {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </div>

        {!data && loading ? (
          <PageLoader label="Loading return statistics…" className="py-10" />
        ) : !data ? null : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 mb-2">
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h3 className="mb-2 text-sm text-gray-600">Customer return rate</h3>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-2xl font-semibold">{pct(s.returnRate)}</span>
                <Change now={s.returnRate} before={data.previous.reachedBuyer > 0 ? data.previous.returnRate : null} />
              </div>
              <p className="mt-1 text-xs text-gray-500">{s.returned} returned out of {s.reachedBuyer} orders that reached the buyer</p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h3 className="mb-2 text-sm text-gray-600">Courier return (RTO) rate</h3>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-2xl font-semibold">{pct(s.rtoRate)}</span>
                <Change now={s.rtoRate} before={data.previous.leftStore > 0 ? data.previous.rtoRate : null} />
              </div>
              <p className="mt-1 text-xs text-gray-500">{s.rto} brought back undelivered out of {s.leftStore} orders that left your store</p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h3 className="mb-2 text-sm text-gray-600">Products with no returns</h3>
              <span className="text-2xl font-semibold text-green-600">
                {s.productsSold ? `${Math.round((s.productsWithoutReturns / s.productsSold) * 100)}%` : '—'}
              </span>
              <p className="mt-1 text-xs text-gray-500">{s.productsWithoutReturns} of {s.productsSold} products sold in this period had no returns</p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h3 className="mb-2 text-sm text-gray-600">Return shipping charged</h3>
              <span className="text-2xl font-semibold">{money(s.returnShipping)}</span>
              <p className="mt-1 text-xs text-gray-500">Deducted from your payouts for returns in this period</p>
            </div>
          </div>
        )}
      </div>

      {activeTab === 'overview' ? (
        <div className="mb-4 rounded-lg border-gray-300 bg-white px-3 py-2 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-medium text-gray-800">Product performance</h2>
              {rangeLabel && <span className="text-xs text-gray-500">({rangeLabel})</span>}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-600">Filter by:</span>
                <select className="rounded border border-gray-300 !px-3 !py-1.5 text-xs" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
                  <option value="all">All categories</option>
                  {(data?.categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <select className="rounded border border-gray-300 !px-3 !py-1.5 text-xs" value={performance} onChange={(e) => setPerformance(e.target.value)} aria-label="Returns">
                  <option value="all">All products</option>
                  <option value="with-returns">With returns</option>
                  <option value="no-returns">No returns</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-600">Sort by:</span>
                <select className="rounded border border-gray-300 !px-3 !py-1.5 text-xs" value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sort by">
                  <option value="recent">Most recent order</option>
                  <option value="highest">Highest return rate</option>
                  <option value="lowest">Lowest return rate</option>
                  <option value="orders">Most orders</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
            {!data && loading ? (
              <TableSkeleton rows={4} cols={6} />
            ) : (
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase text-gray-500">Product details</th>
                    <th className="px-4 py-3 text-center text-xs font-medium uppercase text-gray-500">Orders</th>
                    <th className="px-4 py-3 text-center text-xs font-medium uppercase text-gray-500">Delivered</th>
                    <th className="px-4 py-3 text-center text-xs font-medium uppercase text-gray-500">Customer returns</th>
                    <th className="px-4 py-3 text-center text-xs font-medium uppercase text-gray-500">Change</th>
                    <th className="px-4 py-3 text-center text-xs font-medium uppercase text-gray-500">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {products.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="px-6 py-8 text-center text-sm text-gray-500">
                        {(data?.products || []).length === 0 ? 'No orders in this period yet.' : 'No products match these filters.'}
                      </td>
                    </tr>
                  ) : products.map((p) => (
                    <tr key={p.productId} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div className="flex items-center">
                          <div className="h-14 w-14 flex-shrink-0 overflow-hidden rounded-md border border-gray-200">
                            <S3Image src={p.image} alt={p.name} width={56} height={56} className="h-full w-full" objectFit="cover" />
                          </div>
                          <div className="ml-4 min-w-0">
                            <div className="text-sm font-medium text-gray-900">{p.name}</div>
                            <div className="text-xs text-gray-500">Product ID: {p.productId}{p.sku ? ` · SKU: ${p.sku}` : ''}</div>
                            {p.category && <div className="text-xs text-gray-500">{p.category}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-center text-sm text-gray-900">{p.orders}</td>
                      <td className="px-4 py-4 text-center text-sm text-gray-900">{p.delivered}</td>
                      <td className="px-4 py-4 text-center">
                        <span className={`block text-sm ${p.returned ? 'font-medium text-red-600' : 'text-gray-900'}`}>{pct(p.returnRate)}</span>
                        <span className="text-xs text-gray-500">{p.returned} {p.returned === 1 ? 'return' : 'returns'}</span>
                      </td>
                      <td className="px-4 py-4 text-center">
                        {p.previousReturnRate === null
                          ? <span className="text-xs text-gray-400">New this period</span>
                          : <Change now={p.returnRate} before={p.previousReturnRate} />}
                      </td>
                      <td className="px-4 py-4 text-center">
                        <button type="button" className="!p-0 text-sm font-medium text-blue-600 hover:text-blue-900" onClick={() => setSelected(p)}>
                          View details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : (
        <div className="mb-4 rounded-lg border-gray-300 bg-white px-3 py-2 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="text-sm font-medium text-gray-800">Returns and courier returns</h2>
            {rangeLabel && <span className="text-xs text-gray-500">({rangeLabel})</span>}
          </div>
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            {!data && loading ? (
              <TableSkeleton rows={4} cols={7} />
            ) : returns.length === 0 ? (
              <div className="py-12 text-center">
                <Icon icon="solar:box-minimalistic-broken" className="mx-auto mb-3 text-gray-300" width="48" height="48" />
                <p className="text-sm text-gray-600">{(data?.returns || []).length === 0 ? 'No returns in this period.' : 'No returns match your search.'}</p>
              </div>
            ) : (
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium">Order</th>
                    <th className="px-4 py-3 text-left font-medium">Product</th>
                    <th className="px-4 py-3 text-left font-medium">Customer</th>
                    <th className="px-4 py-3 text-right font-medium">Amount</th>
                    <th className="px-4 py-3 text-center font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Return shipping</th>
                    <th className="px-4 py-3 text-center font-medium">Returned on</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {returns.map((r) => (
                    <tr key={`${r.orderId}-${r.sku}`} className="hover:bg-gray-50">
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="font-medium text-gray-900">{r.orderNumber}</span>
                        <span className="block text-xs text-gray-500">Placed {shortDate(r.placedAt)} · {r.deliveryType === 'standard' ? 'Standard' : 'Same-day'}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-gray-900">{r.productName}</span>
                        <span className="block text-xs text-gray-500">{[r.variant, r.sku, `Qty ${r.qty}`].filter(Boolean).join(' · ')}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-600">
                        {r.customer || '—'}
                        {r.pincode && <span className="block text-xs text-gray-400">PIN {r.pincode}</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-gray-900">{money(r.amount)}</td>
                      <td className="px-4 py-3 text-center"><StatusBadge status={r.status} label={r.statusLabel} /></td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-gray-900">{r.returnShipping ? money(r.returnShipping) : '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-center text-gray-600">{r.returnDate ? shortDate(r.returnDate) : 'In process'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {selected && <ProductReturnsModal product={selected} period={period} onClose={closeModal} />}
    </div>
  );
}
