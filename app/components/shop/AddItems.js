'use client';

import { useCallback, useEffect, useState } from 'react';
import { getSession } from 'next-auth/react';
import BarcodeScan from './BarcodeScan';
import { api, errText } from './shopApi';
import { afterAdd, itemLine, pick, rupees, toSend } from './shopItems';

const PAGE = 60;
const digits = (v) => v.replace(/\D/g, '');
const money = (v) => v.replace(/[^\d.]/g, '');

export const Picture = ({ src, size = 'w-12 h-12' }) => (src
  ? <img src={src} alt="" loading="lazy" className={`${size} shrink-0 rounded object-contain bg-gray-50`} />
  : <div className={`${size} shrink-0 rounded bg-gray-100`} />);

/** A number with its name above it. */
export function NumberBox({ label, value, onChange, wrong, className = '', ...rest }) {
  return (
    <label className={`block text-xs text-gray-600 ${className}`}>
      {label}
      <input {...rest} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={wrong || undefined} className={`mt-0.5 w-full min-h-12 px-2 text-center !text-[16px] text-gray-900 border rounded-lg ${wrong ? 'border-red-500' : 'border-gray-300'}`} />
    </label>
  );
}

/** What is ticked stays on this phone until it is added: a call or a customer in between loses nothing. */
function usePicked() {
  const [picked, setPicked] = useState({});
  const [key, setKey] = useState(null);
  useEffect(() => {
    getSession().then((s) => {
      const k = `shopTicked:${s?.user?.id || s?.user?._id || ''}`;
      try { setPicked(JSON.parse(localStorage.getItem(k)) || {}); } catch { /* nothing kept */ }
      setKey(k);
    });
  }, []);
  useEffect(() => {
    if (!key) return;
    try {
      if (Object.keys(picked).length) localStorage.setItem(key, JSON.stringify(picked));
      else localStorage.removeItem(key);
    } catch { /* storage full or private mode: it still works, only not kept */ }
  }, [key, picked]);
  return [picked, setPicked];
}

