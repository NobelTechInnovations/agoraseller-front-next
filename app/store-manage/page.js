'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import axiosInstance from '../utils/axios';
import { apiError } from '../utils/apiError';
import { Spinner } from '../components/ui/Loader';
import { format, subDays, startOfWeek, startOfMonth } from 'date-fns';
import { getSession } from 'next-auth/react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { BsTruck, BsBox, BsArrowReturnLeft, BsCashStack } from 'react-icons/bs';

const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// Chart tabs: how far back to look and how to bucket the points.
const PERIODS = {
  daily: { label: 'Daily', note: 'One point per day, last 7 days', start: () => subDays(new Date(), 7) },
  weekly: { label: 'Weekly', note: 'One point per week, last 4 weeks', start: () => startOfWeek(subDays(new Date(), 28)) },
  monthly: { label: 'Monthly', note: 'One point per month, last 3 months', start: () => startOfMonth(subDays(new Date(), 90)) },
};

async function fetchStats(startDate, period) {
  const session = await getSession();
  const res = await axiosInstance.get('/v1/seller/dashboard', {
    headers: { Authorization: `Bearer ${session?.accessToken}` },
    params: { startDate: format(startDate, 'yyyy-MM-dd'), period },
  });
  if (!res.data?.success || !res.data.data) throw new Error('Unexpected response from the server');
  return res.data.data;
}

function Value({ loading, children }) {
  return loading
    ? <span className="mt-1 block h-6 w-16 animate-pulse rounded bg-gray-200" aria-label="Loading" />
    : <p className="text-xl font-semibold mt-0.5">{children}</p>;
}

