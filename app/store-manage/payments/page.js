'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { getSession } from 'next-auth/react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import axiosInstance from '../../utils/axios';
import { apiError } from '../../utils/apiError';
import { inr, fmtDate, PayoutBadge } from './_components/PayoutList';

const PERIODS = [
  { id: 'daily', label: 'Daily', help: 'Payouts received each day over the last 30 days' },
  { id: 'weekly', label: 'Weekly', help: 'Payouts received each week (from Monday) over the last 12 weeks' },
  { id: 'monthly', label: 'Monthly', help: 'Payouts received each month over the last 12 months' },
];

function Info({ text }) {
  return (
    <span title={text}>
      <Icon icon="solar:info-circle-linear" className="text-gray-400" width="16" height="16" />
    </span>
  );
}

export default function PaymentsPage() {
  const [period, setPeriod] = useState('daily');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const session = await getSession();
      const res = await axiosInstance.get('/v1/seller/payment/summary', {
        headers: { Authorization: `Bearer ${session?.accessToken}` },
        params: { period },
      });
      setData(res.data.data);
    } catch (err) {
      setError(apiError(err, 'Could not load your payments'));
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => { load(); }, [load]);

  const first = loading && !data;
  const trends = data?.payment_trends || [];
  const hasTrend = trends.some((t) => t.total);
  const deductions = data?.deductions_30d || {};
  const ads = data?.ads;

  return (
    <div className="p-3 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex justify-between items-center mb-4 border border-gray-300 bg-white shadow-sm rounded-lg px-3 py-2">
        <div className="flex">
          <div className="flex items-center justify-between mr-1 pr-3 border-r-1 border-gray-400">
            <Icon icon="solar:hand-money-linear" className="text-blue-600 mr-1" width="34" height="34" />
            <h1 className="text-lg font-semibold">Payments</h1>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/store-manage/payments/due-payments" className="text-primary text-sm hover:underline">Outstanding</Link>
          <Link href="/store-manage/payments/previous-payments" className="text-primary text-sm hover:underline">Payment history</Link>
        </div>
      </div>

      {data?.payout_hold && (
        <div role="status" className="mb-4 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <Icon icon="solar:pause-circle-linear" width="20" height="20" className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Your payouts are on hold</p>
            <p>
              {(data.payout_hold.reason || 'Oykloom is checking your account').replace(/[.!?\s]*$/, '.')} Your sales keep counting and are paid once the hold is lifted.
              {' '}Questions? Contact seller support.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-4 flex items-center justify-between rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-medium underline">Try again</button>
        </div>
      )}

      {/* Overview cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div className="bg-white p-4 rounded-lg border border-gray-200">
          <div className="flex justify-between items-center mb-2">
            <div className="flex items-center gap-1">
              <h2 className="!text-sm text-gray-600">Payments to date</h2>
              <Info text="Everything Oykloom has paid into your bank so far" />
            </div>
            <Link href="/store-manage/payments/previous-payments" className="text-blue-600 text-sm hover:text-blue-700">View history</Link>
          </div>
          <p className="text-2xl font-semibold mb-1">{first ? '…' : inr(data?.payments_to_date)}</p>
          <p className="text-xs text-gray-500 mb-3">
            {first ? '' : `${data?.payouts_completed || 0} payout${data?.payouts_completed === 1 ? '' : 's'} completed`}
          </p>
          <Link href="/store-manage/payments/previous-payments" className="flex items-center text-sm text-gray-600 hover:text-primary">
            {first ? <span>Last payment: …</span> : data?.last_payment?.date ? (
              <span>
                Last payment: {inr(data.last_payment.amount)} on {fmtDate(data.last_payment.date, 'dd MMM')}
                {data.last_payment.transaction_id && <span className="text-gray-400"> · UTR {data.last_payment.transaction_id}</span>}
              </span>
            ) : <span>No payouts yet</span>}
            <Icon icon="solar:alt-arrow-right-linear" className="mx-2" width="16" height="16" />
          </Link>
        </div>

        <div className="bg-white p-4 rounded-lg border border-gray-200">
          <div className="flex justify-between items-center mb-2">
            <div className="flex items-center gap-1">
              <h2 className="!text-sm text-gray-600">Total outstanding payment</h2>
              <Info text="Payouts that are scheduled, being processed or failed" />
            </div>
            <Link href="/store-manage/payments/due-payments" className="text-blue-600 text-sm hover:text-blue-700">View details</Link>
          </div>
          <p className="text-2xl font-semibold mb-1">{first ? '…' : inr(data?.total_outstanding_payment)}</p>
          <p className="text-xs text-gray-500 mb-3">
            {first ? '' : `${data?.outstanding_count || 0} payout${data?.outstanding_count === 1 ? '' : 's'} pending`}
            {data?.failed_count > 0 && <span className="ml-2 text-red-600">{data.failed_count} failed</span>}
          </p>
          <Link href="/store-manage/payments/due-payments" className="flex items-center text-sm text-gray-600 hover:text-primary">
            {first ? <span>Next payment: …</span> : data?.next_payment?.date ? (
              <>
                <span>Next payment: {inr(data.next_payment.amount)}</span>
                <span className="mx-2">•</span>
                <span className="text-gray-500 mr-2">Due on {fmtDate(data.next_payment.date, 'dd MMM')}</span>
                <PayoutBadge status={data.payout_hold ? 'on_hold' : data.next_payment.status} />
              </>
            ) : <span>No payout scheduled</span>}
            <Icon icon="solar:alt-arrow-right-linear" className="mx-2" width="16" height="16" />
          </Link>
        </div>
      </div>

      {/* Payouts over time */}
      <div className="bg-white rounded-lg border border-gray-200 p-4 mb-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="!text-sm font-medium text-gray-800">Payments over time</h2>
          <div className="flex items-center gap-2" role="tablist" aria-label="Chart period">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={period === p.id}
                className={`!px-3 !py-1 !text-sm rounded-lg transition-colors ${
                  period === p.id ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-100'
                }`}
                onClick={() => setPeriod(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-64 mb-2">
          {first ? (
            <div className="h-full flex items-center justify-center bg-gray-50 rounded-lg">
              <p className="text-gray-400 text-sm">Loading payment data…</p>
            </div>
          ) : hasTrend ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trends} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={12} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} width={70} />
                <Tooltip
                  formatter={(value, _name, item) => [`${inr(value)} · ${item?.payload?.count || 0} payout${item?.payload?.count === 1 ? '' : 's'}`, 'Paid']}
                  labelFormatter={(label) => label}
                />
                <Bar dataKey="total" fill="#0b503d" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center bg-gray-50 rounded-lg">
              <div className="text-center">
                <p className="text-gray-500 text-sm">No payouts in this period</p>
                <p className="text-gray-400 text-xs mt-1">Paid payouts will appear here.</p>
              </div>
            </div>
          )}
        </div>
        <p className="text-xs text-gray-500">{PERIODS.find((p) => p.id === period)?.help}</p>
      </div>

      {/* Deductions, ads and links */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex justify-between items-center mb-3">
            <div className="flex items-center gap-1">
              <h2 className="!text-sm font-medium text-gray-800">Deductions (last 30 days)</h2>
              <Info text="Charges taken from payouts created in the last 30 days" />
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex justify-between items-center text-sm">
              <span className="text-gray-600">Oykloom fees <span className="text-xs text-gray-400">(commission, platform, delivery, GST)</span></span>
              <span>{first ? '…' : inr(deductions.marketplace_fees)}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-gray-600">Late &amp; cancellation charges</span>
              <span>{first ? '…' : inr(deductions.charges)}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-gray-600">Return shipping fees{deductions.returns ? ` (${deductions.returns} return${deductions.returns === 1 ? '' : 's'})` : ''}</span>
              <span>{first ? '…' : inr(deductions.return_shipping)}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-gray-600">Ads cost</span>
              <span>{first ? '…' : inr(deductions.ads_cost)}</span>
            </div>
            <div className="pt-2 border-t">
              <div className="flex justify-between items-center text-sm font-medium">
                <span>Total</span>
                <span>{first ? '…' : inr(deductions.total)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex justify-between items-center mb-3">
            <div className="flex items-center gap-1">
              <h2 className="!text-sm font-medium text-gray-800">Ads spend</h2>
              <Info text="Sponsored-listing clicks charged in the last 30 days" />
            </div>
            {ads?.spend_30d > 0 && (
              <Link href="/store-manage/advertisement" className="text-blue-600 text-sm hover:text-blue-700">View ads</Link>
            )}
          </div>
          {ads?.spend_30d > 0 ? (
            <div className="space-y-3">
              <p className="text-2xl font-semibold">{inr(ads.spend_30d)}</p>
              <div className="flex justify-between text-sm text-gray-600">
                <span>Clicks</span><span>{Number(ads.clicks_30d || 0).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between text-sm text-gray-600">
                <span>Active campaigns</span><span>{ads.active_campaigns || 0}</span>
              </div>
              <p className="text-xs text-gray-500">Unbilled: {inr(ads.unbilled)} (taken from your next payout)</p>
            </div>
          ) : (
            <div className="text-center py-4">
              <Icon icon="solar:chart-2-linear" className="mx-auto mb-2 text-blue-600" width="48" height="48" />
              <p className="text-sm text-gray-600 mb-2">You have not spent on ads in the last 30 days</p>
              <p className="text-xs text-gray-500">Sponsor your listings so they show first in Oykloom search and category pages. You only pay when a buyer clicks.</p>
              <Link href="/store-manage/advertisement" className="mt-3 inline-block text-primary text-sm hover:underline">Try ads</Link>
            </div>
          )}
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <h2 className="!text-sm font-medium text-gray-800 mb-3">Other links</h2>
          <div className="space-y-3">
            {[
              ['/store-manage/payments/due-payments', 'Outstanding payments'],
              ['/store-manage/payments/previous-payments', 'Previous payments'],
              ['/store-manage/profile?tab=bank', 'Bank details'],
              ['/store-manage/support/ticket', 'Have a query?'],
            ].map(([href, label]) => (
              <Link key={href} href={href} className="flex justify-between items-center p-2 hover:bg-gray-50 rounded-lg group">
                <span className="text-sm text-gray-600 group-hover:text-gray-900">{label}</span>
                <Icon icon="solar:alt-arrow-right-linear" className="text-gray-400 group-hover:text-gray-600" width="16" height="16" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
