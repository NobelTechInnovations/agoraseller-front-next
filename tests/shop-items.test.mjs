import test from 'node:test';
import assert from 'node:assert/strict';
import { afterAdd, itemLine, numbersNote, pick, saved, toSend } from '../app/components/shop/shopItems.js';

const card = (id, more = {}) => ({ product_id: id, title: `Item ${id}`, brand: 'Parle', pack_size: '70 g', mrp: null, needs_mrp: true, loose: false, image: null, drawing: '/d.webp', mrp_typed: null, category: 'Biscuits', shops: 3, ...more });
const picked = (...rows) => Object.assign({}, ...rows.map(([c, typed]) => ({ [c.product_id]: { ...pick(c), ...typed } })));

test('the line under a name: brand, size and what is known about the MRP', () => {
  assert.equal(itemLine(card('a')), 'Parle · 70 g');
  assert.equal(itemLine(card('a', { mrp: 10, needs_mrp: false })), 'Parle · 70 g · MRP ₹10');
  assert.equal(itemLine(card('a', { brand: null, pack_size: '1 kg', loose: true, needs_mrp: false })), '1 kg · loose');
});

test('a ticked item keeps only what the next step needs, so hundreds fit on the phone', () => {
  assert.deepEqual(pick(card('a', { mrp_typed: { low: 9, middle: 10, high: 11, shops: 4 } })), {
    card: { product_id: 'a', title: 'Item a', brand: 'Parle', pack_size: '70 g', loose: false, mrp: null, needs_mrp: true, image: '/d.webp', others: 10 }, mrp: '', price: '', qty: '',
  });
});

test('only what the shop typed is sent, at most 300 items at a time', () => {
  assert.deepEqual(toSend(picked([card('a'), { mrp: '10', price: '9.5', qty: '12' }], [card('b'), {}], [card('c'), { mrp: '40', checked: true }])), [[
    { product_id: 'a', mrp: 10, price: 9.5, stock: 12 },
    { product_id: 'b', stock: 0 },
    { product_id: 'c', mrp: 40, mrp_checked: true, stock: 0 },
  ]]);
  const many = toSend(picked(...Array.from({ length: 650 }, (_, i) => [card(`p${i}`), {}])));
  assert.deepEqual(many.map((c) => c.length), [300, 300, 50]);
});

test('what was added is no longer ticked; what was not stays with the reason and the question', () => {
  const before = picked([card('a'), { mrp: '10', qty: '5' }], [card('b'), {}], [card('c'), { mrp: '40', qty: '2' }], [card('d'), { mrp: '10', price: '12' }], [card('e'), {}], [card('f', { loose: true, needs_mrp: false }), { price: '60' }]);
  const { left, text } = afterAdd(before, [
    { product_id: 'c', field: 'mrp', code: 'check_mrp', middle: 20, error: 'Other shops typed an MRP of ₹20.' },
    { product_id: 'd', field: 'price', error: 'Your price can’t be above the MRP (₹10)' },
    { product_id: 'e', code: 'have', error: 'Already in the shop' },
  ]);
  assert.deepEqual(Object.keys(left), ['c', 'd']);
  assert.deepEqual(left.c.problem, { field: 'mrp', ask: true, text: 'Other shops typed an MRP of ₹20.' });
  assert.equal(left.c.mrp, '40', 'what was typed is still there');
  assert.deepEqual(left.d.problem, { field: 'price', ask: false, text: 'Your price can’t be above the MRP (₹10)' });
  assert.equal(text, '3 items added. 2 are not on sale yet: fill in their price or quantity under My items. 2 were not added: see below.');
  assert.equal(afterAdd(picked([card('a'), { mrp: '10', qty: '5' }]), []).text, '1 item added.');
  assert.equal(afterAdd(picked([card('a'), { mrp: '10' }]), []).text, '1 item added. 1 is not on sale yet: fill in its price or quantity under My items.');
});

test('after saving one row the numbers on the filters follow, and the row stays where it is', () => {
  const row = (id, more = {}) => ({ product_id: id, needs_price: false, active: true, stock: 20, stale: false, ...more });
  const data = {
    items: [row('a', { needs_price: true, stock: 0, card: { title: 'Aloo Sev' } }), row('b', { stock: 3, stale: true }), row('c')],
    counts: { all: 3, price: 1, out: 0, low: 1, stale: 1 },
  };
  const priced = saved(data, { product_id: 'a', price: 9, needs_price: false, active: true, stock: 0 });
  assert.deepEqual(priced.counts, { all: 3, price: 0, out: 1, low: 1, stale: 1 }, 'a price, but none in stock yet');
  assert.deepEqual(priced.items.map((i) => i.product_id), ['a', 'b', 'c']);
  assert.deepEqual([priced.items[0].price, priced.items[0].card.title], [9, 'Aloo Sev']);
  const filled = saved(priced, { product_id: 'b', needs_price: false, active: true, stock: 13 });
  assert.deepEqual(filled.counts, { all: 3, price: 0, out: 1, low: 0, stale: 0 }, 'just counted, so no longer “not checked”');
  assert.deepEqual(saved(filled, { product_id: 'c', needs_price: false, active: false, stock: 20 }).counts, { all: 3, price: 0, out: 2, low: 0, stale: 0 }, 'stopped');
  assert.deepEqual(data.counts, { all: 3, price: 1, out: 0, low: 1, stale: 1 }, 'the old list is left alone');
});

test('the note above the numbers speaks of the MRP only when a ticked item has a pack', () => {
  assert.equal(numbersNote([{ loose: true }]), 'Type your price for each. You can also fill in numbers later.');
  assert.equal(numbersNote([{ loose: true }, { loose: false }]), 'The MRP is printed on the pack. Leave your price empty to sell at the MRP. You can also fill in numbers later.');
});
