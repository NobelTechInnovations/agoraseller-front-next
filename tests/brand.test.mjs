import test from 'node:test';
import assert from 'node:assert/strict';
import { asBrand, brandNote, brandOf, brandProblems, isGeneric } from '../app/store-manage/inventory/_components/brand.js';

const lays = { name: "Lay's", kind: 'open', needs_paper: false, permission: null, note: '' };
const nike = { name: 'Nike', kind: 'authorised', needs_paper: true, permission: null, note: '' };
const local = { name: 'Balaji Wafers', kind: 'undecided', needs_paper: true, permission: null, note: '' };
const paper = { name: 'letter.pdf', url: 'https://files.example.test/letter.pdf' };

test('a product says one thing: a brand, or that it has none', () => {
  assert.deepEqual(brandProblems({ brand: '', noBrand: false }), { brand: 'Write the brand, or tick “This product has no brand”.' });
  assert.deepEqual(brandProblems({ brand: '', noBrand: true }), {});
  assert.deepEqual(brandProblems({ brand: "Lay's", noBrand: false, hint: lays }), {});
});

test('a paper is asked for only where the brand needs one', () => {
  assert.deepEqual(brandProblems({ brand: 'Nike', noBrand: false, hint: nike }), { brandDoc: 'Upload the paper for “Nike”.' });
  assert.deepEqual(brandProblems({ brand: 'Balaji Wafers', noBrand: false, hint: local }), { brandDoc: 'Upload the paper for “Balaji Wafers”.' });
  assert.deepEqual(brandProblems({ brand: 'Nike', noBrand: false, hint: nike, doc: paper }), {});
  assert.deepEqual(brandProblems({ brand: 'Nike', noBrand: false, hint: { ...nike, permission: 'waiting' } }), {}, 'the paper sent before is being checked');
  assert.deepEqual(brandProblems({ brand: 'Nike', noBrand: false, hint: { ...nike, needs_paper: false, permission: 'approved' } }), {});
  assert.deepEqual(brandProblems({ brand: 'Nike', noBrand: false, hint: { ...nike, permission: 'refused', note: 'Not readable' } }), { brandDoc: 'Upload the paper for “Nike”.' });
  assert.deepEqual(brandProblems({ brand: 'Nike', noBrand: false, hint: nike, changed: false }), {}, 'a listing that keeps its brand is not stopped');
  assert.deepEqual(brandProblems({ brand: 'Nike', noBrand: false, hint: null }), {}, 'no answer about the brand: the server decides');
});

test('what the seller reads under the brand', () => {
  assert.deepEqual(brandNote(null), null);
  assert.deepEqual(brandNote(lays), { tone: 'ok', text: "Any shop may sell Lay's. No paper needed." });
  assert.equal(brandNote(nike).paper, true);
  assert.match(brandNote(nike).text, /only with the brand’s permission/);
  assert.match(brandNote(local).text, /don’t know .*Balaji Wafers.* yet/);
  assert.deepEqual(brandNote({ ...nike, needs_paper: false, permission: 'approved' }), { tone: 'ok', text: 'You may sell Nike: our staff checked your paper.' });
  assert.deepEqual(brandNote({ ...nike, permission: 'waiting' }), { tone: 'wait', text: 'Our staff are checking your paper for Nike. This product goes live after that.' });
  const no = brandNote({ ...nike, permission: 'refused', note: 'The letter is for another shop.' });
  assert.deepEqual([no.tone, no.paper], ['ask', true]);
  assert.match(no.text, /The letter is for another shop\./);
});

test('“Generic” is the old way to say no brand, from the list or from an older listing', () => {
  for (const v of ['Generic', 'generic product', 'No brand', 'UNBRANDED', '']) assert.equal(isGeneric(v), true, v);
  assert.equal(isGeneric('Generic Foods'), false);
  assert.deepEqual(asBrand('Generic Product'), { brand: '', noBrand: true });
  assert.deepEqual(asBrand(' Tata '), { brand: 'Tata', noBrand: false });
  assert.deepEqual(asBrand(''), { brand: '', noBrand: false }, 'an emptied box says nothing yet');
});

test('the edit page opens with what the product says', () => {
  const meta = (name) => ({ product_id: 'p1', brand_details: { name } });
  assert.deepEqual(brandOf({ brand: 'Tata', no_brand: false, meta: meta('Tata') }), { brand: 'Tata', noBrand: false });
  assert.deepEqual(brandOf({ brand: 'Tata', no_brand: false, meta: {} }), { brand: 'Tata', noBrand: false });
  assert.deepEqual(brandOf({ no_brand: true, meta: meta('Generic Product') }), { brand: '', noBrand: true }, 'an older listing');
  assert.deepEqual(brandOf({ no_brand: true, meta: meta('') }), { brand: '', noBrand: true });
  assert.deepEqual(brandOf({ no_brand: true, meta: {} }), { brand: '', noBrand: false }, 'details never saved: nothing said yet');
});
