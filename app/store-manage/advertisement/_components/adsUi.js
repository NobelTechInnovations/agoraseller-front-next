'use client';

import { Icon } from '@iconify/react';
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { inr } from '../../inventory/_components/productUi';

/* Shared bits for the Advertising pages. */

export const RANGES = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
];

// effective_status from the API → what the seller sees
export const CAMPAIGN_STATUS = {
  active: { label: 'Running', tone: 'bg-green-100 text-green-800', help: 'Showing to buyers on matching searches and category pages.' },
  scheduled: { label: 'Scheduled', tone: 'bg-info-100 text-info-800', help: 'Starts showing on the start date.' },
  budget_reached: { label: 'Budget used today', tone: 'bg-amber-100 text-amber-800', help: "Today's budget is used up. Ads show again tomorrow, or now if you raise the budget." },
  paused: { label: 'Paused', tone: 'bg-gray-200 text-gray-700', help: 'Not showing. Resume to show it again.' },
  ended: { label: 'Ended', tone: 'bg-gray-100 text-gray-500', help: 'Finished. Its numbers stay here; create a new campaign to advertise again.' },
};

export function CampaignBadge({ status }) {
  const s = CAMPAIGN_STATUS[status] || { label: status, tone: 'bg-gray-100 text-gray-700' };
  return (
    <span title={s.help} className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${s.tone}`}>
      {s.label}
    </span>
  );
}

export const PLACEMENT_LABEL = { search: 'Search results', category: 'Category pages' };

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "2 of 4 products showing", but only a running campaign is actually showing anything. */
export function productsLine(status, live, total) {
  if (status === 'ended') return plural(total, 'product');
  return `${live} of ${plural(total, 'product')} ${status === 'active' ? 'showing' : 'ready to show'}`;
}

/** Link text for products that can't be advertised (draft, out of stock…). */
export const notShowingLabel = (status, n) => `${n} ${status === 'active' ? 'not showing' : "can't show"}: see why`;

export const count = (n) => Number(n || 0).toLocaleString('en-IN');

export function RangeTabs({ days, onChange }) {
  return (
    <div className="flex items-center gap-2" role="tablist" aria-label="Date range">
      {RANGES.map((r) => (
        <button
          key={r.days}
          type="button"
          role="tab"
          aria-selected={days === r.days}
          onClick={() => onChange(r.days)}
          className={`!px-3 !py-1 !text-sm rounded-lg transition-colors ${days === r.days ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-100'}`}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub, help, icon }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="mb-1 flex items-center gap-1 text-sm text-gray-600">
        {icon && <Icon icon={icon} className="text-gray-400" width="16" height="16" />}
        <span>{label}</span>
        {help && (
          <span title={help}>
            <Icon icon="solar:info-circle-linear" className="text-gray-400" width="14" height="14" />
          </span>
        )}
      </div>
      <p className="text-2xl font-semibold text-gray-900">{value}</p>
      {sub ? <p className="mt-1 text-xs text-gray-500">{sub}</p> : null}
    </div>
  );
}

/** Six cards: spend, clicks, impressions, cost per click, orders/sales, return on spend. */
export function StatGrid({ t, loading }) {
  const v = (x) => (loading ? '…' : x);
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Stat label="Ad spend" icon="solar:wallet-money-linear" value={v(inr(t?.spend || 0))} sub={loading ? '' : `${count(t?.charged_clicks)} paid click${t?.charged_clicks === 1 ? '' : 's'}`} />
      <Stat label="Clicks" icon="solar:cursor-linear" value={v(count(t?.clicks))} sub={loading ? '' : `${t?.ctr || 0}% of views`} help="Buyers who opened a sponsored product. Repeat clicks by the same buyer within 30 minutes count once." />
      <Stat label="Views" icon="solar:eye-linear" value={v(count(t?.impressions))} help="Times your sponsored products were shown on a page." />
      <Stat label="Orders from ads" icon="solar:bag-check-linear" value={v(count(t?.orders))} sub={loading ? '' : `${inr(t?.sales || 0)} sales`} help="Orders from a logged-in buyer for a product they clicked within 7 days of the click. Cancelled orders don't count." />
    </div>
  );
}

/** Daily spend (bars) and clicks (line). */
export function AdsChart({ series = [], loading }) {
  const has = series.some((d) => d.spend || d.clicks || d.impressions);
  if (loading && !series.length) {
    return <div className="flex h-64 items-center justify-center rounded-lg bg-gray-50 text-sm text-gray-400">Loading…</div>;
  }
  if (!has) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg bg-gray-50 text-center">
        <div>
          <p className="text-sm text-gray-500">No ad activity in this period</p>
          <p className="mt-1 text-xs text-gray-400">Views, clicks and spend appear here once buyers see your sponsored products.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={series} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={12} />
          <YAxis yAxisId="spend" tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${v}`} width={56} />
          <YAxis yAxisId="clicks" orientation="right" tick={{ fontSize: 11 }} allowDecimals={false} width={36} />
          <Tooltip
            formatter={(value, name) => (name === 'Spend' ? [inr(value), name] : [count(value), name])}
            labelFormatter={(label, items) => {
              const d = items?.[0]?.payload;
              return d ? `${label} · ${count(d.impressions)} views` : label;
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar yAxisId="spend" dataKey="spend" name="Spend" fill="#0b503d" radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Line yAxisId="clicks" dataKey="clicks" name="Clicks" type="monotone" stroke="#f59e0b" strokeWidth={2} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** "₹32 of ₹50 today" with a bar. */
export function BudgetBar({ spent = 0, budget = 0 }) {
  const pct = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
  return (
    <div className="min-w-[110px]">
      <div className="text-xs text-gray-600">{inr(spent)} of {inr(budget)}</div>
      <div className="mt-1 h-1.5 w-full rounded-full bg-gray-100">
        <div className={`h-1.5 rounded-full ${pct >= 100 ? 'bg-amber-500' : 'bg-primary'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
