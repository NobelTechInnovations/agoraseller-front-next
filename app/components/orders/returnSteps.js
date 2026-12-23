// A return in the shop's words: what is happening, and what the shop can do now. The server decides both
// (services/seller-service: orders/returnView.js); this only words it. Free of JSX for tests/returns.test.mjs.

/** "24 Dec, 9:00 am", in Indian time. */
const when = (d) => {
  const zone = { timeZone: 'Asia/Kolkata' };
  return `${new Date(d).toLocaleDateString('en-IN', { ...zone, day: 'numeric', month: 'short' })}, ${new Date(d).toLocaleTimeString('en-IN', { ...zone, hour: 'numeric', minute: '2-digit' })}`;
};

const ACTIONS = {
  approve: { key: 'approve_return', label: 'Approve return', main: true },
  reject: { key: 'reject_return', label: 'Reject' },
  receive: { key: 'receive_return', label: 'Item received back', main: true },
  restock: { key: 'restock_return', label: 'Put it back on sale', main: true },
  discard: { key: 'discard_return', label: 'Damaged, keep it off sale' },
};

/** What the shop can do now: [{ key (order_process), label, main }]. */
export function returnActions(request, status) {
  if (!request) return [];
  const a = request.actions || { approve: status === 'return_requested', reject: status === 'return_requested', receive: status === 'return_in_process' }; // an answer from before 23 Dec 2026
  return [a.approve && ACTIONS.approve, a.reject && ACTIONS.reject, a.receive && ACTIONS.receive, a.restock && ACTIONS.restock, a.restock && ACTIONS.discard].filter(Boolean);
}

const HOW = {
  driver: 'Approve it and an Oykloom driver checks the item at the customer’s door, takes photos of it and brings it to you.',
  seller: 'Approve it and you arrange the pickup with the customer.',
  none: 'Approve it and the refund starts. Nothing comes back to you.',
};

/**
 * What is happening with a return: { title, text, code, tone }.
 * tone: work = the shop must do something, wait = someone else is, done, bad = closed without a return.
 */
export function returnNow(request, now = new Date()) {
  if (!request) return null;
  const r = request;
  const p = r.pickup;
  const say = (tone, title, text, code = null) => ({ tone, title, text, code });
  if (r.decision === 'cancelled') return say('bad', 'The customer kept the item', 'The return is closed: no refund and nothing comes back.');
  if (r.decision === 'rejected') return say('bad', 'You did not accept this return', r.note ? `Your reason: ${r.note}` : '');
  if (r.stock) return say('done', 'The item is back at your shop', r.stock.action === 'restocked' ? 'It is on sale again.' : 'It is kept off sale.');
  if (r.actions?.restock) return say('work', 'The item is back at your shop', 'Can it be sold again? Then its stock goes up by what came back.');
  if (r.review) return say('wait', 'Oykloom is checking this return', `${r.review.text}. Oykloom decides what happens next. You don’t need to do anything.`);
  if (p?.stopping || (r.cancel_asked_at && !r.decision)) return say('wait', 'The customer wants to keep it', 'The driver is being told. The return closes by itself.');
  if (!r.decision) {
    const itself = r.approves_itself_at ? ` If you don’t answer, it is approved by itself on ${when(r.approves_itself_at)}.` : '';
    return say('work', 'Is this return right?', `${HOW[r.how] || HOW.seller}${itself}`);
  }
  if (p?.by !== 'driver') return say('work', 'Arrange the pickup with the customer', 'When the item is back, mark it as received. The refund starts then.');
  const driver = p.driver?.name;
  if (p.stage === 'collected') return say('work', `${driver || 'The driver'} is bringing it to you`, 'Check the item first. Then give the driver this code.', p.store_code || null);
  if (p.stage === 'handed_over') return say('done', 'The item is back at your shop', 'The refund has started.');
  if (p.stage === 'assigned') return say('wait', `${driver || 'A driver'} is going to the customer`, 'The driver checks the item and takes photos before taking it.');
  if (p.stage === 'waiting' && p.next_try_at && new Date(p.next_try_at) > now) return say('wait', `A driver collects it from ${when(p.next_try_at)}`, p.tries?.length ? `Last time: ${p.tries.at(-1).text}.` : 'You don’t need to do anything.');
  return say('wait', 'Finding a driver to collect it', 'You don’t need to do anything until the driver brings it to you.');
}
