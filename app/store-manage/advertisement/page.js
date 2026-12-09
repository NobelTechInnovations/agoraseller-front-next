'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@iconify/react';
import S3Image from '../../components/S3Image';
import { Spinner, TableSkeleton } from '../../components/ui/Loader';
import { apiError } from '../../utils/apiError';
import { btn, inr, fmtDate } from '../inventory/_components/productUi';
import adsApi from './_components/adsApi';
import CampaignForm from './_components/CampaignForm';
import { BudgetBar, CampaignBadge, PLACEMENT_LABEL, RangeTabs, StatGrid, count, notShowingLabel, productsLine } from './_components/adsUi';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'running', label: 'Running', match: (s) => ['active', 'budget_reached', 'scheduled'].includes(s) },
  { key: 'paused', label: 'Paused', match: (s) => s === 'paused' },
  { key: 'ended', label: 'Ended', match: (s) => s === 'ended' },
];

export default function AdvertisingPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState(null); // { campaignId? }
  const [busy, setBusy] = useState(''); // campaign id being changed
  const [confirmEnd, setConfirmEnd] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await adsApi.overview(days));
    } catch (err) {
      setError(apiError(err, 'Could not load your ads'));
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => { load(); }, [load]);

  const changeStatus = async (c, status) => {
    setBusy(c._id);
    setNotice(null);
    try {
      const res = await adsApi.setStatus(c._id, status);
      setNotice({ type: 'success', text: res.message });
      await load();
    } catch (err) {
      setNotice({ type: 'error', text: apiError(err, 'Could not change the campaign') });
    } finally {
      setBusy('');
      setConfirmEnd(null);
    }
  };

  const first = loading && !data;
  const campaigns = data?.campaigns || [];
  const f = FILTERS.find((x) => x.key === filter);
  const shown = f?.match ? campaigns.filter((c) => f.match(c.effective_status)) : campaigns;
  const running = campaigns.filter((c) => ['active', 'budget_reached'].includes(c.effective_status)).length;

  return (
    <div className="p-4 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <Icon icon="solar:chart-2-linear" className="text-primary" width="32" height="32" />
          <div>
            <h1 className="text-xl font-semibold text-gray-800">Advertising</h1>
            <p className="text-sm text-gray-600">Sponsor your products at the top of Oykloom search results and category pages. You pay only when a buyer clicks.</p>
          </div>
        </div>
        <button type="button" className={btn.primary} onClick={() => setForm({})}>
          <Icon icon="solar:add-circle-linear" width="18" height="18" /> Create campaign
        </button>
      </div>

      {error && (
        <div className="mb-4 flex items-center justify-between rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-medium underline">Try again</button>
        </div>
      )}
      {notice && (
        <div role="status" className={`mb-4 flex items-center justify-between rounded-md border p-3 text-sm ${notice.type === 'success' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
          <span>{notice.text}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setNotice(null)} className="!p-0 opacity-70 hover:opacity-100">×</button>
        </div>
      )}

      {/* Performance */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-gray-600">
          {first ? 'Loading…' : (
            <>
              Today: <strong className="text-gray-900">{inr(data?.today?.spend || 0)}</strong> spent of {inr(data?.today?.budget || 0)} daily budget
              {' · '}{running} campaign{running === 1 ? '' : 's'} running
              {data?.unbilled > 0 && <span className="text-gray-500"> · {inr(data.unbilled)} to be taken from your next payout</span>}
            </>
          )}
        </div>
        <RangeTabs days={days} onChange={setDays} />
      </div>
      <div className="mb-6">
        <StatGrid t={data?.totals} loading={first} />
      </div>

      {/* Campaigns */}
      <div className="mb-6 rounded-lg border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4">
          <div className="flex text-sm" role="tablist" aria-label="Campaigns">
            {FILTERS.map((x) => {
              const n = x.match ? campaigns.filter((c) => x.match(c.effective_status)).length : campaigns.length;
              return (
                <button
                  key={x.key}
                  type="button"
                  role="tab"
                  aria-selected={filter === x.key}
                  onClick={() => setFilter(x.key)}
                  className={`border-b-2 !px-4 !py-3 ${filter === x.key ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                >
                  {x.label} <span className="text-xs text-gray-400">({n})</span>
                </button>
              );
            })}
          </div>
        </div>

        {first ? (
          <div className="p-4"><TableSkeleton rows={3} cols={7} /></div>
        ) : campaigns.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <Icon icon="solar:chart-2-linear" className="mx-auto mb-3 text-blue-600" width="48" height="48" />
            <h3 className="mb-1 font-medium text-gray-800">No campaigns yet</h3>
            <p className="mx-auto mb-4 max-w-lg text-sm text-gray-500">
              Pick the products you want buyers to see first, set what one click is worth to you and a daily budget. Your products show marked
              “Sponsored” on matching searches and category pages, only to buyers you can deliver to.
            </p>
            <button type="button" className={btn.primary} onClick={() => setForm({})}>Create your first campaign</button>
          </div>
        ) : shown.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-500">No {f.label.toLowerCase()} campaigns.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="px-4 py-3 font-medium">Campaign</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Cost per click</th>
                  <th className="px-4 py-3 font-medium">Today</th>
                  <th className="px-4 py-3 text-right font-medium">Clicks</th>
                  <th className="px-4 py-3 text-right font-medium">Spend</th>
                  <th className="px-4 py-3 text-right font-medium">Orders · sales</th>
                  <th className="px-4 py-3 text-right font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c._id} className="border-b border-gray-100 align-top last:border-b-0 hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <div className="flex items-start gap-3">
                        <div className="flex -space-x-2">
                          {(c.preview || []).slice(0, 3).map((src, i) => (
                            <div key={`${c._id}-${i}`} className="h-9 w-9 overflow-hidden rounded border-2 border-white bg-gray-100">
                              <S3Image src={src} alt="" width={36} height={36} className="h-full w-full" />
                            </div>
                          ))}
                        </div>
                        <div className="min-w-0">
                          <Link href={`/store-manage/advertisement/${c._id}`} className="font-medium text-gray-900 hover:text-primary hover:underline">{c.name}</Link>
                          <div className="text-xs text-gray-500">
                            {productsLine(c.effective_status, c.products_live, c.products_total)} · {c.placements.map((p) => PLACEMENT_LABEL[p]).join(', ')}
                          </div>
                          {c.products_live < c.products_total && c.effective_status !== 'ended' && (
                            <Link href={`/store-manage/advertisement/${c._id}`} className="text-xs text-amber-700 hover:underline">
                              {notShowingLabel(c.effective_status, c.products_total - c.products_live)}
                            </Link>
                          )}
                          {c.end_date && c.effective_status !== 'ended' && <div className="text-xs text-gray-400">Ends {fmtDate(c.end_date)}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><CampaignBadge status={c.effective_status} /></td>
                    <td className="px-4 py-3 text-gray-800">{inr(c.cpc_bid)}</td>
                    <td className="px-4 py-3">
                      {c.effective_status === 'ended' ? <span className="text-xs text-gray-400">—</span> : <BudgetBar spent={c.spend_today} budget={c.daily_budget} />}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {count(c.stats.clicks)}
                      <div className="text-xs text-gray-400">{c.stats.ctr}% CTR</div>
                    </td>
                    <td className="px-4 py-3 text-right">{inr(c.stats.spend)}</td>
                    <td className="px-4 py-3 text-right">
                      {count(c.stats.orders)} · {inr(c.stats.sales)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Link href={`/store-manage/advertisement/${c._id}`} className={btn.secondary}>View</Link>
                        {c.status !== 'ended' && (
                          <>
                            <button type="button" className={btn.secondary} onClick={() => setForm({ campaignId: c._id })}>Edit</button>
                            {c.status === 'paused' ? (
                              <button type="button" className={btn.secondary} disabled={busy === c._id} onClick={() => changeStatus(c, 'active')}>
                                {busy === c._id ? <Spinner size={14} /> : null} Resume
                              </button>
                            ) : (
                              <button type="button" className={btn.secondary} disabled={busy === c._id} onClick={() => changeStatus(c, 'paused')}>
                                {busy === c._id ? <Spinner size={14} /> : null} Pause
                              </button>
                            )}
                            <button type="button" className={btn.danger} disabled={busy === c._id} onClick={() => setConfirmEnd(c)}>End</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* How it works */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          ['solar:box-linear', 'Pick products and a bid', 'Choose live products, what one click is worth to you (₹2–₹100) and a daily budget.'],
          ['solar:eye-linear', 'Buyers see them first', 'Your products show marked “Sponsored” at the top of matching searches and category pages, to buyers you can deliver to. Highest bid first.'],
          ['solar:wallet-money-linear', 'Pay per click', 'Never more than your bid or daily budget. Charges are taken from your next payout as Ads cost.'],
        ].map(([icon, title, text]) => (
          <div key={title} className="rounded-lg border border-gray-200 bg-white p-4">
            <Icon icon={icon} className="mb-2 text-primary" width="24" height="24" />
            <h3 className="mb-1 text-sm font-semibold text-gray-800">{title}</h3>
            <p className="text-xs text-gray-600">{text}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-gray-500">
        Questions? <Link href="/store-manage/support/faqs#faq-ads-how" className="text-primary hover:underline">How sponsored listings work</Link>
        {' · '}<Link href="/store-manage/support/ticket?type=payment&concern=Ads%20charges" className="text-primary hover:underline">Ask about ads charges</Link>
      </p>

      {form && (
        <CampaignForm
          campaignId={form.campaignId}
          limits={data?.limits}
          onClose={() => setForm(null)}
          onSaved={(message) => {
            setForm(null);
            setNotice({ type: 'success', text: message });
            load();
          }}
        />
      )}

      {confirmEnd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setConfirmEnd(null)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="end-title" className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h2 id="end-title" className="!text-lg font-semibold text-gray-900">End “{confirmEnd.name}”?</h2>
            <p className="mt-2 text-sm text-gray-600">
              Its products stop showing as Sponsored within about a minute. An ended campaign can&apos;t be restarted; its numbers stay here.
              To stop for now, pause it instead.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className={btn.secondary} onClick={() => setConfirmEnd(null)} autoFocus>Keep it</button>
              <button type="button" className={btn.danger} disabled={busy === confirmEnd._id} onClick={() => changeStatus(confirmEnd, 'ended')}>
                {busy === confirmEnd._id ? <Spinner size={14} /> : null} End campaign
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
