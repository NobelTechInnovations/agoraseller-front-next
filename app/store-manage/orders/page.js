'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { getSession } from 'next-auth/react';
import OrderTable from '../../components/OrderTable';
import { Spinner, TableSkeleton } from '../../components/ui/Loader';
import axiosInstance from '../../utils/axios';
import { apiError } from '../../utils/apiError';

// Tabs → order statuses. "Ready to Ship" covers everything from accepting
// the order until the driver (or Oykloom delivery) collects it.
const TABS = [
  { key: 'pending', label: 'Pending', statuses: ['pending', 'payment_received', 'cod_confirmed', 'cod_pending_verification', 'on_hold', 'confirmed'] },
  { key: 'ready-to-ship', label: 'Ready to Ship', statuses: ['processing', 'ready_to_ship', 'ready_to_pickup', 'driver_accepted'] },
  { key: 'shipped', label: 'Shipped', statuses: ['out_for_delivery', 'shipped'] },
  { key: 'delivered', label: 'Delivered', statuses: ['delivered'] },
  { key: 'returns', label: 'Returns', statuses: ['return_requested', 'return_in_process', 'returned', 'refunded', 'rto_return', 'return_rejected'] },
  { key: 'cancelled', label: 'Cancelled', statuses: ['cancelled', 'rejected', 'failed', 'payment_failed'] },
];

const DELIVERY_FILTERS = [
  { key: 'all', label: 'All', icon: 'mdi:format-list-bulleted', hint: 'Every order' },
  { key: 'same_day', label: 'Same-day', icon: 'mdi:lightning-bolt', hint: 'Buyers inside your delivery area: a local driver delivers today' },
  { key: 'standard', label: 'Standard', icon: 'mdi:truck-outline', hint: 'Buyers outside your delivery area: Oykloom standard delivery ships these' },
];

const DATE_FILTERS = [
  { key: 'all', label: 'Any order date' },
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
];

const SEARCH_FIELDS = [
  { key: 'order', label: 'Order ID' },
  { key: 'sku', label: 'SKU ID' },
  { key: 'product', label: 'Product name' },
  { key: 'customer', label: 'Customer' },
];

const REFRESH_MS = 30000; // new orders should show up quickly: this is same-day delivery
const DAY_MS = 24 * 60 * 60 * 1000;

