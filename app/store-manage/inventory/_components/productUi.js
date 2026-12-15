'use client';

/* Shared bits for the Listings, Inventory and Edit pages. */

// What each product status means to a seller. "Live" is the panel's word for `published`.
export const STATUS = {
  published: {
    label: 'Live',
    tone: 'bg-green-100 text-green-800',
    help: 'Live on Oykloom. Buyers in your delivery area can find and order it.',
  },
  'in-review': {
    label: 'In review',
    tone: 'bg-info-100 text-info-800',
    help: 'Being checked. A new product goes live by itself when its review time is over.',
  },
  draft: {
    label: 'Draft',
    tone: 'bg-yellow-100 text-yellow-800',
    help: 'Not listed yet. Add the price, stock and details, then save to publish it.',
  },
  varification_failed: {
    label: 'Needs fixing',
    tone: 'bg-red-100 text-red-700',
    help: 'Can’t go live yet. Open it to see what to change, then save.',
  },
  suspended: {
    label: 'Suspended',
    tone: 'bg-red-200 text-red-900',
    help: 'Hidden from buyers by Oykloom. Raise a support ticket to find out why and get it reviewed.',
  },
  archived: {
    label: 'Archived',
    tone: 'bg-gray-200 text-gray-700',
    help: 'Hidden from buyers. Publish it again to start selling it.',
  },
};

export const TABS = [
  { key: 'all', label: 'All' },
  { key: 'published', label: 'Live' },
  { key: 'in-review', label: 'In review' },
  { key: 'varification_failed', label: 'Needs fixing' },
  { key: 'draft', label: 'Draft' },
  { key: 'suspended', label: 'Suspended' },
  { key: 'archived', label: 'Archived' },
];

// What a seller may do from each status (the API enforces the same rules).
export const canArchive = (s) => ['published', 'in-review', 'draft', 'varification_failed'].includes(s);
export const canSubmit = (s) => ['draft', 'varification_failed', 'archived'].includes(s);
export const canDelete = (s) => ['draft', 'varification_failed', 'archived'].includes(s);

const inrFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
export const inr = (n) => (n === null || n === undefined || Number.isNaN(Number(n)) ? '—' : `₹${inrFmt.format(Number(n))}`);

export const discountPct = (mrp, price) => {
  const m = Number(mrp);
  const p = Number(price);
  if (!m || !p || p >= m) return 0;
  return Math.round(((m - p) / m) * 100);
};

export const fmtDate = (d, withTime = false) => {
  if (!d) return '—';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', withTime
    ? { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }
    : { day: 'numeric', month: 'short', year: 'numeric' });
};

/** "at 6:45 pm", with the day when that isn't today. */
export const liveAt = (iso) => {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return 'soon';
  const time = at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return at.toDateString() === new Date().toDateString()
    ? `at ${time}`
    : `on ${at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} at ${time}`;
};

/** One short line for the points a live product could do better on. */
export const tipOf = (warnings = []) => {
  const short = {
    main_image_not_white: 'Main photo isn’t on white',
    main_image_small: 'Main photo is small',
    main_image_unreachable: 'Main photo didn’t load',
    few_photos: 'Add more photos',
    short_description: 'Write a longer description',
  };
  const first = warnings.find((w) => short[w.code]) || warnings[0];
  if (!first) return '';
  return `${short[first.code] || first.text}${warnings.length > 1 ? ` (+${warnings.length - 1} more)` : ''}`;
};

/** "Size: M · Color: Black" from a combination's variant map. */
export const variantLabel = (variant) => Object.entries(variant || {})
  .map(([name, v]) => `${name}: ${v?.value ?? v}`)
  .join(' · ');

export function StatusBadge({ status, className = '' }) {
  const s = STATUS[status] || { label: status || 'Unknown', tone: 'bg-gray-100 text-gray-700' };
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${s.tone} ${className}`}>
      {s.label}
    </span>
  );
}

export function StockBadge({ stock, low, className = '' }) {
  if (stock === null || stock === undefined) return <span className={`text-xs text-gray-400 ${className}`}>Not set</span>;
  if (stock === 0) return <span className={`rounded bg-red-50 px-1.5 py-0.5 text-xs font-semibold text-red-700 ${className}`}>Out of stock</span>;
  if (low) return <span className={`rounded bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-700 ${className}`}>Low stock</span>;
  return null;
}

/** Selling price, struck MRP and % off (a range for products with variants). */
export function PriceCell({ price, large = false }) {
  if (!price || price.selling_price === null || price.selling_price === undefined) {
    return <span className="text-xs text-gray-400">Not set</span>;
  }
  const off = discountPct(price.mrp, price.selling_price);
  const range = price.max && price.max !== price.selling_price;
  return (
    <div className="leading-tight">
      <span className={`font-semibold text-gray-900 ${large ? 'text-2xl' : 'text-sm'}`}>
        {inr(price.selling_price)}{range ? ` – ${inr(price.max)}` : ''}
      </span>
      {price.mrp && price.mrp > price.selling_price ? (
        <div className={`${large ? 'text-sm' : 'text-xs'} text-gray-500`}>
          <span className="line-through">{inr(price.mrp)}</span>
          {off > 0 && <span className="ml-1 font-semibold text-green-700">{range ? 'up to ' : ''}{off}% off</span>}
        </div>
      ) : null}
    </div>
  );
}

/** A modal shell matching the rest of the panel; closes on Escape and backdrop click. */
export function Modal({ title, subtitle, onClose, children, footer, size = 'max-w-4xl', labelId = 'modal-title' }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:p-8"
      onClick={onClose}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        className={`relative w-full ${size} rounded-xl bg-white shadow-xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-gray-200 px-6 py-4">
          <div className="min-w-0">
            <h2 id={labelId} className="!text-lg font-semibold text-gray-900">{title}</h2>
            {subtitle ? <div className="mt-1 text-xs text-gray-500">{subtitle}</div> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            autoFocus
            className="rounded-md !p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
        {footer ? <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-200 px-6 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

export const btn = {
  primary: 'inline-flex items-center justify-center gap-1.5 rounded-md bg-primary !px-3 !py-1.5 text-sm font-semibold text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60',
  secondary: 'inline-flex items-center justify-center gap-1.5 rounded-md border border-gray-300 bg-white !px-3 !py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60',
  danger: 'inline-flex items-center justify-center gap-1.5 rounded-md border border-red-300 bg-white !px-3 !py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60',
};
