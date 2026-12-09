'use client';

import { useEffect, useMemo, useState } from 'react';
import { PageLoader, Spinner } from '../../../components/ui/Loader';
import { apiError } from '../../../utils/apiError';
import productApi from './api';
import { Modal, btn, discountPct, variantLabel } from './productUi';

const input = 'w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';
const toNum = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

/**
 * Change price and stock without touching anything else. These changes stay
 * live (no review), so a seller can restock or reprice in a few seconds.
 */
export default function QuickInventoryModal({ productId, title, onClose, onSaved }) {
  const [product, setProduct] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [mrp, setMrp] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    productApi.details(productId).then((p) => {
      if (!live) return;
      setProduct(p);
      setMrp(p.price?.mrp ?? '');
      setPrice(p.price?.selling_price ?? '');
      setStock(p.meta?.stock ?? 0);
      setRows((p.combinations || []).map((c) => ({ _id: c._id, label: variantLabel(c.variant), sku: c.sku, price: c.price ?? '', stock: c.stock ?? 0, was: { price: c.price, stock: c.stock } })));
    }).catch((err) => live && setLoadError(apiError(err, 'Could not load this product')));
    return () => { live = false; };
  }, [productId]);

  const variable = rows.length > 0;

  const problem = useMemo(() => {
    const m = toNum(mrp);
    if (!(m > 0)) return 'Enter the MRP';
    if (!variable) {
      const p = toNum(price);
      if (!(p > 0)) return 'Enter the selling price';
      if (p > m) return 'Selling price can’t be more than the MRP';
      const s = toNum(stock);
      if (!Number.isInteger(s) || s < 0) return 'Stock must be a whole number, 0 or more';
    } else {
      for (const r of rows) {
        const p = toNum(r.price);
        const s = toNum(r.stock);
        if (!(p > 0)) return `Enter a price for ${r.label}`;
        if (p > m) return `${r.label}: price can’t be more than the MRP`;
        if (!Number.isInteger(s) || s < 0) return `${r.label}: stock must be a whole number, 0 or more`;
      }
    }
    return '';
  }, [mrp, price, stock, rows, variable]);

  const save = async () => {
    if (problem) { setError(problem); return; }
    setSaving(true);
    setError('');
    try {
      const body = { mrp: Number(mrp) };
      if (variable) {
        body.combinations = rows
          .filter((r) => Number(r.price) !== r.was.price || Number(r.stock) !== r.was.stock)
          .map((r) => ({ _id: r._id, price: Number(r.price), stock: Number(r.stock) }));
      } else {
        body.selling_price = Number(price);
        body.stock = Number(stock);
      }
      const res = await productApi.updateInventory(productId, body);
      onSaved?.(res.data, res.message);
    } catch (err) {
      setError(apiError(err, 'Could not save. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  const off = discountPct(mrp, price);

  return (
    <Modal
      title="Update price & stock"
      subtitle={title}
      labelId="quick-inventory-title"
      onClose={onClose}
      size={variable ? 'max-w-3xl' : 'max-w-lg'}
      footer={product ? (
        <>
          <button type="button" className={btn.secondary} onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className={btn.primary} onClick={save} disabled={saving}>
            {saving ? <Spinner size={14} className="text-white" /> : null}
            {saving ? 'Saving…' : 'Save'}
          </button>
        </>
      ) : null}
    >
      {loadError ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loadError}</div>
      ) : !product ? (
        <PageLoader label="Loading…" className="!py-8" />
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-4">
          <p className="rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-600">
            Price and stock changes don’t need review; buyers see them within about a minute.
          </p>
          <div className={`grid gap-4 ${variable ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-3'}`}>
            <label className="block">
              <span className="text-xs font-semibold text-gray-700">MRP (₹)</span>
              <input className={input} type="number" min="0" step="0.01" inputMode="decimal" value={mrp} onChange={(e) => setMrp(e.target.value)} />
            </label>
            {!variable && (
              <>
                <label className="block">
                  <span className="text-xs font-semibold text-gray-700">Selling price (₹)</span>
                  <input className={input} type="number" min="0" step="0.01" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
                  <span className="mt-1 block text-xs text-gray-500">{off > 0 ? `${off}% off MRP` : 'No discount'}</span>
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-gray-700">Stock (units)</span>
                  <input className={input} type="number" min="0" step="1" inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value)} />
                </label>
              </>
            )}
          </div>

          {variable && (
            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs uppercase text-gray-600">
                  <tr>
                    <th className="px-3 py-2">Variant</th>
                    <th className="px-3 py-2 w-36">Price (₹)</th>
                    <th className="px-3 py-2 w-28">Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map((r, i) => (
                    <tr key={r._id}>
                      <td className="px-3 py-2">
                        <div className="text-gray-900">{r.label}</div>
                        {r.sku ? <div className="text-xs text-gray-500">{r.sku}</div> : null}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          className={input} type="number" min="0" step="0.01" inputMode="decimal" aria-label={`Price for ${r.label}`}
                          value={r.price}
                          onChange={(e) => setRows((list) => list.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          className={input} type="number" min="0" step="1" inputMode="numeric" aria-label={`Stock for ${r.label}`}
                          value={r.stock}
                          onChange={(e) => setRows((list) => list.map((x, j) => (j === i ? { ...x, stock: e.target.value } : x)))}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {error ? <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</div> : null}
          <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
        </form>
      )}
    </Modal>
  );
}