const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** API order → the shape OrderTable renders. */
function transformOrder(order) {
  // `order.items` holds every line item of this order (each order belongs
  // to one seller). Older responses only had the first item.
  const lineItems = order.items?.length ? order.items : (order.orderProduct ? [order.orderProduct] : []);
  const c = order.orderCustomer || {};
  const method = order.extra?.payment?.method;
  return {
    id: order.order_number,
    _id: order._id,
    createdAt: order.createdAt,
    date: new Date(order.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    amount: money(order.final_amount),
    amountValue: Number(order.final_amount || 0),
    payment: method === 'cod' ? 'COD' : 'PREPAID',
    status: order.status,
    deliveryType: order.delivery_type === 'standard' ? 'standard' : 'same_day',
    pickupCode: order.extra?.delivery?.store_otp || null,
    // Not delivered: the store gives this code when the driver brings it back (22 Dec 2026).
    returnCode: order.extra?.delivery?.return_otp || null,
    returnedAt: order.extra?.delivery?.returned_at || null,
    searchingAgain: Boolean(order.extra?.delivery?.searching_again),
    driver: order.extra?.delivery?.driver || null,
    rejectReason: order.cancellation?.reason || order.extra?.reject_reason || null,
    cancelledBy: order.cancellation?.by || null,
    undelivered: order.extra?.delivery?.undelivered || null, // the driver could not hand it over
    dispatchBy: order.dispatch_by || null,
    autoCancelAt: order.auto_cancel_at || null,
    tracking: order.tracking?.tracking_id ? order.tracking : null,
    fees: order.fees || null,
    charges: order.charges || [],
    returnRequest: order.return_request || null,
    subtotalValue: Number(order.sub_total_amount || order.total_amount || 0),
    orderItems: lineItems.map((item) => ({
      id: item.product_instance?.sku || item.sku || '',
      name: item.product_instance?.name || 'Product',
      price: money(item.product_instance?.order_price),
      quantity: item.product_instance?.qty || item.qty || 0,
      image: item.product_instance?.image || '',
    })),
    items: order.total_item,
    // The server shares the address and phone only while you ship a standard
    // order or arrange a return pickup (`shared: 'shipping'`); otherwise the
    // first name, last initial and PIN (`shared: 'limited'`).
    customer: {
      name: c.name || 'Buyer',
      phone: c.phone || '',
      address: c.address ? `${c.address}${c.pincode ? ` - ${c.pincode}` : ''}` : '',
      pincode: c.pincode || '',
      shared: c.shared || (c.address ? 'shipping' : 'limited'),
    },
    subtotal: money(order.sub_total_amount),
    shipping: money(order.shipping),
    tax: money(order.tax),
    // An Oykloom offer: the buyer pays less, the seller is still paid on the full price.
    offer: order.extra?.offer?.amount > 0 ? money(order.extra.offer.amount) : null,
    total: money(order.final_amount),
  };
}

function inDateRange(createdAt, range) {
  if (range === 'all') return true;
  const d = new Date(createdAt).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = today.getTime();
  switch (range) {
    case 'today': return d >= start;
    case 'yesterday': return d >= start - DAY_MS && d < start;
    case '7d': return d >= start - 6 * DAY_MS;
    case '30d': return d >= start - 29 * DAY_MS;
    default: return true;
  }
}

function matchesSearch(order, field, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const has = (v) => String(v || '').toLowerCase().includes(q);
  switch (field) {
    case 'order': return has(order.id);
    case 'sku': return order.orderItems.some((i) => has(i.id));
    case 'product': return order.orderItems.some((i) => has(i.name));
    case 'customer': return has(order.customer.name) || has(order.customer.phone) || has(order.customer.pincode);
    default: return true;
  }
}

// Spreadsheet-safe CSV cell: quoted when needed, and text that a spreadsheet
// would run as a formula (=, +, -, @) is prefixed with an apostrophe.
function csvCell(value) {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(rows, tabLabel) {
  const header = ['Order ID', 'Order date', 'Status', 'Delivery', 'Payment', 'Amount (INR)', 'Items', 'Products', 'SKUs', 'Customer', 'Phone', 'Address', 'PIN'];
  const lines = rows.map((o) => [
    o.id,
    new Date(o.createdAt).toISOString(),
    o.status,
    o.deliveryType === 'standard' ? 'Standard' : 'Same-day',
    o.payment,
    o.amountValue,
    o.items,
    o.orderItems.map((i) => `${i.name} x${i.quantity}`).join('; '),
    o.orderItems.map((i) => i.id).join('; '),
    o.customer.name,
    o.customer.phone,
    o.customer.address,
    o.customer.pincode,
  ].map(csvCell).join(','));
  const csv = `﻿${[header.join(','), ...lines].join('\r\n')}`; // BOM: Excel reads it as UTF-8
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `oykloom-orders-${tabLabel.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const EMPTY = { pending: [], processing: [], ready_to_ship: [], ready_to_pickup: [], driver_accepted: [], out_for_delivery: [], shipped: [], cancelled: [], rejected: [], delivered: [] };

export default function OrdersPage() {
  const [activeTab, setActiveTab] = useState('pending');
  const [delivery, setDelivery] = useState('all');
  const [dateRange, setDateRange] = useState('all');
  const [searchField, setSearchField] = useState('order');
  const [query, setQuery] = useState('');
  const [ordersData, setOrdersData] = useState(EMPTY);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [allFinished, setAllFinished] = useState(false); // also finished orders older than 60 days
  const [window_, setWindow] = useState(null);
  const requestId = useRef(0);

  // Deep links: /store-manage/orders?tab=ready-to-ship&delivery=standard
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = (params.get('tab') || '').toLowerCase();
    if (TABS.some((t) => t.key === tab)) setActiveTab(tab);
    const d = params.get('delivery');
    if (DELIVERY_FILTERS.some((f) => f.key === d)) setDelivery(d);
  }, []);

  // silent: background refresh, keeps the current rows on screen.
  const fetchOrders = useCallback(async ({ silent = false } = {}) => {
    const id = ++requestId.current;
    if (silent) setRefreshing(true); else setLoading(true);
    try {
      const session = await getSession();
      const response = await axiosInstance.get('/v1/seller/order/list', {
        params: { ...(delivery === 'all' ? {} : { delivery_type: delivery }), ...(allFinished ? { days: 3650 } : {}) },
        headers: session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {},
      });
      if (id !== requestId.current) return; // a newer request (filter change) won
      setOrdersData({ ...EMPTY, ...(response.data?.data || {}) });
      setSummary(response.data?.summary || null);
      setWindow(response.data?.window || null);
      setUpdatedAt(new Date());
      setError(null);
    } catch (err) {
      if (id !== requestId.current) return;
      setError(apiError(err, 'Could not load orders'));
    } finally {
      if (id === requestId.current) { setLoading(false); setRefreshing(false); }
    }
  }, [delivery, allFinished]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  // Keep the list fresh while the page is open and visible.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') fetchOrders({ silent: true });
    }, REFRESH_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') fetchOrders({ silent: true }); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [fetchOrders]);

  // Date and search filters run here; the delivery filter runs on the server.
  const byTab = useMemo(() => {
    const out = {};
    for (const tab of TABS) {
      out[tab.key] = tab.statuses
        .flatMap((s) => ordersData[s] || [])
        .map(transformOrder)
        .filter((o) => inDateRange(o.createdAt, dateRange) && matchesSearch(o, searchField, query))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }
    return out;
  }, [ordersData, dateRange, searchField, query]);

  const rows = byTab[activeTab] || [];
  const tab = TABS.find((t) => t.key === activeTab) || TABS[0];
  const filtersActive = dateRange !== 'all' || query.trim() !== '';
  const clearFilters = () => { setDateRange('all'); setQuery(''); };
  const chipCount = (key) => {
    if (!summary) return null;
    if (key === 'all') return summary.total;
    return summary[key];
  };

  return (
    <div className="p-3 max-w-7xl mx-auto">
      <div className="flex flex-wrap justify-between items-center gap-2 mb-3 border border-gray-300 bg-white shadow-sm rounded-lg px-3 py-2">
        <div className="flex flex-wrap items-center">
          <div className="flex items-center mr-2 pr-3 border-r border-gray-300">
            <Icon icon="system-uicons:box-open" className="text-primary mr-1" width="34" height="34" />
            <h1 className="text-lg font-semibold">Orders</h1>
          </div>
          <div className="flex flex-wrap text-sm font-semibold" role="tablist">
            {TABS.map((t) => {
              const active = t.key === activeTab;
              const count = loading ? null : byTab[t.key]?.length ?? 0;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.key)}
                  className={`border-b-2 ${active ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-primary cursor-pointer'}`}
                >
                  {t.label}
                  {count !== null && (
                    <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] ${active ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600'} ${t.key === 'pending' && count > 0 && !active ? '!bg-amber-100 !text-amber-800' : ''}`}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {updatedAt && (
            <span className="hidden text-[11px] text-gray-500 sm:inline">
              Updated {updatedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          <button
            type="button"
            onClick={() => fetchOrders({ silent: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center rounded border border-gray-300 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-60"
            title="Refresh orders"
            aria-label="Refresh orders"
          >
            {refreshing ? <Spinner size={16} /> : <Icon icon="mdi:refresh" width="18" />}
          </button>
          <button
            type="button"
            onClick={() => downloadCsv(rows, tab.label)}
            disabled={loading || rows.length === 0}
            className="bg-primary hover:bg-primary-dark cursor-pointer text-white px-3 py-1.5 rounded text-sm font-semibold flex items-center gap-1 disabled:cursor-not-allowed disabled:opacity-50"
            title={rows.length ? `Download the ${rows.length} orders shown as a CSV file` : 'No orders to download'}
          >
            <Icon icon="mdi:download" width="16" />
            Download CSV
          </button>
        </div>
      </div>

      {/* Delivery type */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-sm text-gray-500">Delivery:</span>
        {DELIVERY_FILTERS.map((f) => {
          const active = delivery === f.key;
          const count = chipCount(f.key);
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setDelivery(f.key)}
              title={f.hint}
              aria-pressed={active}
              className={`inline-flex items-center gap-1 rounded-full border !px-3 !py-1 text-xs font-medium ${active
                ? 'border-primary bg-primary text-white'
                : 'border-gray-300 bg-white text-gray-700 hover:border-primary hover:text-primary'}`}
            >
              <Icon icon={f.icon} width="14" />
              {f.label}
              {count != null && <span className={active ? 'text-white/80' : 'text-gray-400'}>({count})</span>}
            </button>
          );
        })}
      </div>

      {/* Filter and Search */}
      <div className="flex flex-wrap gap-2 mb-3">
        <div className="flex items-center text-sm text-gray-500 mr-1">Filter by:</div>
        <div className="relative">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            aria-label="Order date"
            className={`appearance-none border rounded px-3 py-1.5 pr-8 text-xs bg-white ${dateRange !== 'all' ? 'border-primary text-primary' : 'border-gray-300'}`}
          >
            {DATE_FILTERS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
          </select>
          <Icon icon="mdi:chevron-down" width="16" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-gray-600" />
        </div>
        {filtersActive && (
          <button type="button" onClick={clearFilters} className="text-xs text-primary hover:underline">
            Clear filters
          </button>
        )}
        <div className="flex-1" />
        <div className="flex items-center">
          <div className="relative">
            <select
              value={searchField}
              onChange={(e) => setSearchField(e.target.value)}
              aria-label="Search by"
              className="appearance-none border border-gray-300 border-r-0 rounded-l px-3 py-1.5 pr-8 text-xs bg-gray-50"
            >
              {SEARCH_FIELDS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
            </select>
            <Icon icon="mdi:chevron-down" width="16" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-gray-600" />
          </div>
          <div className="relative">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-56 border border-gray-300 rounded-r px-3 py-1.5 pr-8 text-xs"
              placeholder={`Search by ${SEARCH_FIELDS.find((f) => f.key === searchField)?.label.toLowerCase()}`}
              aria-label="Search orders"
            />
            <Icon icon="mdi:magnify" width="16" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          </div>
        </div>
      </div>

      {error && !loading && (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <span className="flex items-center gap-2">
            <Icon icon="mdi:alert-circle" width="18" />
            {updatedAt ? `Couldn’t refresh orders (${error}). Showing the list from ${updatedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}.` : `Couldn’t load orders: ${error}`}
          </span>
          <button type="button" onClick={() => fetchOrders()} className="rounded border border-red-300 bg-white !px-3 !py-1 text-xs font-medium hover:bg-red-100">
            Try again
          </button>
        </div>
      )}

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-2">
        {loading ? (
          <TableSkeleton rows={6} cols={8} />
        ) : rows.length === 0 && filtersActive ? (
          <div className="py-10 text-center">
            <Icon icon="mdi:filter-remove-outline" className="inline text-slate-400" width="44" />
            <h2 className="mt-1 text-base font-medium text-gray-700">No {tab.label.toLowerCase()} orders match these filters</h2>
            <button type="button" onClick={clearFilters} className="mt-2 text-sm text-primary hover:underline">Clear filters</button>
          </div>
        ) : (
          <OrderTable orders={rows} refreshOrders={() => fetchOrders({ silent: true })} />
        )}
        {!loading && window_ && (window_.older_finished > 0 || window_.capped) && !allFinished && (
          <p className="px-2 py-3 text-center text-xs text-gray-500">
            Finished orders (delivered, cancelled, returned) are shown from the last {window_.days} days.{' '}
            <button type="button" onClick={() => setAllFinished(true)} className="text-primary hover:underline">
              Show older orders{window_.older_finished > 0 ? ` (${window_.older_finished})` : ''}
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
