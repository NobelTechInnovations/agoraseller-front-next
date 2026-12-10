'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@iconify/react';
import { getSession } from 'next-auth/react';
import { format } from 'date-fns';
import axiosInstance from '../../../utils/axios';
import { Spinner, TableSkeleton } from '../../../components/ui/Loader';
import { apiError } from '../../../utils/apiError';

export const inr = (n) => {
  const v = Number(n) || 0;
  return `${v < 0 ? '−' : ''}₹${Math.abs(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

export const fmtDate = (d, pattern = 'dd MMM yyyy') => {
  if (!d) return '—';
  try { return format(new Date(d), pattern); } catch { return '—'; }
};

export const PAYOUT_STATUS = {
  pending: { label: 'Scheduled', tone: 'bg-yellow-100 text-yellow-800' },
  processing: { label: 'Processing', tone: 'bg-info-100 text-info-800' },
  failed: { label: 'Failed', tone: 'bg-red-100 text-red-800' },
  completed: { label: 'Paid', tone: 'bg-green-100 text-green-800' },
  on_hold: { label: 'On hold', tone: 'bg-amber-100 text-amber-900' },
};

export function PayoutBadge({ status }) {
  const s = PAYOUT_STATUS[status] || { label: status || '—', tone: 'bg-gray-100 text-gray-800' };
  return <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${s.tone}`}>{s.label}</span>;
}

async function authHeaders() {
  const session = await getSession();
  return { Authorization: `Bearer ${session?.accessToken}` };
}

const COPY = {
  due: {
    total: 'Net payable',
    empty: 'Nothing outstanding right now.',
    emptyHint: 'Delivered orders show up here once they are added to a payout.',
  },
  paid: {
    total: 'Total paid',
    empty: 'No payouts yet.',
    emptyHint: 'Completed payouts and their bank references will show up here.',
  },
};

function SummaryCard({ label, value, loading, hint }) {
  return (
    <div className="p-4 bg-white rounded-lg border border-gray-200">
      <div className="flex items-center gap-1 mb-2">
        <span className="text-sm text-gray-600">{label}</span>
        {hint && (
          <span title={hint}>
            <Icon icon="solar:info-circle-linear" className="text-gray-400" width="16" height="16" />
          </span>
        )}
      </div>
      <p className="text-xl font-semibold">{loading ? '…' : value}</p>
    </div>
  );
}

