'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getSession } from 'next-auth/react';
import axiosInstance from '../../utils/axios';

/*
 * My shop: for small shops selling Oykloom's shared items (one card per
 * item, like Parle-G 70 g). The shop only keeps its quantity and price
 * (never above MRP). Built for a phone: big buttons, few words.
 * API: /v1/seller/shop/*
 */
const api = async (method, url, data) => {
  const session = await getSession();
  const res = await axiosInstance.request({ method, url: `/v1/seller/shop${url}`, data, headers: { Authorization: `Bearer ${session?.accessToken}` } });
  return res.data.data;
};
const errText = (err) => err?.response?.data?.error || err?.response?.data?.message || 'Could not save. Try again.';
const rupees = (n) => (n == null ? '—' : `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);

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
          <button type="button" onClick={toggle} disabled={busy} className={`shrink-0 px-5 py-3 rounded-lg text-white text-base font-medium disabled:opacity-60 ${status.open ? 'bg-red-600' : 'bg-green-600'}`}>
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

function ItemRow({ item, onSaved }) {
  const [qty, setQty] = useState(String(item.stock));
  const [price, setPrice] = useState(String(item.price));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { setQty(String(item.stock)); setPrice(String(item.price)); }, [item.stock, item.price]);

  const save = async (body) => {
    setBusy(true);
    setError(null);
    try {
      onSaved(await api('patch', `/items/${encodeURIComponent(item.product_id)}`, body));
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  };
  const card = item.card || {};
  const off = !item.active || item.stock <= 0;
  return (
    <li className={`rounded-xl border p-3 ${off ? 'border-red-200 bg-red-50/40' : 'border-gray-200 bg-white'}`}>
      <div className="flex gap-3">
        {card.image ? <img src={card.image} alt="" className="w-14 h-14 rounded object-cover bg-gray-100" /> : <div className="w-14 h-14 rounded bg-gray-100" />}
        <div className="min-w-0 flex-1">
          <div className="font-medium text-gray-900 leading-tight">{card.title || item.product_id}</div>
          <div className="text-xs text-gray-500">{[card.brand, card.pack_size, card.mrp != null ? `MRP ${rupees(card.mrp)}` : null].filter(Boolean).join(' · ')}</div>
          {item.stale && <div className="text-xs text-amber-700 mt-0.5">Not checked for a week: is this quantity right?</div>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-3">
        <button type="button" aria-label="One less" disabled={busy || item.stock <= 0} onClick={() => save({ add: -1 })} className="w-12 h-12 rounded-lg bg-gray-100 text-2xl font-semibold disabled:opacity-40">−</button>
        <input
          aria-label="Quantity"
          inputMode="numeric"
          value={qty}
          onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))}
          onBlur={() => { if (qty !== '' && Number(qty) !== item.stock) save({ stock: Number(qty) }); }}
          className="w-20 h-12 text-center text-lg border border-gray-300 rounded-lg"
        />
        <button type="button" aria-label="One more" disabled={busy} onClick={() => save({ add: 1 })} className="w-12 h-12 rounded-lg bg-gray-100 text-2xl font-semibold disabled:opacity-40">+</button>
        <button type="button" disabled={busy} onClick={() => save({ add: 10 })} className="h-12 px-3 rounded-lg bg-gray-100 text-base disabled:opacity-40">+10</button>
        <label className="flex items-center gap-1 ml-auto text-sm text-gray-700">
          ₹
          <input
            aria-label="Your price"
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ''))}
            onBlur={() => { if (price !== '' && Number(price) !== item.price) save({ price: Number(price) }); }}
            className="w-20 h-12 text-center text-base border border-gray-300 rounded-lg"
          />
        </label>
        <button type="button" disabled={busy} onClick={() => save({ active: !item.active })} className={`h-12 px-3 rounded-lg text-sm font-medium ${item.active ? 'bg-gray-800 text-white' : 'bg-white border border-gray-300 text-gray-700'}`}>
          {item.active ? 'Selling' : 'Stopped'}
        </button>
      </div>
      {error && <div className="text-sm text-red-700 mt-2">{error}</div>}
    </li>
  );
}

/** Camera barcode scan where the browser supports it (Chrome on Android); else type the number. */
function BarcodeScan({ onCode, onClose }) {
  const video = useRef(null);
  const [msg, setMsg] = useState('Point the camera at the barcode');
  useEffect(() => {
    let stream;
    let stop = false;
    (async () => {
      if (typeof window === 'undefined' || !('BarcodeDetector' in window)) { setMsg('This phone’s browser can’t scan. Type the number under the bars instead.'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.current.srcObject = stream;
        await video.current.play();
        const detector = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
        while (!stop) {
          const codes = await detector.detect(video.current).catch(() => []);
          if (codes[0]?.rawValue) { onCode(codes[0].rawValue); return; }
          await new Promise((r) => setTimeout(r, 300));
        }
      } catch {
        setMsg('Camera not available. Type the number under the bars instead.');
      }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [onCode]);
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-label="Scan barcode">
      <div className="bg-white rounded-xl p-4 w-full max-w-sm">
        <video ref={video} className="w-full rounded bg-black aspect-video" muted playsInline />
        <p className="text-sm text-gray-700 mt-2">{msg}</p>
        <button type="button" onClick={onClose} className="mt-3 w-full h-11 rounded-lg border border-gray-300">Close</button>
      </div>
    </div>
  );
}

function AddItems({ onAdded }) {
  const [q, setQ] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState(false);
  const [error, setError] = useState(null);
  const [added, setAdded] = useState({});

  const search = useCallback(async (term) => {
    setBusy(true);
    setError(null);
    try {
      setResult(await api('get', `/catalog?q=${encodeURIComponent(term)}&limit=30`));
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => { search(''); }, [search]);

  const add = async (card) => {
    try {
      await api('post', '/items', { product_id: card.product_id, stock: Number(added[card.product_id]?.qty || 0) });
      setAdded((a) => ({ ...a, [card.product_id]: { ...(a[card.product_id] || {}), done: true } }));
      onAdded();
    } catch (err) {
      setError(errText(err));
    }
  };

  return (
    <section className="mt-6">
      <h2 className="text-lg font-semibold text-gray-900">Add items</h2>
      <p className="text-sm text-gray-600">Find the item in Oykloom’s list, type how many you have, tap Add. Your price starts at the MRP; change it in your list.</p>
      <form className="flex gap-2 mt-2" onSubmit={(e) => { e.preventDefault(); search(q); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Item name or barcode" className="flex-1 h-12 px-3 border border-gray-300 rounded-lg text-base" />
        <button type="submit" className="h-12 px-4 rounded-lg bg-blue-600 text-white">Find</button>
        <button type="button" onClick={() => setScan(true)} className="h-12 px-3 rounded-lg border border-gray-300">Scan</button>
      </form>
      {scan && <BarcodeScan onClose={() => setScan(false)} onCode={(code) => { setScan(false); setQ(code); search(code); }} />}
      {error && <div className="text-sm text-red-700 mt-2">{error}</div>}
      {busy && <div className="text-sm text-gray-500 mt-2">Looking…</div>}
      {result && (
        <ul className="mt-3 space-y-2">
          {result.cards.map((c) => {
            const mine = c.my_offer || added[c.product_id]?.done;
            return (
              <li key={c.product_id} className="flex items-center gap-3 border border-gray-200 rounded-xl p-3 bg-white">
                {c.image ? <img src={c.image} alt="" className="w-12 h-12 rounded object-cover bg-gray-100" /> : <div className="w-12 h-12 rounded bg-gray-100" />}
                <div className="min-w-0 flex-1">
                  <div className="font-medium leading-tight">{c.title}</div>
                  <div className="text-xs text-gray-500">{[c.brand, c.pack_size, `MRP ${rupees(c.mrp)}`].filter(Boolean).join(' · ')}</div>
                </div>
                {mine ? <span className="text-sm text-green-700">In your shop</span> : (
                  <>
                    <input
                      aria-label="How many you have"
                      inputMode="numeric"
                      placeholder="Qty"
                      value={added[c.product_id]?.qty || ''}
                      onChange={(e) => setAdded((a) => ({ ...a, [c.product_id]: { qty: e.target.value.replace(/\D/g, '') } }))}
                      className="w-16 h-11 text-center border border-gray-300 rounded-lg"
                    />
                    <button type="button" onClick={() => add(c)} className="h-11 px-4 rounded-lg bg-green-600 text-white">Add</button>
                  </>
                )}
              </li>
            );
          })}
          {!result.cards.length && <li className="text-sm text-gray-600">Not in Oykloom’s list yet. Suggest it below.</li>}
        </ul>
      )}
    </section>
  );
}

function SuggestItem({ categories }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', brand: '', pack_size: '', mrp: '', barcode: '', category_id: '' });
  const [note, setNote] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const send = async (e) => {
    e.preventDefault();
    setNote(null);
    try {
      const r = await api('post', '/suggest', { ...form, mrp: Number(form.mrp) });
      setNote({ ok: true, text: r.note });
      setForm({ title: '', brand: '', pack_size: '', mrp: '', barcode: '', category_id: '' });
    } catch (err) {
      setNote({ ok: false, text: errText(err) });
    }
  };
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="mt-4 text-blue-700 underline text-sm">Item not in the list? Suggest it</button>;
  return (
    <form onSubmit={send} className="mt-4 border border-gray-200 rounded-xl p-3 bg-white space-y-2">
      <h3 className="font-medium">Suggest an item</h3>
      <input required value={form.title} onChange={set('title')} placeholder="Name, like Parle-G Biscuits" className="w-full h-11 px-3 border border-gray-300 rounded-lg" />
      <div className="grid grid-cols-2 gap-2">
        <input value={form.brand} onChange={set('brand')} placeholder="Brand" className="h-11 px-3 border border-gray-300 rounded-lg" />
        <input required value={form.pack_size} onChange={set('pack_size')} placeholder="Pack size, like 70 g" className="h-11 px-3 border border-gray-300 rounded-lg" />
        <input required inputMode="decimal" value={form.mrp} onChange={set('mrp')} placeholder="MRP ₹" className="h-11 px-3 border border-gray-300 rounded-lg" />
        <input inputMode="numeric" value={form.barcode} onChange={set('barcode')} placeholder="Barcode (optional)" className="h-11 px-3 border border-gray-300 rounded-lg" />
      </div>
      <select required value={form.category_id} onChange={set('category_id')} className="w-full h-11 px-3 border border-gray-300 rounded-lg bg-white">
        <option value="">Category</option>
        {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
      </select>
      <div className="flex gap-2">
        <button type="submit" className="h-11 px-4 rounded-lg bg-blue-600 text-white">Send</button>
        <button type="button" onClick={() => setOpen(false)} className="h-11 px-4 rounded-lg border border-gray-300">Cancel</button>
      </div>
      {note && <div className={`text-sm ${note.ok ? 'text-green-700' : 'text-red-700'}`}>{note.text}</div>}
    </form>
  );
}

const FILTERS = [['all', 'All'], ['out', 'Out of stock'], ['low', 'Low (5 or less)'], ['stale', 'Not checked']];

export default function MyShopPage() {
  const [status, setStatus] = useState(null);
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState(null);
  const [categories, setCategories] = useState([]);
  const [confirmNote, setConfirmNote] = useState(null);

  const load = useCallback(async () => {
    try {
      const [s, items] = await Promise.all([api('get', '/status'), api('get', `/items?filter=${filter}`)]);
      setStatus(s);
      setData(items);
      setError(null);
    } catch (err) {
      setError(errText(err));
    }
  }, [filter]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    // Top-level categories for suggestions; staff can move it when they publish.
    (async () => {
      const session = await getSession();
      const r = await axiosInstance.get('/v1/seller/category', { headers: { Authorization: `Bearer ${session?.accessToken}` } });
      const list = r.data?.data?.categories || [];
      setCategories(Array.isArray(list) ? list.filter((c) => c?._id && c?.name).slice(0, 60) : []);
    })().catch(() => {});
  }, []);

  const confirmAll = async () => {
    try {
      const r = await api('post', '/items/confirm', {});
      setConfirmNote(`Thanks. ${r.confirmed} item${r.confirmed === 1 ? '' : 's'} checked.`);
      load();
    } catch (err) {
      setConfirmNote(errText(err));
    }
  };

  const replace = (offer) => setData((d) => d && ({ ...d, items: d.items.map((i) => (i.product_id === offer.product_id ? { ...i, ...offer, stale: false } : i)) }));

  return (
    <div className="max-w-2xl mx-auto p-3 sm:p-6">
      <h1 className="text-2xl font-semibold text-gray-900">My shop</h1>
      <p className="text-sm text-gray-600 mb-4">Keep your quantities right. Oykloom sends you orders from buyers near your shop.</p>
      {error && <div className="mb-3 text-sm text-red-700">{error}</div>}
      <ShopStatus status={status} onChange={setStatus} />

      {data && (
        <section className="mt-6">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-lg font-semibold text-gray-900">My items ({data.counts.all})</h2>
            {data.counts.all > 0 && <button type="button" onClick={confirmAll} className="h-11 px-4 rounded-lg bg-gray-900 text-white text-sm">All quantities are right</button>}
          </div>
          {confirmNote && <div className="text-sm text-green-700 mt-1">{confirmNote}</div>}
          <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
            {FILTERS.map(([key, label]) => (
              <button key={key} type="button" onClick={() => setFilter(key)} className={`shrink-0 h-10 px-3 rounded-full text-sm border ${filter === key ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-gray-300 text-gray-700'}`}>
                {label} ({data.counts[key] ?? 0})
              </button>
            ))}
          </div>
          <ul className="mt-3 space-y-2">
            {data.items.map((item) => <ItemRow key={item.product_id} item={item} onSaved={replace} />)}
            {!data.items.length && <li className="text-sm text-gray-600">{data.counts.all ? 'Nothing here.' : 'No items yet. Add them below.'}</li>}
          </ul>
        </section>
      )}

      <AddItems onAdded={load} />
      <SuggestItem categories={categories} />
    </div>
  );
}
