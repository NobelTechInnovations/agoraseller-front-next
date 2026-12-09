'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Icon } from '@iconify/react';
import S3Image from '../../../components/S3Image';
import { PageLoader, Spinner } from '../../../components/ui/Loader';
import { apiError } from '../../../utils/apiError';
import { addProductHref } from '../../../utils/sellerLinks';
import { btn, inr, fmtDate } from '../../inventory/_components/productUi';
import adsApi from '../_components/adsApi';
import CampaignForm from '../_components/CampaignForm';
import { AdsChart, BudgetBar, CampaignBadge, CAMPAIGN_STATUS, PLACEMENT_LABEL, RangeTabs, StatGrid, count, notShowingLabel, productsLine } from '../_components/adsUi';

const editHref = (session, productId) => addProductHref(session).replace(/\/add$/, `/edit/${productId}`);

/** What the seller can do about a product that is not showing. */
function FixLink({ product, session }) {
  const reason = product.not_serving_reason || '';
  if (reason === 'Out of stock') {
    return <Link href={`/store-manage/inventory?q=${encodeURIComponent(product.title)}`} className="text-xs text-primary hover:underline">Update stock</Link>;
  }
  if (['Draft, not submitted', 'Rejected in review'].includes(reason)) {
    return <Link href={editHref(session, product.product_id)} className="text-xs text-primary hover:underline">Edit product</Link>;
  }
  if (reason === 'Suspended by Oykloom') {
    return <Link href={`/store-manage/support/ticket?type=product&concern=Product%20suspended&product=${encodeURIComponent(product.product_id)}`} className="text-xs text-primary hover:underline">Ask why</Link>;
  }
  return null;
}

