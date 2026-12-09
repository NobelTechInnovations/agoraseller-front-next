/**
 * Oykloom wordmark. variant "color" for light backgrounds, "white" for the
 * blue headers. `label` adds a small product name next to it ("Seller Hub").
 */
export default function Logo({ variant = 'color', className = 'h-7 w-auto', label = null }) {
  const src = variant === 'white' ? '/oykloom-logo-white.svg' : '/oykloom-logo.svg';
  return (
    <span className="inline-flex items-center gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="Oykloom" className={className} />
      {label && (
        <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${variant === 'white' ? 'bg-white/15 text-white' : 'bg-primary-light text-primary'}`}>
          {label}
        </span>
      )}
    </span>
  );
}
