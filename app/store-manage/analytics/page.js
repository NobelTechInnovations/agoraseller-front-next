'use client';

import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import axiosInstance from '../../utils/axios';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { Icon } from '@iconify/react';

const PERIODS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
];

function StatCard({ label, value, icon }) {
  return (
    <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center">
          <Icon icon={icon} className="text-blue-600" width="20" height="20" />
        </div>
        <div>
          <p className="text-xs text-gray-500">{label}</p>
          <p className="text-lg font-semibold text-gray-800">{value}</p>
        </div>
      </div>
    </div>
  );
}

function TrendBadge({ pct }) {
  if (pct == null) return <span className="text-gray-400 text-xs">—</span>;
  const up = pct > 0;
  const flat = pct === 0;
  return (
    <span className={`text-xs font-medium ${flat ? 'text-gray-400' : up ? 'text-green-600' : 'text-red-600'}`}>
      {flat ? '0%' : `${up ? '+' : ''}${pct}%`}
    </span>
  );
}

const PAGE_SIZE = 10;

export default function SellerAnalyticsPage() {
  const { data: session } = useSession();
  const [period, setPeriod] = useState('30d');
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState([]);
  const [keywords, setKeywords] = useState([]);
  const [organicReach, setOrganicReach] = useState([]);
  const [sales, setSales] = useState(null);
  // Pagination state for the two long tables
  const [productPage, setProductPage] = useState(1);
  const [keywordPage, setKeywordPage] = useState(1);

  const authHeaders = () => ({ headers: { Authorization: `Bearer ${session?.accessToken}` } });

  useEffect(() => {
    if (!session?.accessToken) return;

    const fetchAll = async () => {
      try {
        setLoading(true);
        const [perfRes, kwRes, reachRes, salesRes] = await Promise.all([
          axiosInstance.get(`/v1/seller/analytics/product-performance?period=${period}`, authHeaders()),
          axiosInstance.get(`/v1/seller/analytics/keyword-insights?period=${period}`, authHeaders()),
          axiosInstance.get(`/v1/seller/analytics/organic-reach?period=${period}`, authHeaders()),
          axiosInstance.get(`/v1/seller/analytics/sales-intelligence?period=${period}`, authHeaders()),
        ]);
        if (perfRes.data.success) setProducts(perfRes.data.data);
        if (kwRes.data.success) setKeywords(kwRes.data.data);
        if (reachRes.data.success) setOrganicReach(reachRes.data.data);
        if (salesRes.data.success) setSales(salesRes.data.data);
      } catch (err) {
        console.error('Error fetching seller insights:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchAll();
    // Reset pagination when the period changes so stale offsets don't strand
    // the user on an empty page after the data refreshes.
    setProductPage(1);
    setKeywordPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.accessToken, period]);

  const totals = sales?.totals || { revenue: 0, purchases: 0, views: 0 };
  const totalAtc = products.reduce((s, p) => s + p.add_to_cart, 0);

  // Paginated slices — reset page when period changes so stale offsets don't
  // leave the user on a now-empty page after the data refreshes.
  const productPageCount = Math.ceil(products.length / PAGE_SIZE);
  const pagedProducts = products.slice((productPage - 1) * PAGE_SIZE, productPage * PAGE_SIZE);
  const keywordPageCount = Math.ceil(keywords.length / PAGE_SIZE);
  const pagedKeywords = keywords.slice((keywordPage - 1) * PAGE_SIZE, keywordPage * PAGE_SIZE);

  return (
    <div className="p-4 max-w-7xl mx-auto">
      {/* Header + date range */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-3 mb-6 bg-white rounded-xl p-4 shadow-sm border border-gray-100">
        <div>
          <h1 className="text-xl font-semibold text-gray-800">Seller Insights &amp; Analytics</h1>
          <p className="text-sm text-gray-600">How your products are performing — scoped to your store only.</p>
        </div>
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1 self-start">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                period === p.value ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="text-center py-16 text-gray-400">Loading your insights...</div>
      ) : (
        <>
          {/* Overview cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <StatCard label="Revenue" value={`₹${totals.revenue.toLocaleString('en-IN')}`} icon="solar:wallet-money-linear" />
            <StatCard label="Purchases" value={totals.purchases} icon="solar:bag-check-linear" />
            <StatCard label="Product Views" value={totals.views} icon="solar:eye-linear" />
            <StatCard label="Add to Cart" value={totalAtc} icon="solar:cart-plus-linear" />
          </div>

          {/* Product Performance */}
          <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 mb-6">
            <h2 className="text-base font-semibold text-gray-800 mb-1">Product Performance</h2>
            <p className="text-xs text-gray-500 mb-4">Views, conversion, and revenue per product — trend vs the previous equal-length period.</p>

            {products.length > 0 && (
              <div className="h-64 mb-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={products.slice(0, 8).map((p) => ({ name: p.title.length > 18 ? p.title.slice(0, 18) + '…' : p.title, Views: p.views, Purchases: p.purchases }))}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={60} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Legend />
                    {/* isAnimationActive={false}: the default grow-in
                        animation was freezing partway — every bar rendered
                        stuck at ~22% of its true height, so the chart
                        silently understated every product while the axis
                        and the table below showed correct values. A chart
                        that misreports its own data is worse than no chart,
                        and this dashboard doesn't need the animation. */}
                    <Bar dataKey="Views" fill="#2563eb" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="Purchases" fill="#16a34a" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {products.length === 0 ? (
              <p className="text-sm text-gray-400 py-6 text-center">No product activity yet in this period.</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-gray-500 border-b border-gray-200">
                        <th className="py-2 pr-4">#</th>
                        <th className="py-2 pr-4">Product</th>
                        <th className="py-2 pr-4">Views</th>
                        <th className="py-2 pr-4">Unique Viewers</th>
                        <th className="py-2 pr-4">ATC Rate</th>
                        <th className="py-2 pr-4">Purchases</th>
                        <th className="py-2 pr-4">Conversion</th>
                        <th className="py-2 pr-4">Revenue</th>
                        <th className="py-2">Trend</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedProducts.map((p, i) => (
                        <tr key={p.product_id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="py-2 pr-4 text-gray-400 text-xs">{(productPage - 1) * PAGE_SIZE + i + 1}</td>
                          <td className="py-2 pr-4 max-w-[200px] truncate font-medium">{p.title}</td>
                          <td className="py-2 pr-4">{p.views}</td>
                          <td className="py-2 pr-4">{p.unique_viewers}</td>
                          <td className="py-2 pr-4">{p.add_to_cart_rate}%</td>
                          <td className="py-2 pr-4">{p.purchases}</td>
                          <td className="py-2 pr-4">{p.conversion_rate}%</td>
                          <td className="py-2 pr-4">₹{p.revenue.toLocaleString('en-IN')}</td>
                          <td className="py-2"><TrendBadge pct={p.trend?.views_delta_pct} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {/* Pagination row */}
                {productPageCount > 1 && (
                  <div className="flex items-center justify-between mt-3 text-xs text-gray-500">
                    <span>
                      Showing {(productPage - 1) * PAGE_SIZE + 1}–{Math.min(productPage * PAGE_SIZE, products.length)} of {products.length} products
                    </span>
                    <div className="flex gap-1">
                      <button
                        onClick={() => setProductPage((p) => Math.max(1, p - 1))}
                        disabled={productPage === 1}
                        className="px-2 py-1 rounded border border-gray-200 disabled:opacity-40 hover:bg-gray-100"
                      >← Prev</button>
                      {Array.from({ length: productPageCount }, (_, idx) => idx + 1).map((pg) => (
                        <button
                          key={pg}
                          onClick={() => setProductPage(pg)}
                          className={`px-2 py-1 rounded border ${pg === productPage ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-200 hover:bg-gray-100'}`}
                        >{pg}</button>
                      ))}
                      <button
                        onClick={() => setProductPage((p) => Math.min(productPageCount, p + 1))}
                        disabled={productPage === productPageCount}
                        className="px-2 py-1 rounded border border-gray-200 disabled:opacity-40 hover:bg-gray-100"
                      >Next →</button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Search Keyword Intelligence */}
          <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 mb-6">
            <h2 className="text-base font-semibold text-gray-800 mb-1">Search Keyword Intelligence</h2>
            <p className="text-xs text-gray-500 mb-4">Keywords whose search results included at least one of your products.</p>

            {keywords.length === 0 ? (
              <p className="text-sm text-gray-400 py-6 text-center">No search activity involving your products yet.</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-gray-500 border-b border-gray-200">
                        <th className="py-2 pr-4">#</th>
                        <th className="py-2 pr-4">Keyword</th>
                        <th className="py-2 pr-4">Search Volume</th>
                        <th className="py-2 pr-4">Your Impressions</th>
                        <th className="py-2 pr-4">Your Clicks</th>
                        <th className="py-2 pr-4">CTR</th>
                        <th className="py-2 pr-4">Est. Revenue</th>
                        <th className="py-2">Opportunity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedKeywords.map((k, i) => (
                        <tr key={k.keyword} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="py-2 pr-4 text-gray-400 text-xs">{(keywordPage - 1) * PAGE_SIZE + i + 1}</td>
                          <td className="py-2 pr-4 font-medium">{k.keyword}</td>
                          <td className="py-2 pr-4">{k.search_volume}</td>
                          <td className="py-2 pr-4">{k.seller_impressions}</td>
                          <td className="py-2 pr-4">{k.seller_clicks}</td>
                          <td className="py-2 pr-4">{k.ctr}%</td>
                          <td className="py-2 pr-4">₹{k.est_revenue.toLocaleString('en-IN')}</td>
                          <td className="py-2">
                            {k.opportunity && (
                              <span className="px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-800">
                                High demand, low visibility
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {keywordPageCount > 1 && (
                  <div className="flex items-center justify-between mt-3 text-xs text-gray-500">
                    <span>
                      Showing {(keywordPage - 1) * PAGE_SIZE + 1}–{Math.min(keywordPage * PAGE_SIZE, keywords.length)} of {keywords.length} keywords
                    </span>
                    <div className="flex gap-1">
                      <button
                        onClick={() => setKeywordPage((p) => Math.max(1, p - 1))}
                        disabled={keywordPage === 1}
                        className="px-2 py-1 rounded border border-gray-200 disabled:opacity-40 hover:bg-gray-100"
                      >← Prev</button>
                      {Array.from({ length: keywordPageCount }, (_, idx) => idx + 1).map((pg) => (
                        <button
                          key={pg}
                          onClick={() => setKeywordPage(pg)}
                          className={`px-2 py-1 rounded border ${pg === keywordPage ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-200 hover:bg-gray-100'}`}
                        >{pg}</button>
                      ))}
                      <button
                        onClick={() => setKeywordPage((p) => Math.min(keywordPageCount, p + 1))}
                        disabled={keywordPage === keywordPageCount}
                        className="px-2 py-1 rounded border border-gray-200 disabled:opacity-40 hover:bg-gray-100"
                      >Next →</button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Organic Reach & Impressions */}
          <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 mb-6">
            <h2 className="text-base font-semibold text-gray-800 mb-1">Organic Reach &amp; Impressions</h2>
            <p className="text-xs text-gray-500 mb-4">Where your products are actually being discovered.</p>

            {organicReach.length === 0 ? (
              <p className="text-sm text-gray-400 py-6 text-center">No impression data yet in this period.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {organicReach.map((r) => (
                  <div key={r.source} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                    <p className="text-xs font-semibold text-gray-700 uppercase mb-2">{r.source}</p>
                    <div className="grid grid-cols-2 gap-y-1 text-xs text-gray-600">
                      <span>Impressions</span><span className="text-right font-medium">{r.impressions}</span>
                      <span>Reach</span><span className="text-right font-medium">{r.reach}</span>
                      <span>Clicks</span><span className="text-right font-medium">{r.clicks}</span>
                      <span>CTR</span><span className="text-right font-medium">{r.ctr}%</span>
                      <span>Purchases</span><span className="text-right font-medium">{r.purchases}</span>
                      <span>Revenue</span><span className="text-right font-medium">₹{r.revenue.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sales Intelligence */}
          <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
            <h2 className="text-base font-semibold text-gray-800 mb-1">Sales Intelligence</h2>
            <p className="text-xs text-gray-500 mb-4">What&apos;s happening and what it might mean — rule-based observations, not guarantees.</p>

            {sales?.insights?.length > 0 ? (
              <ul className="space-y-2 mb-4">
                {sales.insights.map((text, i) => (
                  <li key={i} className="flex gap-2 text-sm text-gray-700 bg-blue-50 rounded-lg px-3 py-2">
                    <Icon icon="solar:lightbulb-linear" className="text-blue-500 shrink-0 mt-0.5" width="16" height="16" />
                    {text}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-400 mb-4">Not enough data yet to generate insights for this period.</p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Best Sellers</h3>
                {sales?.best_sellers?.length > 0 ? sales.best_sellers.map((p) => (
                  <div key={p.product_id} className="text-sm text-gray-700 py-1 truncate">{p.title} <span className="text-gray-400">₹{p.revenue.toLocaleString('en-IN')}</span></div>
                )) : <p className="text-xs text-gray-400">—</p>}
              </div>
              <div>
                <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Fastest Growing</h3>
                {sales?.fastest_growing?.length > 0 ? sales.fastest_growing.map((p) => (
                  <div key={p.product_id} className="text-sm text-gray-700 py-1 truncate">{p.title} <TrendBadge pct={p.trend?.views_delta_pct} /></div>
                )) : <p className="text-xs text-gray-400">—</p>}
              </div>
              <div>
                <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Declining</h3>
                {sales?.declining?.length > 0 ? sales.declining.map((p) => (
                  <div key={p.product_id} className="text-sm text-gray-700 py-1 truncate">{p.title} <TrendBadge pct={p.trend?.views_delta_pct} /></div>
                )) : <p className="text-xs text-gray-400">—</p>}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
