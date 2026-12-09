'use client';

/**
 * One loading look for the whole panel (seller and admin).
 *   <Spinner />                 small inline spinner (buttons, table cells)
 *   <PageLoader label="…" />    centred block while a page or tab loads
 *   <TableSkeleton rows={6} />  placeholder rows while a list loads
 */
export function Spinner({ size = 20, className = '' }) {
  const color = /(^|\s)text-/.test(className) ? '' : 'text-primary'; // a passed text colour wins
  return (
    <span
      role="status"
      aria-label="Loading"
      className={`inline-block shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent ${color} ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

export function PageLoader({ label = 'Loading…', className = '' }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-3 py-16 text-gray-500 ${className}`}>
      <Spinner size={32} />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 6 }) {
  return (
    <div className="w-full animate-pulse" aria-label="Loading" role="status">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-3 border-t border-gray-100 px-2 py-3">
          {Array.from({ length: cols }).map((__, c) => (
            <div key={c} className={`h-3 rounded bg-gray-200 ${c === 0 ? 'w-1/4' : 'flex-1'}`} />
          ))}
        </div>
      ))}
    </div>
  );
}

export default PageLoader;