export default function CampaignPage() {
  const { campaignId } = useParams();
  const { data: session } = useSession();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await adsApi.campaign(campaignId, days));
    } catch (err) {
      setError(apiError(err, 'Could not load this campaign'));
    } finally {
      setLoading(false);
    }
  }, [campaignId, days]);

  useEffect(() => { load(); }, [load]);

  const changeStatus = async (status) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await adsApi.setStatus(campaignId, status);
      setNotice({ type: 'success', text: res.message });
      await load();
    } catch (err) {
      setNotice({ type: 'error', text: apiError(err, 'Could not change the campaign') });
    } finally {
      setBusy(false);
      setConfirmEnd(false);
    }
  };

  if (loading && !data) return <PageLoader label="Loading campaign…" />;
  if (error && !data) {
    return (
      <div className="p-4 max-w-7xl mx-auto">
        <Link href="/store-manage/advertisement" className="text-sm text-primary hover:underline">← Advertising</Link>
        <div className="mt-4 flex items-center justify-between rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-medium underline">Try again</button>
        </div>
      </div>
    );
  }

  const c = data.campaign;
  const ended = c.status === 'ended';
  const products = data.products || [];
  const notShowing = products.filter((p) => !p.serving).length;
  const running = c.effective_status === 'active';
  const endedOn = c.ended_at || c.end_date;

  return (
    <div className="p-4 max-w-7xl mx-auto">
      <Link href="/store-manage/advertisement" className="text-sm text-primary hover:underline">← Advertising</Link>

      {/* Header */}
      <div className="mt-2 mb-4 flex flex-wrap items-start justify-between gap-3 rounded-lg border border-gray-200 bg-white p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold text-gray-800">{c.name}</h1>
            <CampaignBadge status={c.effective_status} />
          </div>
          <p className="mt-1 text-sm text-gray-600">{CAMPAIGN_STATUS[c.effective_status]?.help}</p>
          <p className="mt-1 text-xs text-gray-500">
            {ended
              ? `Ran ${fmtDate(c.start_date)} to ${fmtDate(endedOn)}`
              : `${new Date(c.start_date) > new Date() ? 'Starts' : 'Started'} ${fmtDate(c.start_date)}${c.end_date ? ` · ends ${fmtDate(c.end_date)}` : ' · no end date'}`}
          </p>
        </div>
        {!ended && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn.secondary} onClick={() => setEditing(true)}>
              <Icon icon="solar:pen-linear" width="16" height="16" /> Edit
            </button>
            {c.status === 'paused' ? (
              <button type="button" className={btn.primary} disabled={busy} onClick={() => changeStatus('active')}>
                {busy ? <Spinner size={14} className="text-white" /> : <Icon icon="solar:play-linear" width="16" height="16" />} Resume
              </button>
            ) : (
              <button type="button" className={btn.secondary} disabled={busy} onClick={() => changeStatus('paused')}>
                {busy ? <Spinner size={14} /> : <Icon icon="solar:pause-linear" width="16" height="16" />} Pause
              </button>
            )}
            <button type="button" className={btn.danger} disabled={busy} onClick={() => setConfirmEnd(true)}>End</button>
          </div>
        )}
      </div>

      {notice && (
        <div role="status" className={`mb-4 flex items-center justify-between rounded-md border p-3 text-sm ${notice.type === 'success' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
          <span>{notice.text}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setNotice(null)} className="!p-0 opacity-70 hover:opacity-100">×</button>
        </div>
      )}

      {/* Settings */}
      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-4">
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <p className="text-sm text-gray-600">Cost per click</p>
          <p className="text-2xl font-semibold text-gray-900">{inr(c.cpc_bid)}</p>
          <p className="mt-1 text-xs text-gray-500">The most one click costs</p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <p className="text-sm text-gray-600">Daily budget</p>
          <p className="text-2xl font-semibold text-gray-900">{inr(c.daily_budget)}</p>
          {!ended && <div className="mt-2"><BudgetBar spent={c.spend_today} budget={c.daily_budget} /></div>}
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <p className="text-sm text-gray-600">Shows on</p>
          <p className="mt-1 text-sm font-medium text-gray-900">{c.placements.map((p) => PLACEMENT_LABEL[p]).join(' and ')}</p>
          <p className="mt-1 text-xs text-gray-500">{productsLine(c.effective_status, products.length - notShowing, products.length)}</p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <p className="text-sm text-gray-600">Extra keywords</p>
          {c.keywords?.length ? (
            <div className="mt-1 flex flex-wrap gap-1">
              {c.keywords.map((k) => <span key={k} className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">{k}</span>)}
            </div>
          ) : (
            <p className="mt-1 text-xs text-gray-500">None. Products show for searches they match.</p>
          )}
        </div>
      </div>

      {/* Performance */}
      <div className="mb-4 flex items-center justify-between">
        <h2 className="!text-base font-semibold text-gray-800">Performance</h2>
        <div className="flex items-center gap-2">
          {loading && <Spinner size={16} />}
          <RangeTabs days={days} onChange={setDays} />
        </div>
      </div>
      <div className="mb-6"><StatGrid t={c.stats} /></div>
      <div className="mb-6 rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="mb-3 !text-sm font-medium text-gray-800">Spend and clicks per day</h2>
        <AdsChart series={data.series} />
      </div>

      {/* Products */}
      <div className="mb-6 rounded-lg border border-gray-200 bg-white">
        <div className="border-b border-gray-200 px-4 py-3">
          <h2 className="!text-sm font-medium text-gray-800">Products in this campaign</h2>
          {notShowing > 0 && !ended && (
            <p className="mt-1 text-xs text-amber-700">
              {notShowing} product{notShowing === 1 ? '' : 's'} can&apos;t be advertised right now. Only live, in-stock products are shown to buyers.
            </p>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">Showing?</th>
                <th className="px-4 py-3 text-right font-medium">Views</th>
                <th className="px-4 py-3 text-right font-medium">Clicks</th>
                <th className="px-4 py-3 text-right font-medium">Spend</th>
                <th className="px-4 py-3 text-right font-medium">Orders · sales</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.product_id} className="border-b border-gray-100 last:border-b-0">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 flex-shrink-0 overflow-hidden rounded bg-gray-100">
                        {p.thumbnail ? <S3Image src={p.thumbnail} alt="" width={40} height={40} className="h-full w-full" /> : null}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-medium text-gray-900">{p.title}</div>
                        <div className="text-xs text-gray-500">{inr(p.price)} · {count(p.stock)} in stock</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {ended ? <span className="text-xs text-gray-400">Campaign ended</span> : p.serving ? (
                      <span className={`inline-flex items-center gap-1 text-xs font-medium ${running ? 'text-green-700' : 'text-gray-600'}`}>
                        <Icon icon="solar:check-circle-linear" width="14" height="14" /> {running ? 'Showing' : 'Ready to show'}
                      </span>
                    ) : (
                      <div>
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                          <Icon icon="solar:danger-triangle-linear" width="14" height="14" /> {p.not_serving_reason}
                        </span>
                        <div><FixLink product={p} session={session} /></div>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">{count(p.stats.impressions)}</td>
                  <td className="px-4 py-3 text-right">
                    {count(p.stats.clicks)}
                    <div className="text-xs text-gray-400">{p.stats.ctr}% CTR</div>
                  </td>
                  <td className="px-4 py-3 text-right">{inr(p.stats.spend)}</td>
                  <td className="px-4 py-3 text-right">{count(p.stats.orders)} · {inr(p.stats.sales)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <CampaignForm
          campaignId={campaignId}
          limits={data.limits}
          onClose={() => setEditing(false)}
          onSaved={(message) => {
            setEditing(false);
            setNotice({ type: 'success', text: message });
            load();
          }}
        />
      )}

      {confirmEnd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setConfirmEnd(false)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="end-title" className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h2 id="end-title" className="!text-lg font-semibold text-gray-900">End “{c.name}”?</h2>
            <p className="mt-2 text-sm text-gray-600">
              Its products stop showing as Sponsored within about a minute. An ended campaign can&apos;t be restarted; its numbers stay here.
              To stop for now, pause it instead.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className={btn.secondary} onClick={() => setConfirmEnd(false)} autoFocus>Keep it</button>
              <button type="button" className={btn.danger} disabled={busy} onClick={() => changeStatus('ended')}>
                {busy ? <Spinner size={14} /> : null} End campaign
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
