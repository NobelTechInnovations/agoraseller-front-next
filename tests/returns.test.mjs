import test from 'node:test';
import assert from 'node:assert/strict';
import { returnActions, returnNow } from '../app/components/orders/returnSteps.js';

const NOW = new Date('2026-12-23T06:00:00Z'); // 11:30 am in India
const ask = (over = {}) => ({ reason: 'Item arrived damaged', how: 'driver', decision: null, actions: { approve: true, reject: true, receive: false, restock: false }, ...over });
const going = (pickup, over = {}) => ask({ decision: 'approved', actions: { approve: false, reject: false, receive: false, restock: false }, pickup: { by: 'driver', attempt: 1, tries: [], ...pickup }, ...over });

test('a new request: what approving starts, and that it is approved by itself', () => {
  const driver = returnNow(ask({ approves_itself_at: '2026-12-24T03:30:00Z' }), NOW);
  assert.match(driver.text, /driver checks the item at the customer’s door/);
  assert.match(driver.text, /approved by itself on 24 Dec, 9:00 am/);
  assert.match(returnNow(ask({ how: 'seller' }), NOW).text, /you arrange the pickup/i);
  assert.match(returnNow(ask({ how: 'none' }), NOW).text, /nothing comes back/i);
  assert.deepEqual(returnActions(ask()).map((a) => a.key), ['approve_return', 'reject_return']);
});

test('a driver collects it: each step, and the code only when it arrives', () => {
  assert.match(returnNow(going({ stage: 'waiting', next_try_at: '2026-12-23T09:00:00Z' }), NOW).title, /collects it from 23 Dec, 2:30 pm/);
  assert.match(returnNow(going({ stage: 'searching' }), NOW).title, /Finding a driver/);
  assert.match(returnNow(going({ stage: 'assigned', driver: { name: 'Ravi' } }), NOW).title, /Ravi is going to the customer/);
  const coming = returnNow(going({ stage: 'collected', driver: { name: 'Ravi' }, store_code: '482113' }), NOW);
  assert.match(coming.title, /Ravi is bringing it to you/);
  assert.equal(coming.code, '482113');
  assert.match(coming.text, /Check the item first/);
  assert.equal(returnNow(going({ stage: 'searching', store_code: null }), NOW).code, null);
  assert.deepEqual(returnActions(going({ stage: 'collected' })), []);
});

test('stopped or being checked by Oykloom: nothing to do for the shop', () => {
  assert.match(returnNow(going({ stage: 'assigned', stopping: true }), NOW).title, /wants to keep it/);
  const r = returnNow(going({ stage: 'not_collected' }, { review: { reason: 'check_failed', text: 'The item did not pass the check' } }), NOW);
  assert.match(r.title, /Oykloom is checking/);
  assert.match(r.text, /The item did not pass the check/);
  assert.equal(r.tone, 'wait');
});

test('the shop fetches it itself', () => {
  const r = going({ by: 'seller', stage: null }, { how: 'seller', actions: { approve: false, reject: false, receive: true, restock: false } });
  assert.match(returnNow(r, NOW).title, /Arrange the pickup/);
  assert.deepEqual(returnActions(r).map((a) => a.key), ['receive_return']);
});

test('back at the shop: on sale again, or not', () => {
  const back = going({ stage: 'handed_over' }, { actions: { approve: false, reject: false, receive: false, restock: true } });
  assert.match(returnNow(back, NOW).title, /back at your shop/i);
  assert.deepEqual(returnActions(back).map((a) => a.key), ['restock_return', 'discard_return']);
  assert.match(returnNow({ ...back, stock: { action: 'restocked' }, actions: {} }, NOW).text, /on sale again/);
  assert.match(returnNow({ ...back, stock: { action: 'damaged' }, actions: {} }, NOW).text, /kept off sale/);
});

test('closed: refused, or kept by the customer', () => {
  assert.match(returnNow(ask({ decision: 'rejected', note: 'Used', actions: {} }), NOW).text, /Used/);
  assert.match(returnNow(ask({ decision: 'cancelled', actions: {} }), NOW).title, /customer kept the item/i);
  assert.equal(returnNow(null), null);
});

test('old answers without the new fields still show a decision', () => {
  assert.deepEqual(returnActions({ reason: 'x', decision: null }, 'return_requested').map((a) => a.key), ['approve_return', 'reject_return']);
  assert.deepEqual(returnActions({ reason: 'x', decision: 'approved' }, 'return_in_process').map((a) => a.key), ['receive_return']);
});
