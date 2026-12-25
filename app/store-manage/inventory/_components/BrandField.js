'use client';

import { useEffect, useRef, useState } from 'react';
import AsyncCreatableSelect from 'react-select/async-creatable';
import productApi from './api';
import { brandNote, isGeneric } from './brand';

/** What Oykloom knows about the brand and this seller (brand.js), or null while it isn't known. */
export function useBrandHint(brand) {
  const [answer, setAnswer] = useState(null); // { brand, hint }
  useEffect(() => {
    if (!brand) return undefined;
    let stale = false;
    productApi.brands(brand).then((data) => { if (!stale) setAnswer({ brand, hint: data.exact || null }); }).catch(() => {});
    return () => { stale = true; };
  }, [brand]);
  return brand && answer?.brand === brand ? answer.hint : null;
}

const TONE = { ok: 'text-green-700', wait: 'text-amber-700', ask: 'text-gray-700' };

/**
 * The brand of a product: its name, or the tick that it has none; below it the paper, when the brand needs one.
 * value: { brand, noBrand }. hint: from useBrandHint. children: the page's own upload field.
 * quiet: nothing about papers, for a listing that is on sale with this brand.
 */
export default function BrandField({ value, onChange, hint, error, quiet, children }) {
  const { brand, noBrand } = value;
  const timer = useRef(null);
  const suggest = (typed) => new Promise((resolve) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      productApi.brands(typed).then((data) => resolve(data.brands.map((b) => ({ value: b.name, label: b.name })))).catch(() => resolve([]));
    }, 250);
  });
  const note = noBrand || quiet ? null : brandNote(hint);
  const border = error ? '#EF4444' : '#111827';

  return (
    <>
      <label htmlFor="brand" className="mb-1 block text-sm font-bold text-gray-700">Brand*</label>
      <AsyncCreatableSelect
        inputId="brand"
        value={brand ? { value: brand, label: brand } : null}
        loadOptions={suggest}
        onChange={(o) => {
          const typed = o?.value?.trim() || '';
          onChange(typed && isGeneric(typed) ? { brand: '', noBrand: true } : { brand: typed, noBrand: false });
        }}
        isDisabled={noBrand}
        isClearable
        formatCreateLabel={(v) => `Use “${v}”`}
        noOptionsMessage={() => 'Type the brand printed on the pack'}
        placeholder={noBrand ? 'No brand' : 'Type the brand printed on the pack…'}
        styles={{
          control: (base) => ({ ...base, borderColor: border, '&:hover': { borderColor: border } }),
          menu: (base) => ({ ...base, zIndex: 50 }),
        }}
      />
      <label className="mt-2 inline-flex items-center text-sm text-gray-700">
        <input type="checkbox" className="h-4 w-4" checked={noBrand} onChange={(e) => onChange({ brand: '', noBrand: e.target.checked })} />
        <span className="ml-2">This product has no brand <span className="text-gray-500">(like a clay diya or loose vegetables)</span></span>
      </label>
      {error && <p className="mt-1 text-sm text-red-600" data-field-error>{error}</p>}
      {note && <p className={`mt-2 text-sm ${TONE[note.tone]}`}>{note.text}</p>}
      {note?.paper && <div className="mt-3">{children}</div>}
    </>
  );
}