export default function StoreDashboard() {
  // This month's figures for the cards at the top.
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState(null);

  // The chart and the totals under it follow the selected period.
  const [activeTab, setActiveTab] = useState('daily');
  const [chart, setChart] = useState(null);
  const [chartLoading, setChartLoading] = useState(true);
  const [chartError, setChartError] = useState(null);
  const chartRequest = useRef(0); // only the newest period's answer may draw the chart

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      setSummary(await fetchStats(startOfMonth(new Date()), 'daily'));
      setSummaryError(null);
    } catch (err) {
      setSummaryError(apiError(err, 'Could not load this month’s figures'));
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadChart = useCallback(async (period) => {
    const id = ++chartRequest.current;
    setChartLoading(true);
    try {
      const data = await fetchStats(PERIODS[period].start(), period);
      if (id !== chartRequest.current) return;
      setChart(data);
      setChartError(null);
    } catch (err) {
      if (id !== chartRequest.current) return;
      setChartError(apiError(err, 'Could not load the chart'));
    } finally {
      if (id === chartRequest.current) setChartLoading(false);
    }
  }, []);

  useEffect(() => { loadSummary(); }, [loadSummary]);
  useEffect(() => { loadChart(activeTab); }, [activeTab, loadChart]);

  const chartRows = (chart?.chartData?.labels || []).map((label, i) => ({
    date: label,
    orders: chart.chartData.series.orderCount[i] || 0,
    revenue: chart.chartData.series.revenue[i] || 0,
    returns: chart.chartData.series.returns[i] || 0,
    shipping: chart.chartData.series.shipping[i] || 0,
  }));
  const hasActivity = chartRows.some((r) => r.orders || r.revenue || r.returns || r.shipping);

  const cards = [
    {
      href: '/store-manage/orders?tab=pending', icon: BsBox, label: 'Open orders', value: summary?.pendingOrders ?? 0,
      note: summary?.newOrders ? `${summary.newOrders} new, waiting for you` : null,
    },
    { href: '/store-manage/orders?tab=shipped', icon: BsTruck, label: 'Shipped orders', value: summary?.shippedOrders ?? 0 },
    { href: '/store-manage/returns', icon: BsArrowReturnLeft, label: 'Return orders', value: summary?.returnOrders ?? 0 },
    { href: '/store-manage/payments', icon: BsCashStack, label: 'Revenue', value: money(summary?.totalRevenue) },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Welcome Section */}
      <div className="mb-6">
        <h3 className="text-2xl font-semibold text-gray-800">Welcome back!</h3>
        <p className="text-sm text-gray-600 mt-1">Manage your store, track orders, and grow your business with Oykloom</p>
      </div>

      {summaryError && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700" role="alert">
          <span>{summaryError}</span>
          <button type="button" onClick={loadSummary} className="font-medium underline">Try again</button>
        </div>
      )}

      {/* Quick Stats Grid: this month */}
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">
        This month <span className="normal-case font-normal tracking-normal text-gray-400">· revenue counts delivered orders (item value)</span>
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {cards.map(({ href, icon: Icon, label, value, note }) => (
          <Link key={label} href={href} className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 hover:shadow-md hover:border-primary/30 transition-shadow">
            <div className="flex items-center">
              <div className="w-10 h-10 bg-primary-light rounded-lg flex items-center justify-center mr-3">
                <Icon className="text-primary text-lg" />
              </div>
              <div>
                <p className="text-sm text-gray-600">{label}</p>
                <Value loading={summaryLoading && !summary}>{summaryError && !summary ? '—' : value}</Value>
                {note && <p className="text-xs font-medium text-amber-700">{note}</p>}
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Business Insights Section */}
      <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <h2 className="text-lg font-semibold text-gray-800 flex items-center">
            <span className="mr-2" aria-hidden>📈</span> Business Insights
            {chartLoading && chart && <Spinner size={16} className="ml-2" />}
          </h2>
          <div className="flex items-center space-x-2" role="tablist" aria-label="Chart period">
            {Object.entries(PERIODS).map(([key, p]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                className={`!px-3 !py-1 text-sm rounded-lg transition-colors ${
                  activeTab === key ? 'bg-primary-light text-primary font-medium' : 'text-gray-600 hover:bg-gray-100'
                }`}
                onClick={() => setActiveTab(key)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Chart Section */}
        <div className="h-64 mb-4">
          {chartLoading && !chart ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 bg-gray-50 rounded-lg text-gray-400">
              <Spinner size={24} />
              <p className="text-sm">Loading chart…</p>
            </div>
          ) : chartError && !chart ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 bg-gray-50 rounded-lg">
              <p className="text-sm text-red-600">{chartError}</p>
              <button type="button" onClick={() => loadChart(activeTab)} className="text-sm font-medium text-primary underline">Try again</button>
            </div>
          ) : hasActivity ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartRows} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                {/* Rupees on the left, counts on the right, so a handful of orders isn't flattened by ₹ values. */}
                <YAxis yAxisId="money" tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} width={70} />
                <YAxis yAxisId="count" orientation="right" allowDecimals={false} width={40} />
                <Tooltip formatter={(value, name) => (name === 'Revenue' || name === 'Shipping' ? [money(value), name] : [value, name])} />
                <Legend />
                <Line yAxisId="count" type="monotone" dataKey="orders" stroke="#2563eb" activeDot={{ r: 8 }} name="Orders" />
                <Line yAxisId="money" type="monotone" dataKey="revenue" stroke="#16a34a" name="Revenue" />
                <Line yAxisId="count" type="monotone" dataKey="returns" stroke="#dc2626" name="Returns" />
                <Line yAxisId="money" type="monotone" dataKey="shipping" stroke="#f97316" name="Shipping" />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center bg-gray-50 rounded-lg">
              <div className="text-center">
                <p className="text-gray-400 text-sm">No orders in this period</p>
                <p className="text-gray-500 text-xs mt-1">Your sales trend appears here once orders come in</p>
              </div>
            </div>
          )}
        </div>
        <p className="text-xs text-gray-500 mb-4">{PERIODS[activeTab].note}</p>

        {/* Totals for the selected period */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            ['Total orders', chart?.totalOrders ?? 0],
            ['Revenue', money(chart?.totalRevenue)],
            ['Shipping charges', money(chart?.totalShippingCharges)],
            ['Return orders', chart?.returnOrders ?? 0],
          ].map(([label, value]) => (
            <div key={label} className="bg-gray-50 rounded-lg p-4 border border-gray-200">
              <p className="text-sm text-gray-600 mb-2">{label}</p>
              <Value loading={chartLoading && !chart}>{chartError && !chart ? '—' : value}</Value>
            </div>
          ))}
        </div>

        <div className="mt-6 text-center">
          <Link
            href="/store-manage/analytics"
            className="inline-flex items-center px-4 py-2 text-sm font-medium text-primary bg-white border border-primary/30 rounded-lg hover:bg-primary-light transition-colors"
          >
            View more details
          </Link>
        </div>
      </div>
    </div>
  );
}
