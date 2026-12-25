'use client';

import { useEffect, useState } from 'react';
import { NumberBox, Picture } from './AddItems';
import { api, errText } from './shopApi';
import { itemLine, rupees } from './shopItems';

const shown = (n) => (n > 0 ? String(n) : '');

/** One item of the shop: quantity, price and, where Oykloom's card has none, the MRP on the shop's own pack. */
export default function ItemRow({ item, onSaved }) {
  const [qty, setQty] = useState(String(item.stock));
  const [price, setPrice] = useState(shown(item.price));
  const [mrp, setMrp] = useState(shown(item.mrp));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null); // { text, field, ask: the change to confirm }
  useEffect(() => { setQty(String(item.stock)); setPrice(shown(item.price)); setMrp(shown(item.mrp)); }, [item.stock, item.price, item.mrp]);

  const save = async (body) => {
    setBusy(true);
    setProblem(null);
    try {
      onSaved(await api('patch', `/items/${encodeURIComponent(item.product_id)}`, body));
    } catch (err) {
      const { field, code } = err?.response?.data || {};
      setProblem({ text: errText(err), field, ask: code === 'check_mrp' ? body : null });
    } finally {
      setBusy(false);
    }
  };
  const card = item.card || {};
  const unpriced = item.needs_price;
  const off = !unpriced && (!item.active || item.stock <= 0);
  const look = unpriced ? 'border-amber-300 bg-amber-50/40' : off ? 'border-red-200 bg-red-50/40' : 'border-gray-200 bg-white';
  const savePrice = () => {
    const typed = { ...(card.needs_mrp && mrp && Number(mrp) !== item.mrp ? { mrp: Number(mrp) } : {}), ...(price && Number(price) !== item.price ? { price: Number(price) } : {}) };
    // A price needs the MRP first; the box beside it is still empty while the shop types.
    if (Object.keys(typed).length && !(card.needs_mrp && !mrp)) save(typed);
  };
  return (
    <li className={`rounded-xl border p-3 ${look}`}>
      <div className="flex gap-3">
        <Picture src={card.image || card.drawing} size="w-14 h-14" />
        <div className="min-w-0 flex-1">
          <div className="font-medium text-gray-900 leading-tight">{card.title || item.product_id}</div>
          <div className="text-xs text-gray-500">{itemLine(card)}</div>
          {unpriced && <div className="text-xs text-amber-800 mt-0.5">{card.needs_mrp ? 'Not on sale yet: type the MRP on your pack.' : 'Not on sale yet: type your price.'}</div>}
          {item.stale && <div className="text-xs text-amber-700 mt-0.5">Not checked for a week: is this quantity right?</div>}
        </div>
      </div>
      <div className="flex items-center gap-2 mt-3">
        <button type="button" aria-label="One less" disabled={busy || item.stock <= 0} onClick={() => save({ add: -1 })} className="w-12 min-h-12 rounded-lg bg-gray-100 !text-2xl font-semibold disabled:opacity-40">−</button>
        <input
          aria-label="Quantity"
          inputMode="numeric"
          value={qty}
          onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))}
          onBlur={() => { if (qty !== '' && Number(qty) !== item.stock) save({ stock: Number(qty) }); }}
          className="w-16 min-h-12 text-center !text-[16px] border border-gray-300 rounded-lg"
        />
        <button type="button" aria-label="One more" disabled={busy} onClick={() => save({ add: 1 })} className="w-12 min-h-12 rounded-lg bg-gray-100 !text-2xl font-semibold disabled:opacity-40">+</button>
        <button type="button" disabled={busy} onClick={() => save({ add: 10 })} className="min-h-12 !px-3 rounded-lg bg-gray-100 disabled:opacity-40">+10</button>
        {!unpriced && (
          <button type="button" disabled={busy} onClick={() => save({ active: !item.active })} className={`ml-auto min-h-12 !px-3 rounded-lg font-medium ${item.active ? 'bg-gray-800 text-white' : 'bg-white border border-gray-300 text-gray-700'}`}>
            {item.active ? 'Selling' : 'Stopped'}
          </button>
        )}
      </div>
      {/* Saved when the shop leaves both boxes: after the MRP comes the price. */}
      <div className="grid grid-cols-2 gap-2 mt-2" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) savePrice(); }}>
        {card.needs_mrp && <NumberBox label="MRP on pack ₹" inputMode="decimal" value={mrp} onChange={(v) => setMrp(v.replace(/[^\d.]/g, ''))} wrong={problem?.field === 'mrp'} />}
        <NumberBox label={card.loose ? `Your price for ${card.pack_size} ₹` : 'Your price ₹'} inputMode="decimal" value={price} onChange={(v) => setPrice(v.replace(/[^\d.]/g, ''))} wrong={problem?.field === 'price'} />
      </div>
      {problem && <div role="alert" className="text-sm text-red-700 mt-2">{problem.text}</div>}
      {problem?.ask && <button type="button" disabled={busy} onClick={() => save({ ...problem.ask, mrp_checked: true })} className="mt-2 min-h-11 !px-3 rounded-lg border border-gray-300 text-sm">Yes, my pack says {rupees(problem.ask.mrp)}</button>}
    </li>
  );
}
