import { Icon } from '@iconify/react';

/**
 * same_day: the buyer is inside the seller's delivery area, a local driver delivers.
 * standard: the buyer is outside it, Oykloom's global delivery ships the order.
 * Orders from before delivery types existed have none and count as same-day.
 */
export default function DeliveryTypeBadge({ type, className = '' }) {
  const standard = type === 'standard';
  return (
    <span
      title={standard
        ? 'Buyer is outside your delivery area: ships by Oykloom standard delivery'
        : 'Buyer is inside your delivery area: a local driver delivers today'}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${standard
        ? 'border-sky-200 bg-sky-50 text-sky-700'
        : 'border-emerald-200 bg-emerald-50 text-emerald-700'} ${className}`}
    >
      <Icon icon={standard ? 'mdi:truck-outline' : 'mdi:lightning-bolt'} width="12" height="12" />
      {standard ? 'Standard' : 'Same-day'}
    </span>
  );
}
