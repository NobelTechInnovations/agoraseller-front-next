/*
 * My shop ▸ Add items: from ticking many items to sending their numbers.
 * picked: { product_id: { card, mrp, price, qty, checked?, problem? } }, numbers as typed.
 */
export const rupees = (n) => (n == null ? '—' : `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);
const AT_ONCE = 300; // the server's limit

/** "Parle · 70 g · MRP ₹10" */
export const itemLine = (card) => [card.brand, card.pack_size, card.loose ? 'loose' : card.mrp != null ? `MRP ${rupees(card.mrp)}` : null].filter(Boolean).join(' · ');

/** What to type in the second step. Loose goods have no MRP. */
export const numbersNote = (cards) => `${cards.every((c) => c.loose) ? 'Type your price for each.' : 'The MRP is printed on the pack. Leave your price empty to sell at the MRP.'} You can also fill in numbers later.`;

/** A card as it is kept once ticked. others: the MRP in the middle of what other shops typed. */
export const pick = (c) => ({
  card: { product_id: c.product_id, title: c.title, brand: c.brand, pack_size: c.pack_size, loose: c.loose, mrp: c.mrp, needs_mrp: c.needs_mrp, image: c.image || c.drawing || null, others: c.mrp_typed?.middle ?? null },
  mrp: '', price: '', qty: '',
});

/** → lists of at most 300 items for POST /v1/seller/shop/items/bulk */
export function toSend(picked) {
  const items = Object.values(picked).map(({ card, mrp, price, qty, checked }) => ({
    product_id: card.product_id,
    ...(mrp ? { mrp: Number(mrp) } : {}),
    ...(price ? { price: Number(price) } : {}),
    ...(checked ? { mrp_checked: true } : {}),
    stock: Number(qty) || 0,
  }));
  return Array.from({ length: Math.ceil(items.length / AT_ONCE) }, (_, i) => items.slice(i * AT_ONCE, (i + 1) * AT_ONCE));
}

/** (picked, what the server skipped) → { left: still to do, with the reason, text: what to tell the shop } */
export function afterAdd(picked, skipped) {
  const why = new Map(skipped.map((s) => [s.product_id, s]));
  const left = {};
  let added = 0;
  let waiting = 0;
  for (const [id, row] of Object.entries(picked)) {
    const s = why.get(id);
    if (s && s.code !== 'have') left[id] = { ...row, problem: { field: s.field || null, ask: s.code === 'check_mrp', text: s.error } };
    else if (!s) {
      added += 1;
      const priced = row.price || row.mrp || row.card.mrp != null;
      if (!priced || !Number(row.qty)) waiting += 1;
    }
  }
  const not = Object.keys(left).length;
  const text = [
    `${added} item${added === 1 ? '' : 's'} added.`,
    waiting && (waiting === 1 ? '1 is not on sale yet: fill in its price or quantity under My items.' : `${waiting} are not on sale yet: fill in their price or quantity under My items.`),
    not && `${not} ${not === 1 ? 'was' : 'were'} not added: see below.`,
  ].filter(Boolean).join(' ');
  return { left, text };
}

// Which filters of "My items" an item is under, as the server counts them.
const UNDER = {
  price: (i) => i.needs_price,
  out: (i) => !i.needs_price && (!i.active || i.stock <= 0),
  low: (i) => !i.needs_price && i.active && i.stock > 0 && i.stock <= 5,
  stale: (i) => i.stale,
};

/** The shop's list after one row was saved: the row stays where it is, the numbers on the filters follow. */
export function saved(data, offer) {
  const was = data.items.find((i) => i.product_id === offer.product_id);
  if (!was) return data;
  const now = { ...was, ...offer, stale: false };
  const counts = { ...data.counts };
  for (const [key, is] of Object.entries(UNDER)) counts[key] += Boolean(is(now)) - Boolean(is(was));
  return { ...data, counts, items: data.items.map((i) => (i === was ? now : i)) };
}