function PayoutDetails({ details }) {
  const lines = details.orders || [];
  return (
    <div className="bg-white p-4 rounded border border-gray-200">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
        <div>
          <p className="text-xs text-gray-500 mb-1">Payout ID</p>
          <p className="text-sm text-gray-800 break-all">{details.payment_id}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500 mb-1">Payout date</p>
          <p className="text-sm text-gray-800">{fmtDate(details.payment_date)}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500 mb-1">Status</p>
          <PayoutBadge status={details.status} />
        </div>
        <div>
          <p className="text-xs text-gray-500 mb-1">Bank reference (UTR)</p>
          <p className="text-sm text-gray-800">{details.transaction_id || '—'}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mb-4">
        {[
          ['Order amount', details.order_amount],
          ['Commission', -details.commission],
          ['Platform fee', -details.platform_fees],
          // Older payouts only: since 9 Dec 2026 the buyer pays delivery.
          ...(details.delivery_fees ? [['Delivery fee (older orders)', -details.delivery_fees]] : []),
          ['GST on fees', -details.gst_on_fees],
          ['Late / cancel charges', -details.charges],
          ['Shipping', details.shipping_charges],
          ['Return pickup', -details.return_shipping_charges],
          ...(details.return_fee_gst ? [['GST on return pickup', -details.return_fee_gst]] : []),
          ['Ads cost', -details.ads_cost],
          ...(details.ads_gst ? [['GST on ads', -details.ads_gst]] : []),
          ['Referral earnings', details.referral_earnings],
          ['Net amount', details.net_amount],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="text-xs text-gray-500 mb-1">{label}</p>
            <p className={`text-sm font-medium ${value < 0 ? 'text-red-700' : 'text-gray-800'}`}>{value < 0 ? `− ${inr(-value)}` : inr(value)}</p>
          </div>
        ))}
      </div>
      {details.gst?.total > 0 && (
        <p className="mb-2 text-xs text-gray-600">
          GST on Oykloom&apos;s fees in this payout: {details.gst.igst > 0 ? `IGST ${inr(details.gst.igst)}` : ''}
          {details.gst.igst > 0 && details.gst.cgst > 0 ? ' · ' : ''}
          {details.gst.cgst > 0 ? `CGST ${inr(details.gst.cgst)} + SGST ${inr(details.gst.sgst)}` : ''} (total {inr(details.gst.total)}). Claim it as input credit.
        </p>
      )}
      {details.hold_days != null && (
        <p className="mb-2 text-xs text-gray-500">Sales in this payout were delivered at least {details.hold_days} days before it was made.</p>
      )}
      {details.description && <p className="mb-4 text-xs text-gray-500">{details.description}</p>}

      <h5 className="text-sm font-medium text-gray-700 mt-4 mb-2">Orders in this payout ({lines.length})</h5>
      {lines.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Order</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Product</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">Qty</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">Amount</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">Oykloom fees</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">You receive</th>
                <th className="px-3 py-2 text-center text-xs font-medium text-gray-500">Order status</th>
                <th className="px-3 py-2 text-center text-xs font-medium text-gray-500">Type</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">Date</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {lines.map((line, i) => (
                <tr key={`${line.order_id}-${i}`}>
                  <td className="px-3 py-2 whitespace-nowrap text-xs text-gray-700">{line.order_number || '—'}</td>
                  <td className="px-3 py-2 text-xs text-gray-700 max-w-[220px]">
                    <div className="truncate" title={line.product_name}>{line.product_name}</div>
                    {line.sku && <div className="text-[11px] text-gray-400">{line.sku}</div>}
                  </td>
                  <td className="px-3 py-2 text-xs text-right text-gray-700">{line.qty ?? '—'}</td>
                  <td className={`px-3 py-2 whitespace-nowrap text-xs text-right ${line.amount < 0 ? 'text-red-600' : 'text-gray-700'}`}>
                    {inr(line.amount)}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-xs text-right text-gray-700"
                    title={line.fees ? `Commission ${inr(line.fees.commission)} · platform ${inr(line.fees.platform_fee)} · delivery ${inr(line.fees.delivery_fee)} · GST ${inr(line.fees.gst)}` : undefined}>
                    {line.fees ? `− ${inr(line.fees.fees)}` : '—'}
                  </td>
                  <td className={`px-3 py-2 whitespace-nowrap text-xs text-right font-medium ${line.net < 0 ? 'text-red-600' : 'text-gray-800'}`}>
                    {line.net == null ? '—' : inr(line.net)}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-center">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium capitalize ${
                      line.status === 'delivered' ? 'bg-green-100 text-green-800'
                        : line.status === 'returned' ? 'bg-red-100 text-red-800'
                          : line.status === 'shipped' ? 'bg-info-100 text-info-800'
                            : 'bg-gray-100 text-gray-800'
                    }`}>
                      {line.status || '—'}
                    </span>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-center text-xs">
                    {line.is_return ? (
                      <span className="bg-red-100 text-red-800 px-2 py-0.5 rounded-full text-xs font-medium">
                        Return{line.return_shipping_charge ? ` · fee ${inr(line.return_shipping_charge)}` : ''}
                      </span>
                    ) : (
                      <span className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full text-xs font-medium">Order</span>
                    )}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-xs text-right text-gray-700">
                    {fmtDate(line.is_return ? line.return_date : line.delivery_date)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-gray-500">No orders are attached to this payout.</p>
      )}
    </div>
  );
}

/**
 * The seller's payouts, either still owed ("due": scheduled, processing or
 * failed) or already paid ("paid"), with totals, an expandable breakdown per
 * payout and pagination.
 */
export default function PayoutList({ status }) {
  const copy = COPY[status];
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(() => new Set());
  const [details, setDetails] = useState({});
  const [detailsLoading, setDetailsLoading] = useState({});
  const [detailsError, setDetailsError] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axiosInstance.get('/v1/seller/payment/details', {
        headers: await authHeaders(),
        params: { status, page, limit: 10 },
      });
      setData(res.data.data);
    } catch (err) {
      setError(apiError(err, 'Could not load your payouts'));
    } finally {
      setLoading(false);
    }
  }, [status, page]);

  useEffect(() => { load(); }, [load]);

  const loadDetails = async (id) => {
    setDetailsLoading((m) => ({ ...m, [id]: true }));
    setDetailsError((m) => ({ ...m, [id]: '' }));
    try {
      const res = await axiosInstance.get(`/v1/seller/payment/details/${id}`, { headers: await authHeaders() });
      setDetails((m) => ({ ...m, [id]: res.data.data }));
    } catch (err) {
      setDetailsError((m) => ({ ...m, [id]: apiError(err, 'Could not load this payout') }));
    } finally {
      setDetailsLoading((m) => ({ ...m, [id]: false }));
    }
  };

  const toggle = (id) => {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else {
        next.add(id);
        if (!details[id]) loadDetails(id);
      }
      return next;
    });
  };

  const payments = data?.payments || [];
  const pages = data?.pagination?.pages || 1;
  const failed = payments.filter((p) => p.status === 'failed').length;

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
        <SummaryCard label="Order amount" loading={loading && !data} value={inr(data?.total_net_order_amount)} hint="Value of the delivered orders in these payouts" />
        <SummaryCard label="Oykloom fees" loading={loading && !data} value={inr(data?.total_marketplace_fees)} hint="Commission, platform fee, delivery fee and GST on them" />
        <SummaryCard label="Late & cancel charges" loading={loading && !data} value={inr(data?.total_charges)} hint="Same-day orders shipped late or not shipped, and orders you cancelled" />
        <SummaryCard label="Ads cost" loading={loading && !data} value={inr(data?.total_net_ads_cost)} hint="Sponsored-listing charges taken from these payouts" />
        <SummaryCard
          label="Shipping & return fees"
          loading={loading && !data}
          value={inr((data?.total_shipping_charges || 0) + (data?.total_return_shipping_charges || 0))}
          hint={`Shipping ${inr(data?.total_shipping_charges)} · return shipping ${inr(data?.total_return_shipping_charges)}`}
        />
        <SummaryCard label={copy.total} loading={loading && !data} value={inr(data?.total_amount)} />
      </div>

      {error && (
        <div className="mb-4 flex items-center justify-between rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-medium underline">Try again</button>
        </div>
      )}

      {status === 'due' && failed > 0 && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {failed === 1 ? 'One payout' : `${failed} payouts`} could not be sent to your bank.{' '}
          <Link href="/store-manage/profile?tab=bank" className="font-medium underline">Check your bank details</Link>{' '}
          or <Link href="/store-manage/support/ticket" className="font-medium underline">raise a ticket</Link>.
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
        {loading && !data ? (
          <TableSkeleton rows={4} cols={11} />
        ) : payments.length === 0 ? (
          <div className="p-8 text-center">
            <Icon icon="solar:wallet-money-linear" className="mx-auto mb-2 text-gray-300" width="40" height="40" />
            <p className="text-gray-700 text-sm font-medium">{copy.empty}</p>
            <p className="text-gray-500 text-xs mt-1">{copy.emptyHint}</p>
          </div>
        ) : (
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">Payout date</th>
                <th className="px-4 py-3 text-right text-sm font-medium text-gray-600">Orders</th>
                <th className="px-4 py-3 text-right text-sm font-medium text-gray-600">Order amount</th>
                <th className="px-4 py-3 text-right text-sm font-medium text-gray-600">Oykloom fees</th>
                <th className="px-4 py-3 text-right text-sm font-medium text-gray-600">Charges</th>
                <th className="px-4 py-3 text-right text-sm font-medium text-gray-600">Shipping</th>
                <th className="px-4 py-3 text-right text-sm font-medium text-gray-600">Return fees</th>
                <th className="px-4 py-3 text-right text-sm font-medium text-gray-600">Ads cost</th>
                <th className="px-4 py-3 text-right text-sm font-medium text-gray-600">Net amount</th>
                <th className="px-4 py-3 text-center text-sm font-medium text-gray-600">Status</th>
                <th className="px-4 py-3 text-center text-sm font-medium text-gray-600">Action</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <Fragment key={p.details}>
                  <tr className="border-t border-gray-200">
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {fmtDate(p.payment_date)}
                      {p.transaction_id && <div className="text-xs text-gray-400">UTR {p.transaction_id}</div>}
                    </td>
                    <td className="px-4 py-3 text-sm text-right">{p.order_count}</td>
                    <td className="px-4 py-3 text-sm text-right">{inr(p.order_amount)}</td>
                    <td className="px-4 py-3 text-sm text-right">{inr(p.marketplace_fees)}</td>
                    <td className="px-4 py-3 text-sm text-right">{inr(p.charges)}</td>
                    <td className="px-4 py-3 text-sm text-right">{inr(p.shipping_charges)}</td>
                    <td className="px-4 py-3 text-sm text-right">
                      <span className="inline-flex items-center justify-end">
                        {inr(p.return_shipping_charges)}
                        {p.return_count > 0 && (
                          <span className="ml-1 bg-red-100 text-red-800 text-xs font-medium px-1.5 rounded-full" title={`${p.return_count} returned`}>
                            {p.return_count}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-right">{inr(p.ads_cost)}</td>
                    <td className="px-4 py-3 text-sm text-right font-medium">{inr(p.net_amount)}</td>
                    <td className="px-4 py-3 text-sm text-center"><PayoutBadge status={p.status} /></td>
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => toggle(p.details)}
                        aria-expanded={open.has(p.details)}
                        className="text-blue-600 hover:text-blue-700 text-sm font-medium whitespace-nowrap"
                      >
                        {open.has(p.details) ? 'Hide details' : 'View details'}
                      </button>
                    </td>
                  </tr>
                  {open.has(p.details) && (
                    <tr className="bg-gray-50">
                      <td colSpan={11} className="px-4 py-3">
                        {detailsLoading[p.details] ? (
                          <div className="bg-white p-4 rounded border border-gray-200 flex items-center justify-center gap-2 text-sm text-gray-500">
                            <Spinner size={16} /> Loading payout…
                          </div>
                        ) : details[p.details] ? (
                          <PayoutDetails details={details[p.details]} />
                        ) : (
                          <div className="bg-white p-4 rounded border border-gray-200 text-center text-sm text-red-600">
                            {detailsError[p.details] || 'Could not load this payout.'}{' '}
                            <button type="button" onClick={() => loadDetails(p.details)} className="underline">Try again</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setPage((n) => Math.max(1, n - 1))}
            disabled={page === 1 || loading}
            aria-label="Previous page"
            className="px-3 py-1 rounded border bg-white text-blue-600 hover:bg-blue-50 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
          >
            <Icon icon="solar:arrow-left-linear" width="16" height="16" />
          </button>
          <span className="text-sm text-gray-600">Page {page} of {pages}</span>
          <button
            type="button"
            onClick={() => setPage((n) => Math.min(pages, n + 1))}
            disabled={page === pages || loading}
            aria-label="Next page"
            className="px-3 py-1 rounded border bg-white text-blue-600 hover:bg-blue-50 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
          >
            <Icon icon="solar:arrow-right-linear" width="16" height="16" />
          </button>
        </div>
      )}
    </>
  );
}
