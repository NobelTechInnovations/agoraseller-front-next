'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import AddItems from '../../components/shop/AddItems';
import ItemRow from '../../components/shop/ItemRow';
import SuggestItem from '../../components/shop/SuggestItem';
import { api, errText } from '../../components/shop/shopApi';
import { saved } from '../../components/shop/shopItems';

/*
 * My shop: for small shops selling Oykloom's shared items (one card per
 * item, like Parle-G 70 g). The shop ticks what it sells and keeps its
 * quantity and price (never above the MRP). Built for a phone: big buttons,
 * few words. API: /v1/seller/shop/*
 */

function ShopStatus({ status, onChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  if (!status) return null;
  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      onChange(await api('put', '/open', { open: !status.open }));
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`rounded-xl p-4 border ${status.open ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className={`text-lg font-semibold ${status.open ? 'text-green-800' : 'text-red-800'}`}>{status.open ? 'Shop open' : 'Shop closed'}</div>
          <div className="text-sm text-gray-700">
            {status.open
              ? `Accept each new order within ${status.accept_minutes} minutes, or it goes to another shop.`
              : status.paused?.reason === 'missed_orders'
                ? `Closed because ${status.paused.misses} orders were missed today. Open again when you are ready.`
                : 'Buyers near you can’t order from you now.'}
          </div>
          {status.open && status.misses_today > 0 && (
            <div className="text-sm text-amber-700 mt-1">Missed today: {status.misses_today} of {status.misses_before_pause} (the shop closes at {status.misses_before_pause}).</div>
          )}
        </div>
        {status.has_area && !status.suspended && (
          <button type="button" onClick={toggle} disabled={busy} className={`shrink-0 !px-5 !py-3 rounded-lg text-white text-base font-medium disabled:opacity-60 ${status.open ? 'bg-red-600' : 'bg-green-600'}`}>
            {busy ? '…' : status.open ? 'Close' : 'Open'}
          </button>
        )}
      </div>
      {!status.has_area && <div className="text-sm text-gray-700 mt-2">No delivery area yet. Oykloom staff set it, or set it in Delivery Area.</div>}
      {status.suspended && <div className="text-sm text-red-700 mt-2">Your delivery area is suspended by Oykloom. Contact support.</div>}
      {error && <div className="text-sm text-red-700 mt-2">{error}</div>}
    </div>
  );
}

const FILTERS = [['all', 'All'], ['price', 'Price missing'], ['out', 'Out of stock'], ['low', 'Low (5 or less)'], ['stale', 'Not checked']];
const PAGE = 50;

/** The shop's own items: quantities and prices. */
function MyItems({ data, busy, filter, setFilter, q, setQ, onSaved, onChecked }) {
  const [note, setNote] = useState(null);
  const [shown, setShown] = useState(PAGE);
  useEffect(() => { setShown(PAGE); }, [filter, q]);
  const confirmAll = async () => {
    try {
      const r = await api('post', '/items/confirm', {});
      setNote(`Thanks. ${r.confirmed} item${r.confirmed === 1 ? '' : 's'} checked.`);
      onChecked();
    } catch (err) {
      setNote(errText(err));
    }
  };
  return (
    <section className="mt-4">
      <div className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} type="search" aria-label="Find in my items" placeholder="Find in my items" className="flex-1 min-w-0 min-h-12 px-3 border border-gray-300 rounded-lg !text-[16px]" />
        <button type="button" onClick={confirmAll} className="min-h-12 !px-4 rounded-lg bg-gray-900 text-white text-sm">All quantities are right</button>
      </div>
      {note && <div role="status" className="text-sm text-green-700 mt-1">{note}</div>}
      <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
        {FILTERS.filter(([key]) => key === 'all' || key === filter || data.counts[key] > 0).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={`shrink-0 min-h-11 !px-3 rounded-full text-sm border ${filter === key ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-gray-300 text-gray-700'}`}>
            {label} ({data.counts[key] ?? 0})
          </button>
        ))}
      </div>
      <ul className="mt-3 space-y-2">
        {data.items.slice(0, shown).map((item) => <ItemRow key={item.product_id} item={item} onSaved={onSaved} />)}
        {!data.items.length && <li className="text-sm text-gray-600">{busy ? 'Looking…' : 'Nothing here.'}</li>}
      </ul>
      {data.items.length > shown && <button type="button" onClick={() => setShown(shown + PAGE)} className="mt-3 w-full min-h-12 rounded-lg border border-gray-300">Show more ({data.items.length - shown})</button>}
    </section>
  );
}

export default function MyShopPage() {
  const [status, setStatus] = useState(null);
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [tab, setTab] = useState(null); // 'items' | 'add'; a new shop starts with adding
  const [error, setError] = useState(null);
  const [categories, setCategories] = useState([]);
  const [busy, setBusy] = useState(false);
  const asked = useRef(0); // only the answer to the last question counts

  const load = useCallback(async () => {
    const mine = ++asked.current;
    setBusy(true);
    try {
      const [s, items] = await Promise.all([api('get', '/status'), api('get', `/items?${new URLSearchParams({ filter, q })}`)]);
      if (mine !== asked.current) return;
      setStatus(s);
      setData(items);
      setTab((t) => t || (items.counts.all ? 'items' : 'add'));
      setError(null);
    } catch (err) {
      if (mine === asked.current) setError(errText(err));
    } finally {
      if (mine === asked.current) setBusy(false);
    }
  }, [filter, q]);
  useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t); }, [load, q]);
  const loadCategories = useCallback(() => { api('get', '/categories').then(setCategories).catch(() => {}); }, []);
  useEffect(() => { loadCategories(); }, [loadCategories]);

  const replace = (offer) => setData((d) => d && saved(d, offer));

  return (
    <div className="max-w-2xl mx-auto p-3 sm:p-6">
      <h1 className="text-2xl font-semibold text-gray-900">My shop</h1>
      <p className="text-sm text-gray-600 mb-4">Keep your quantities right. Oykloom sends you orders from buyers near your shop.</p>
      {error && <div role="alert" className="mb-3 text-sm text-red-700">{error}</div>}
      <ShopStatus status={status} onChange={setStatus} />

      {data && (
        <>
          <div className="grid grid-cols-2 gap-1 mt-4 p-1 rounded-xl bg-gray-100">
            {[['items', `My items (${data.counts.all})`], ['add', 'Add items']].map(([key, label]) => (
              <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} className={`min-h-12 rounded-lg text-base ${tab === key ? 'bg-white shadow-sm font-semibold text-gray-900' : 'text-gray-600'}`}>{label}</button>
            ))}
          </div>
          {tab === 'items' && <MyItems data={data} busy={busy} filter={filter} setFilter={setFilter} q={q} setQ={setQ} onSaved={replace} onChecked={load} />}
          {tab === 'add' && (
            <>
              <AddItems categories={categories} onAdded={() => { load(); loadCategories(); }} />
              <SuggestItem categories={categories} />
            </>
          )}
        </>
      )}
    </div>
  );
}