/** The categories as tiles; everyday items first. */
function Tiles({ categories, onOpen }) {
  const tiles = [{ id: 'starter', name: 'Everyday items', image: null, note: 'Start here' }, ...categories.map((c) => ({ ...c, note: c.mine ? `${c.mine} of ${c.items} in your shop` : `${c.items} items` }))];
  return (
    <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-4">
      {tiles.map((c) => (
        <li key={c.id}>
          <button type="button" onClick={() => onOpen(c)} className="w-full h-full flex flex-col items-center gap-1 !p-2 border border-gray-200 rounded-xl bg-white text-center">
            {c.image ? <Picture src={c.image} size="w-14 h-14" /> : <span aria-hidden="true" className="w-14 h-14 flex items-center justify-center rounded bg-amber-50 text-2xl text-amber-600">★</span>}
            <span className="text-sm font-medium leading-tight text-gray-900">{c.name}</span>
            <span className="text-xs text-gray-500">{c.note}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Step 1: search, scan or browse, and tick. */
function Choose({ categories, picked, setPicked, onNext }) {
  const [q, setQ] = useState('');
  const [at, setAt] = useState(null); // { q } or { category, child }
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async (where, page = 1) => {
    setAt(where);
    if (!where) { setResult(null); return; }
    setBusy(true);
    setError(null);
    if (page === 1) setResult(null);
    const { category: c, child } = where;
    // Browsing leaves out what the shop has; a search shows it, marked.
    const ask = where.q !== undefined ? { q: where.q } : { ...(c.id === 'starter' ? { starter: 1 } : { category_id: child?.id || c.id }), hide_mine: 1, sort: 'everyday' };
    try {
      const r = await api('get', `/catalog?${new URLSearchParams({ ...ask, page, limit: PAGE })}`);
      setResult((old) => (page > 1 && old ? { ...r, cards: [...old.cards, ...r.cards] } : r));
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }, []);
  const onCode = useCallback((code) => { setScan(false); setQ(code); load({ q: code }); }, [load]);

  const tick = (cards, on) => setPicked((old) => {
    const next = { ...old };
    for (const c of cards) { if (!on) delete next[c.product_id]; else if (!next[c.product_id]) next[c.product_id] = pick(c); }
    return next;
  });
  const open = result?.cards.filter((c) => !c.my_offer) || [];
  const allTicked = open.length > 0 && open.every((c) => picked[c.product_id]);
  const count = Object.keys(picked).length;
  const { category, child } = at || {};

  return (
    <>
      <p className="text-sm text-gray-600 mt-4">Tick everything you sell. Then type your prices and quantities.</p>
      <form className="flex gap-2 mt-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) load({ q: q.trim() }); else load(null); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} type="search" aria-label="Item name or barcode" placeholder="Item name or barcode" className="flex-1 min-w-0 min-h-12 px-3 border border-gray-300 rounded-lg !text-[16px]" />
        <button type="submit" className="min-h-12 !px-4 rounded-lg bg-blue-600 text-white">Find</button>
        <button type="button" onClick={() => setScan(true)} className="min-h-12 !px-3 rounded-lg border border-gray-300">Scan</button>
      </form>
      {scan && <BarcodeScan onClose={() => setScan(false)} onCode={onCode} />}
      {error && <div role="alert" className="text-sm text-red-700 mt-2">{error}</div>}

      {!at && <Tiles categories={categories} onOpen={(c) => load({ category: c })} />}
      {at && (
        <div className="mt-3">
          <button type="button" onClick={() => { setQ(''); load(null); }} className="min-h-11 text-blue-700 text-sm">‹ All categories</button>
          {category?.children?.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {[null, ...category.children].map((c) => (
                <button key={c?.id || 'all'} type="button" aria-pressed={child?.id === c?.id} onClick={() => load({ category, child: c })} className={`shrink-0 min-h-11 !px-3 rounded-full text-sm border ${child?.id === c?.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-gray-300 text-gray-700'}`}>
                  {c ? c.name : 'All'}
                </button>
              ))}
            </div>
          )}
          {result && (
            <div className="flex items-center justify-between gap-2 mt-2">
              <h2 className="text-base font-semibold text-gray-900">{at.q ? `“${at.q}”` : child?.name || category.name} ({result.total})</h2>
              {open.length > 1 && <button type="button" onClick={() => tick(open, !allTicked)} className="shrink-0 min-h-11 !px-3 rounded-lg border border-gray-300 text-sm">{allTicked ? 'Untick these' : `Tick these ${open.length}`}</button>}
            </div>
          )}
          <ul className="mt-2 space-y-2">
            {result?.cards.map((c) => {
              const on = Boolean(picked[c.product_id]);
              return (
                <li key={c.product_id}>
                  <label className={`flex items-center gap-3 border rounded-xl p-3 ${on ? 'border-green-600 bg-green-50' : 'border-gray-200 bg-white'}`}>
                    <Picture src={c.image || c.drawing} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium leading-tight text-gray-900">{c.title}</span>
                      <span className="block text-xs text-gray-500">{itemLine(c)}</span>
                    </span>
                    {c.my_offer
                      ? <span className="shrink-0 text-sm text-green-700">In your shop</span>
                      : <input type="checkbox" checked={on} onChange={() => tick([c], !on)} className="shrink-0 w-6 h-6 accent-green-600" />}
                  </label>
                </li>
              );
            })}
            {result && !result.cards.length && <li className="text-sm text-gray-600">{at.q ? 'Not in Oykloom’s list yet. Suggest it below.' : 'You have all of these.'}</li>}
          </ul>
          {busy && <div className="text-sm text-gray-500 mt-2">Looking…</div>}
          {!busy && result && result.cards.length < result.total && (
            <button type="button" onClick={() => load(at, result.page + 1)} className="mt-3 w-full min-h-12 rounded-lg border border-gray-300">Show more ({result.total - result.cards.length})</button>
          )}
        </div>
      )}

      {/* There from the first row on: a bar that came up with the first tick would take the next tap. */}
      {(count > 0 || open.length > 0) && (
        <div className="sticky bottom-0 z-10 mt-4 -mx-3 px-3 py-3 bg-white border-t border-gray-200 flex items-center gap-2">
          <span className="flex-1 text-sm font-medium text-gray-900">{count ? `${count} ticked` : 'Nothing ticked yet'}</span>
          {count > 0 && <button type="button" onClick={() => setPicked({})} className="min-h-12 !px-3 rounded-lg border border-gray-300 text-sm">Untick all</button>}
          <button type="button" disabled={!count} onClick={onNext} className="min-h-12 !px-4 rounded-lg bg-green-600 text-white font-medium disabled:opacity-40">Next: prices</button>
        </div>
      )}
    </>
  );
}

/** Step 2: MRP, price and quantity of what is ticked; all go in at once. */
function Prices({ picked, setPicked, onBack, onAdded }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const rows = Object.entries(picked);
  const set = (id, more) => setPicked((old) => ({ ...old, [id]: { ...old[id], problem: null, ...more } }));
  const remove = (id) => setPicked(({ [id]: _, ...rest }) => rest);

  const send = async (list) => {
    setBusy(true);
    setError(null);
    const skipped = [];
    try {
      for (const items of toSend(list)) skipped.push(...(await api('post', '/items/bulk', { items })).skipped);
      const { left, text } = afterAdd(list, skipped);
      setPicked((old) => ({ ...Object.fromEntries(Object.entries(old).filter(([id]) => !list[id])), ...left }));
      onAdded(text);
    } catch (err) {
      setError(errText(err)); // everything is still ticked; sending it again changes nothing that went in
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={onBack} className="mt-3 min-h-11 text-blue-700 text-sm">‹ Tick more items</button>
      <p className="text-sm text-gray-600">The MRP is printed on the pack. Leave your price empty to sell at the MRP. You can also fill in numbers later.</p>
      <ul className="mt-3 space-y-2">
        {rows.map(([id, r]) => (
          <li key={id} className={`border rounded-xl p-3 bg-white ${r.problem ? 'border-red-300' : 'border-gray-200'}`}>
            <div className="flex items-center gap-3">
              <Picture src={r.card.image} />
              <div className="min-w-0 flex-1">
                <div className="font-medium leading-tight text-gray-900">{r.card.title}</div>
                <div className="text-xs text-gray-500">{itemLine(r.card)}</div>
              </div>
              <button type="button" onClick={() => remove(id)} aria-label={`Leave out ${r.card.title}`} className="shrink-0 w-10 min-h-11 text-xl text-gray-500">×</button>
            </div>
            <div className={`grid gap-2 mt-2 ${r.card.needs_mrp ? 'grid-cols-3' : 'grid-cols-2'}`}>
              {r.card.needs_mrp && <NumberBox label="MRP on pack ₹" inputMode="decimal" value={r.mrp} onChange={(v) => set(id, { mrp: money(v), checked: false })} wrong={r.problem?.field === 'mrp'} />}
              <NumberBox label={r.card.loose ? `Price, ${r.card.pack_size} ₹` : 'Your price ₹'} inputMode="decimal" placeholder={r.card.loose ? '' : r.mrp || (r.card.mrp != null ? String(r.card.mrp) : '')} value={r.price} onChange={(v) => set(id, { price: money(v) })} wrong={r.problem?.field === 'price'} />
              <NumberBox label="How many" inputMode="numeric" value={r.qty} onChange={(v) => set(id, { qty: digits(v) })} wrong={r.problem?.field === 'stock'} />
            </div>
            {r.card.others != null && !r.problem && <div className="text-xs text-gray-500 mt-1">Other shops’ packs: MRP {rupees(r.card.others)}</div>}
            {r.problem && <div role="alert" className="text-sm text-red-700 mt-2">{r.problem.text}</div>}
            {r.problem?.ask && <button type="button" disabled={busy} onClick={() => send({ [id]: { ...r, checked: true } })} className="mt-2 h-11 px-3 rounded-lg border border-gray-300 text-sm">Yes, my pack says {rupees(r.mrp)}</button>}
          </li>
        ))}
      </ul>
      {error && <div role="alert" className="text-sm text-red-700 mt-2">{error}</div>}
      <div className="sticky bottom-0 z-10 mt-4 -mx-3 px-3 py-3 bg-white border-t border-gray-200">
        <button type="button" disabled={busy} onClick={() => send(picked)} className="w-full min-h-12 rounded-lg bg-green-600 text-white font-medium disabled:opacity-60">{busy ? 'Adding…' : `Add ${rows.length} item${rows.length === 1 ? '' : 's'} to my shop`}</button>
      </div>
    </>
  );
}

/** Add items: tick many, then their numbers. onAdded: the shop's list and counts changed. */
export default function AddItems({ categories, onAdded }) {
  const [picked, setPicked] = usePicked();
  const [step, setStep] = useState(1);
  const [note, setNote] = useState(null);
  const any = Object.keys(picked).length > 0;
  const added = (text) => { setNote(text); window.scrollTo({ top: 0 }); onAdded(); };
  const go = (n) => { setStep(n); setNote(null); window.scrollTo({ top: 0 }); };
  return (
    <section>
      {note && <div role="status" className="mt-4 p-3 rounded-lg bg-green-50 text-sm text-green-800">{note}</div>}
      {step === 2 && any
        ? <Prices picked={picked} setPicked={setPicked} onBack={() => go(1)} onAdded={added} />
        : <Choose categories={categories} picked={picked} setPicked={setPicked} onNext={() => go(2)} />}
    </section>
  );
}
