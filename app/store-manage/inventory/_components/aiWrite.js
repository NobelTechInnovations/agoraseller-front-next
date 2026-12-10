'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import productApi from './api';
import { Spinner } from '../../../components/ui/Loader';

/* "Write with AI" on the add and edit product pages. Shown only when Oykloom has AI set up. */

let known = null; // checked once per page load

export function useAiAvailable() {
  const [available, setAvailable] = useState(known);
  useEffect(() => {
    if (known !== null) return undefined;
    let alive = true;
    productApi.aiStatus()
      .then((on) => { known = on; if (alive) setAvailable(on); })
      .catch(() => { if (alive) setAvailable(false); });
    return () => { alive = false; };
  }, []);
  return Boolean(available);
}

export function AiWriteButton({ onClick, busy, disabled, label = 'Write with AI', busyLabel = 'Writing…', title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      title={title || 'Writes the title, description, search text and details from what you have entered. You can change anything before saving.'}
      className="inline-flex shrink-0 items-center gap-2 border border-gray-300 bg-white !px-3 !py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {busy ? <Spinner size={14} /> : <Icon icon="mdi:pencil-outline" width="16" aria-hidden="true" />}
      {busy ? busyLabel : label}
    </button>
  );
}

/** Keywords as the seller edits them (one comma-separated line) ↔ the list the API stores. */
export const keywordsText = (list) => (Array.isArray(list) ? list.join(', ') : String(list || ''));
export const keywordsList = (text) => String(text || '').split(',').map((k) => k.trim()).filter(Boolean);
