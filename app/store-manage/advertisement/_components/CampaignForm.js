'use client';

import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import S3Image from '../../../components/S3Image';
import { Spinner } from '../../../components/ui/Loader';
import { apiError } from '../../../utils/apiError';
import productApi from '../../inventory/_components/api';
import { Modal, StatusBadge, btn, inr } from '../../inventory/_components/productUi';
import adsApi from './adsApi';

const DEFAULT_LIMITS = { minCpc: 2, maxCpc: 100, minDailyBudget: 50, maxDailyBudget: 100000, maxProducts: 50 };

/**
 * Create or edit a sponsored-listing campaign: the basics only (name,
 * products, bid, daily budget). A new campaign starts now and shows in search
 * results and category pages; editing keeps everything else as it was.
 * campaignId: edit that campaign (loaded here); none: create a new one.
 */
export default function CampaignForm({ campaignId = null, limits: givenLimits, onClose, onSaved }) {
  const limits = useMemo(() => ({ ...DEFAULT_LIMITS, ...(givenLimits || {}) }), [givenLimits]);
  const editing = Boolean(campaignId);

  const [loading, setLoading] = useState(editing);
  const [name, setName] = useState('');
  const [selected, setSelected] = useState([]); // product ids, in order picked
  const [known, setKnown] = useState({}); // product_id → { title, thumbnail, status, price, stock }
  const [cpc, setCpc] = useState('');
  const [budget, setBudget] = useState('');

  const [q, setQ] = useState('');
  const [products, setProducts] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [suggestion, setSuggestion] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Edit: load the campaign (its products come with titles and pictures)
  useEffect(() => {
    if (!editing) return;
    let live = true;
    adsApi.campaign(campaignId, 7)
      .then((d) => {
        if (!live) return;
        const c = d.campaign;
        setName(c.name);
        setSelected(c.product_ids);
        setKnown(Object.fromEntries(d.products.map((p) => [p.product_id, p])));
        setCpc(String(c.cpc_bid));
        setBudget(String(c.daily_budget));
      })
      .catch((err) => live && setError(apiError(err, 'Could not load this campaign')))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [campaignId, editing]);

  // The seller's products to pick from (searchable)
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      setListLoading(true);
      setListError('');
      try {
        const d = await productApi.list({ q: q || undefined, limit: 50, sort: 'updated' });
        if (!live) return;
        const rows = (d.products || []).filter((p) => p.status !== 'archived');
        setProducts(rows);
        setKnown((k) => ({ ...k, ...Object.fromEntries(rows.map((p) => [p.product_id, p])) }));
      } catch (err) {
        if (live) setListError(apiError(err, 'Could not load your products'));
      } finally {
        if (live) setListLoading(false);
      }
    }, q ? 300 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [q]);

  // What other sellers bid for these products' categories
  const selectedKey = selected.join(',');
  useEffect(() => {
    if (!selected.length) { setSuggestion(null); return; }
    let live = true;
    const t = setTimeout(() => {
      adsApi.suggestCpc(selected).then((s) => live && setSuggestion(s)).catch(() => live && setSuggestion(null));
    }, 400);
    return () => { live = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey]);

  const toggle = (id) => {
    setSelected((list) => {
      if (list.includes(id)) return list.filter((x) => x !== id);
      if (list.length >= limits.maxProducts) return list;
      return [...list, id];
    });
  };

  const cpcNum = Number(cpc);
  const budgetNum = Number(budget);
  const clicksPerDay = cpcNum > 0 && budgetNum > 0 ? Math.floor(budgetNum / cpcNum) : null;

  const problems = useMemo(() => {
    const p = [];
    if (!name.trim()) p.push('Give the campaign a name');
    if (!selected.length) p.push('Pick at least one product');
    if (!(cpcNum >= limits.minCpc && cpcNum <= limits.maxCpc)) p.push(`Cost per click must be ₹${limits.minCpc}–₹${limits.maxCpc}`);
    if (!(budgetNum >= limits.minDailyBudget && budgetNum <= limits.maxDailyBudget)) p.push(`Daily budget must be ₹${limits.minDailyBudget}–₹${limits.maxDailyBudget.toLocaleString('en-IN')}`);
    else if (cpcNum > 0 && budgetNum < cpcNum) p.push('The daily budget must cover at least one click');
    return p;
  }, [name, selected, cpcNum, budgetNum, limits]);

  const save = async () => {
    if (problems.length) { setError(problems[0]); return; }
    setSaving(true);
    setError('');
    const body = { name: name.trim(), product_ids: selected, cpc_bid: cpcNum, daily_budget: budgetNum };
    // new campaigns show everywhere and start now; edits keep placements, keywords and dates
    if (!editing) body.placements = ['search', 'category'];
    try {
      const res = editing ? await adsApi.update(campaignId, body) : await adsApi.create(body);
      onSaved?.(res.message, res.data);
    } catch (err) {
      setError(apiError(err, 'Could not save the campaign'));
      setSaving(false);
    }
  };

  const footer = (
    <>
      {error && <p role="alert" className="mr-auto text-sm text-red-600">{error}</p>}
      <button type="button" className={btn.secondary} onClick={onClose} disabled={saving}>Cancel</button>
      <button type="button" className={btn.primary} onClick={save} disabled={saving || loading}>
        {saving ? <Spinner size={14} className="text-white" /> : null}
        {editing ? 'Save changes' : 'Start campaign'}
      </button>
    </>
  );

  return (
    <Modal
      title={editing ? 'Edit campaign' : 'New sponsored campaign'}
      subtitle="Your products show marked “Sponsored” in matching searches and category pages, and in the ad spaces across the Oykloom website: home page, menu, product pages and cart. You pay only when a buyer clicks."
      onClose={onClose}
      footer={footer}
      size="max-w-3xl"
      labelId="campaign-form-title"
    >
      {loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-gray-500"><Spinner size={18} /> Loading the campaign…</div>
      ) : (
        <div className="space-y-6">
          {/* Name */}
          <div>
            <label htmlFor="ad-name" className="mb-1 block text-sm font-medium text-gray-800">Campaign name</label>
            <input
              id="ad-name"
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Mango season"
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
            <p className="mt-1 text-xs text-gray-500">Only you see the name.</p>
          </div>

          {/* Products */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm font-medium text-gray-800">Products to promote</span>
              <span className="text-xs text-gray-500">{selected.length} of {limits.maxProducts} max</span>
            </div>
            {selected.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {selected.map((id) => (
                  <span key={id} className="inline-flex max-w-[240px] items-center gap-1 rounded-full bg-primary-light px-2 py-0.5 text-xs text-gray-800">
                    <span className="truncate">{known[id]?.title || id}</span>
                    <button type="button" aria-label={`Remove ${known[id]?.title || id}`} onClick={() => toggle(id)} className="!p-0 text-gray-500 hover:text-red-600">
                      <Icon icon="solar:close-circle-linear" width="14" height="14" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="rounded-lg border border-gray-200">
              <div className="relative border-b border-gray-200">
                <Icon icon="solar:magnifer-linear" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" width="16" height="16" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search your products"
                  aria-label="Search your products"
                  className="w-full rounded-t-lg py-2 pl-9 pr-3 text-sm focus:outline-none"
                />
              </div>
              <div className="max-h-64 overflow-y-auto">
                {listLoading ? (
                  <div className="flex items-center gap-2 p-4 text-sm text-gray-500"><Spinner size={16} /> Loading your products…</div>
                ) : listError ? (
                  <p className="p-4 text-sm text-red-600">{listError}</p>
                ) : products.length === 0 ? (
                  <p className="p-4 text-sm text-gray-500">{q ? 'No products match your search.' : 'You have no products to promote yet.'}</p>
                ) : products.map((p) => {
                  const on = selected.includes(p.product_id);
                  const full = !on && selected.length >= limits.maxProducts;
                  const note = p.status !== 'published' ? 'Shows once live' : p.stock === 0 ? 'Out of stock: shows after restock' : null;
                  return (
                    <label key={p.product_id} className={`flex cursor-pointer items-center gap-3 border-b border-gray-100 px-3 py-2 last:border-b-0 hover:bg-gray-50 ${full ? 'opacity-50' : ''}`}>
                      <input type="checkbox" checked={on} disabled={full} onChange={() => toggle(p.product_id)} className="accent-blue-600" />
                      <div className="h-9 w-9 flex-shrink-0 overflow-hidden rounded bg-gray-100">
                        {p.thumbnail ? <S3Image src={p.thumbnail} alt="" width={36} height={36} className="h-full w-full" /> : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm text-gray-900">{p.title || 'Untitled product'}</div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                          <span>{inr(p.price?.selling_price)}</span>
                          {p.stock !== null && p.stock !== undefined && <span>{p.stock} in stock</span>}
                          {note && <span className="text-amber-700">{note}</span>}
                        </div>
                      </div>
                      {p.status !== 'published' && <StatusBadge status={p.status} />}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bid and budget */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ad-cpc" className="mb-1 block text-sm font-medium text-gray-800">Cost per click (₹)</label>
              <input
                id="ad-cpc"
                type="number"
                inputMode="decimal"
                min={limits.minCpc}
                max={limits.maxCpc}
                step="0.5"
                value={cpc}
                onChange={(e) => setCpc(e.target.value)}
                placeholder={suggestion ? String(suggestion.suggested) : `${limits.minCpc}–${limits.maxCpc}`}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
              <div className="mt-1 text-xs text-gray-500">
                The most you pay for one click (₹{limits.minCpc}–₹{limits.maxCpc}). Ads are ranked by bid × ad quality (how often buyers click your ads); you pay just enough to beat the next ad, never more than your bid.
                {suggestion && (
                  <div className="mt-1 rounded bg-blue-50 px-2 py-1 text-blue-900">
                    {suggestion.basis === 'default' ? (
                      <>No other sellers are advertising here yet. ₹{suggestion.suggested} is a good start.</>
                    ) : (
                      <>
                        {suggestion.competing_campaigns} other campaign{suggestion.competing_campaigns === 1 ? '' : 's'}
                        {suggestion.basis === 'category' ? ` in ${suggestion.categories.join(', ')}` : ' on Oykloom'} bid ₹{suggestion.low}–₹{suggestion.high}.
                        {' '}Suggested: <strong>₹{suggestion.suggested}</strong>
                      </>
                    )}
                    {String(suggestion.suggested) !== cpc && (
                      <button type="button" onClick={() => setCpc(String(suggestion.suggested))} className="ml-2 !p-0 font-medium text-primary underline">Use it</button>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div>
              <label htmlFor="ad-budget" className="mb-1 block text-sm font-medium text-gray-800">Daily budget (₹)</label>
              <input
                id="ad-budget"
                type="number"
                inputMode="decimal"
                min={limits.minDailyBudget}
                max={limits.maxDailyBudget}
                step="10"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder={`At least ${limits.minDailyBudget}`}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
              <p className="mt-1 text-xs text-gray-500">
                The most you spend in a day. When it is used up, ads stop until midnight.
                {clicksPerDay !== null && clicksPerDay > 0 && <> About <strong>{clicksPerDay}</strong> click{clicksPerDay === 1 ? '' : 's'} a day at your bid.</>}
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-gray-50 px-4 py-3 text-xs text-gray-600">
            Only live, in-stock products that can be delivered to the buyer are shown. You are charged per click, never more than your bid or your daily budget;
            repeat clicks by the same buyer within 30 minutes count once. Charges are taken from your next payout as <strong>Ads cost</strong>.
          </div>
        </div>
      )}
    </Modal>
  );
}
