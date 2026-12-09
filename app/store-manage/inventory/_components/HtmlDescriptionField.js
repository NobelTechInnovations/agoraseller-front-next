'use client';

import { useState } from 'react';
import SafeHtml from './SafeHtml';

export const HTML_DESCRIPTION_MAX = 60000;

/**
 * The seller's optional HTML section, shown on the product page as "From the
 * seller" (under related products). The preview uses the same sanitizer as the
 * buyer website, so it shows exactly what buyers will see.
 */
export default function HtmlDescriptionField({ id = 'html_description', value, onChange, className = '' }) {
  const [preview, setPreview] = useState(false);
  const n = value.length;
  const over = n > HTML_DESCRIPTION_MAX;

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-end justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-bold text-gray-700">
          HTML description <span className="font-normal text-gray-500">(optional)</span>
        </label>
        <button
          type="button"
          onClick={() => setPreview((p) => !p)}
          aria-expanded={preview}
          aria-controls={`${id}-preview`}
          className="rounded border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
        >
          {preview ? 'Hide preview' : 'Show preview'}
        </button>
      </div>
      <p className="mb-2 text-xs text-gray-500">
        Shown on your product page as “From the seller”, below related products. Use headings (h2–h5), paragraphs,
        lists, bold and italic, links, tables and images (https links only). Put class=&quot;cols-2&quot; or
        class=&quot;cols-3&quot; on a div for columns, &quot;note&quot; for a highlighted box and &quot;center&quot; to
        centre text. Scripts, styles, iframes and forms are removed.
      </p>
      <textarea
        id={id}
        rows={10}
        value={value}
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
        placeholder={'<h2>Why you’ll love it</h2>\n<p>…</p>'}
        aria-describedby={`${id}-count`}
        className={`font-mono text-xs ${className}`}
      />
      <p id={`${id}-count`} className={`mt-1 text-right text-xs ${over ? 'font-semibold text-red-600' : 'text-gray-400'}`}>
        {n.toLocaleString('en-IN')} / 60,000 characters{over ? ': too long, shorten it to save' : ''}
      </p>
      {preview && (
        <div id={`${id}-preview`} className="mt-2 rounded border border-gray-300 bg-white">
          <p className="border-b border-gray-200 px-4 py-2 text-xs font-semibold text-gray-500">Preview: how buyers will see it</p>
          {value.trim()
            ? <SafeHtml html={value} className="px-4 py-4 text-sm leading-relaxed text-gray-700" />
            : <p className="px-4 py-4 text-sm text-gray-400">Nothing to preview yet.</p>}
        </div>
      )}
    </div>
  );
}
