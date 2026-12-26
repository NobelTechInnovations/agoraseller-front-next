'use client';

import { useState } from 'react';
import { api, errText } from './shopApi';

const EMPTY = { title: '', brand: '', no_brand: false, pack_size: '', loose: false, mrp: '', barcode: '', category_id: '' };
const box = 'w-full min-h-11 px-3 !text-[16px] border border-gray-300 rounded-lg disabled:bg-gray-100';

/** An item Oykloom's list lacks: staff check it, then every shop can add it. */
export default function SuggestItem({ categories }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [note, setNote] = useState(null);
  const [departments, setDepartments] = useState([]);
  const show = () => {
    setOpen(true);
    api('get', '/departments').then(setDepartments).catch(() => {});
  };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const send = async (e) => {
    e.preventDefault();
    setNote(null);
    try {
      const r = await api('post', '/suggest', { ...form, brand: form.no_brand ? '' : form.brand, mrp: form.loose || !form.mrp ? '' : Number(form.mrp) });
      setNote({ ok: true, text: r.note });
      setForm(EMPTY);
    } catch (err) {
      setNote({ ok: false, text: errText(err) });
    }
  };
  if (!open) return <button type="button" onClick={show} className="mt-4 min-h-11 text-blue-700 underline text-sm">Item not in the list? Suggest it</button>;
  return (
    <form onSubmit={send} className="mt-4 border border-gray-200 rounded-xl p-3 bg-white space-y-2">
      <h3 className="font-medium">Suggest an item</h3>
      <input required value={form.title} onChange={set('title')} aria-label="Name" placeholder="Name, like Parle-G Biscuits" className={box} />
      <input required={!form.no_brand} disabled={form.no_brand} value={form.no_brand ? '' : form.brand} onChange={set('brand')} aria-label="Brand" placeholder="Brand, like Parle" className={box} />
      <label className="flex items-center gap-2 min-h-11 text-sm text-gray-800"><input type="checkbox" checked={form.no_brand} onChange={set('no_brand')} className="w-5 h-5 accent-green-600" />This product has no brand (clay diya, loose rice)</label>
      <div className="grid grid-cols-2 gap-2">
        <input required value={form.pack_size} onChange={set('pack_size')} aria-label="Pack size" placeholder="Pack size, like 70 g" className={box} />
        <input disabled={form.loose} inputMode="decimal" value={form.loose ? '' : form.mrp} onChange={set('mrp')} aria-label="MRP on the pack" placeholder="MRP on the pack ₹" className={box} />
      </div>
      <label className="flex items-center gap-2 min-h-11 text-sm text-gray-800"><input type="checkbox" checked={form.loose} onChange={set('loose')} className="w-5 h-5 accent-green-600" />Sold loose, without an MRP</label>
      <input inputMode="numeric" value={form.barcode} onChange={set('barcode')} aria-label="Barcode" placeholder="Barcode (optional)" className={box} />
      <select required value={form.category_id} onChange={set('category_id')} aria-label="Category" className={`${box} bg-white`}>
        <option value="">Category</option>
        {categories.map((c) => (c.children?.length
          ? <optgroup key={c.id} label={c.name}>{c.children.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</optgroup>
          : <option key={c.id} value={c.id}>{c.name}</option>))}
        {departments.length > 0 && <optgroup label="Something else">{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</optgroup>}
      </select>
      <div className="flex gap-2">
        <button type="submit" className="min-h-11 !px-4 rounded-lg bg-blue-600 text-white">Send</button>
        <button type="button" onClick={() => setOpen(false)} className="min-h-11 !px-4 rounded-lg border border-gray-300">Cancel</button>
      </div>
      {note && <div role="status" className={`text-sm ${note.ok ? 'text-green-700' : 'text-red-700'}`}>{note.text}</div>}
    </form>
  );
}
