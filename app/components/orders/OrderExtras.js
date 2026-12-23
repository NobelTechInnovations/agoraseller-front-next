'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { Spinner } from '../ui/Loader';
import axiosInstance from '../../utils/axios';
import { returnNow } from './returnSteps';

// Shown until the live numbers arrive (GET /v1/seller/fees/schedule, which staff change in
// Admin ▸ Settings ▸ Fees). The server computes the real charge; these only preview it.
const GST = 0.18;
const CANCEL_FEE_RATE = 0.013;
const LATE_FEE_RATE = 0.0013;

export const PRE_DISPATCH = ['pending', 'payment_received', 'cod_pending_verification', 'cod_confirmed', 'confirmed', 'processing'];

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const pct = (r) => `${round2(r * 100)}%`;

/** Charge preview: rate × order value + GST on it. */
export function feePreview(orderValue, rate, gstRate = GST) {
  const amount = round2(orderValue * rate);
  const gst = round2(amount * gstRate);
  return { amount, gst, total: round2(amount + gst) };
}

let liveRates = null;
/** The cancellation fee and GST rate staff set now; the defaults above until they load (once per visit). */
function useFeeRates() {
  const [rates, setRates] = useState(liveRates || { cancel: CANCEL_FEE_RATE, gst: GST });
  useEffect(() => {
    if (liveRates) return undefined;
    let here = true;
    axiosInstance
      .get('/v1/seller/fees/schedule')
      .then((r) => {
        const d = r.data?.data || {};
        if (typeof d.seller_cancel_fee_rate !== 'number') return;
        liveRates = { cancel: d.seller_cancel_fee_rate, gst: typeof d.gst_rate === 'number' ? d.gst_rate : GST };
        if (here) setRates(liveRates);
      })
      .catch(() => {});
    return () => {
      here = false;
    };
  }, []);
  return rates;
}

function useNow(everyMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

function span(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(m / 60);
  return h ? `${h}h ${m % 60}m` : `${m}m`;
}

const clock = (d) => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

/**
 * Same-day ship-by countdown: "Ship in 2h 10m", amber in the last 30
 * minutes, red once late (a late fee applies), plus the auto-cancel time.
 */
export function SlaBadge({ order, wide = false }) {
  const now = useNow();
  if (order.deliveryType === 'standard' || !order.dispatchBy || !PRE_DISPATCH.includes(order.status)) return null;
  const left = new Date(order.dispatchBy).getTime() - now;
  const late = left <= 0;
  const tone = late
    ? 'border-red-200 bg-red-50 text-red-700'
    : left < 30 * 60000 ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-gray-200 bg-white text-gray-700';
  return (
    <span className={`inline-flex flex-col gap-0.5 rounded border px-2 py-1 ${tone} ${wide ? 'text-sm' : 'text-[11px]'}`}>
      <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
        <Icon icon={late ? 'mdi:clock-alert-outline' : 'mdi:timer-sand'} width={wide ? 16 : 13} aria-hidden="true" />
        {late ? `Late by ${span(-left)} · late fee applies` : `Ship in ${span(left)} (by ${clock(order.dispatchBy)})`}
      </span>
      {order.autoCancelAt && (
        <span className="whitespace-nowrap opacity-80">Auto-cancels at {new Date(order.autoCancelAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
      )}
    </span>
  );
}

const CHARGE_LABEL = {
  late_dispatch: 'Late shipping fee',
  auto_cancellation: 'Auto-cancellation fee',
  seller_cancellation: 'Cancellation fee',
};

/** What the seller receives for this order: the fees fixed when it was placed, and any charges. */
export function EarningsCard({ order }) {
  const f = order.fees;
  const charges = order.charges || [];
  if (!f && !charges.length) return null;
  const rows = f ? [
    ['Items total', inr(f.gross), ''],
    [`Commission (${pct(f.rates?.commission_rate ?? 0)})`, `− ${inr(f.commission)}`, ''],
    ['Platform fee', `− ${inr(f.platform_fee)}`, ''],
    // Orders placed before 9 Dec 2026 charged the seller for delivery; newer ones never do (the buyer pays).
    ...(f.delivery_fee > 0 ? [[`Delivery fee (${f.weight_known && f.weight_g ? `${(f.weight_g / 1000).toLocaleString('en-IN', { maximumFractionDigits: 2 })} kg` : '500 g assumed'})`, `− ${inr(f.delivery_fee)}`, '']] : []),
    [`GST on fees (${pct(f.rates?.gst_rate ?? GST)}${f.gst_intra ? ' CGST + SGST' : f.igst > 0 ? ' IGST' : ''})`, `− ${inr(f.gst)}`, ''],
  ] : [];
  const chargesTotal = round2(charges.reduce((t, c) => t + (c.total || 0), 0));
  const cancelled = ['cancelled', 'rejected'].includes(order.status);
  return (
    <div className="px-6 py-4">
      <h3 className="text-xs font-medium text-gray-500 mb-4">YOUR EARNINGS</h3>
      <div className="bg-white rounded p-4 shadow-sm space-y-2 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3">
            <span className="text-gray-500">{k}</span>
            <span className="text-gray-800 tabular-nums">{v}</span>
          </div>
        ))}
        {f && (
          <div className="flex justify-between gap-3 border-t border-gray-100 pt-2 font-medium">
            <span className="text-gray-800">{cancelled ? 'You would have received' : 'You receive'}</span>
            <span className={`tabular-nums ${cancelled ? 'text-gray-400 line-through' : 'text-green-700'}`}>{inr(f.net)}</span>
          </div>
        )}
        {charges.map((c) => (
          <div key={c._id || c.kind} className="flex justify-between gap-3 text-red-700">
            <span>{CHARGE_LABEL[c.kind] || c.kind} ({pct(c.rate)} + GST)</span>
            <span className="tabular-nums">− {inr(c.total)}</span>
          </div>
        ))}
        {chargesTotal > 0 && <p className="text-xs text-gray-500">Charges are taken from your next payout.</p>}
      </div>
    </div>
  );
}

export function TrackingCard({ tracking }) {
  if (!tracking?.tracking_id) return null;
  return (
    <div className="px-6 pt-4">
      <h3 className="text-xs font-medium text-gray-500 mb-3">SHIPMENT</h3>
      <div className="bg-white rounded p-4 shadow-sm text-sm">
        <p className="text-gray-800"><span className="text-gray-500">Courier:</span> {tracking.courier}</p>
        <p className="mt-1 text-gray-800"><span className="text-gray-500">Tracking ID:</span> <span className="font-mono">{tracking.tracking_id}</span></p>
        {tracking.url && (
          <a href={tracking.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline">
            Track on the courier site <Icon icon="mdi:open-in-new" width="13" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}

const TONE = {
  work: 'border-amber-200 bg-amber-50 text-amber-900',
  wait: 'border-gray-200 bg-gray-50 text-gray-800',
  done: 'border-green-200 bg-green-50 text-green-900',
  bad: 'border-red-200 bg-red-50 text-red-900',
};

/** Photos the API serves by their own long random address; a click opens one in full. */
function Photos({ title, photos }) {
  if (!photos?.length) return null;
  const at = (url) => (String(url).startsWith('/') ? `${(process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '')}${url}` : url);
  return (
    <div>
      <p className="text-xs text-gray-500">{title}</p>
      <ul className="mt-1 flex flex-wrap gap-2">
        {photos.map((p, i) => (
          <li key={p.url} className="w-20">
            <a href={at(p.url)} target="_blank" rel="noopener noreferrer" className="block h-20 w-20 overflow-hidden rounded border border-gray-200 bg-gray-50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={at(p.url)} alt={p.label || `Photo ${i + 1}`} loading="lazy" className="h-full w-full object-cover" />
            </a>
            {p.label && <span className="mt-0.5 block text-[11px] leading-tight text-gray-500">{p.label}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What the driver answered at the customer's door. */
function Checks({ checks }) {
  if (!checks?.length) return null;
  return (
    <ul className="space-y-1">
      {checks.map((c) => (
        <li key={c.key} className="flex items-start justify-between gap-3">
          <span className="text-gray-700">{c.question}{c.note && <span className="block text-xs text-gray-500">“{c.note}”</span>}</span>
          <span className={`shrink-0 font-medium ${c.ok ? 'text-green-700' : 'text-red-700'}`}>{c.ok ? 'Yes' : 'No'}</span>
        </li>
      ))}
    </ul>
  );
}

/** A return: what happens now, what the customer says, and what the driver saw. */
export function ReturnCard({ request }) {
  if (!request) return null;
  const now = returnNow(request);
  const p = request.pickup;
  const time = { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' };
  return (
    <div className="px-6 pt-4">
      <h3 className="text-xs font-medium text-gray-500 mb-3">RETURN</h3>
      <div className={`rounded border px-4 py-3 text-sm ${TONE[now.tone]}`} role="status">
        <p className="font-semibold">{now.title}</p>
        {now.text && <p className="mt-0.5">{now.text}</p>}
        {now.code && <p className="mt-2 font-mono text-2xl font-semibold tracking-[0.3em]" aria-label={`Return code ${now.code.split('').join(' ')}`}>{now.code}</p>}
        {p?.driver?.name && p.stage !== 'handed_over' && (
          <p className="mt-2 text-xs">
            {p.driver.name}{p.driver.vehicle_number ? ` · ${p.driver.vehicle_number}` : ''}
            {p.driver.phone && <> · <a href={`tel:${p.driver.phone}`} className="font-medium underline">{p.driver.phone}</a></>}
          </p>
        )}
      </div>
      <div className="mt-3 bg-white rounded p-4 shadow-sm space-y-3 text-sm">
        <div>
          <p className="font-medium text-gray-800">{request.reason || 'Return'}</p>
          {request.details && <p className="text-gray-600">“{request.details}”</p>}
        </div>
        <ul className="space-y-1 text-gray-700">
          {(request.items || []).map((i) => (
            <li key={i.item_id} className="flex justify-between gap-3">
              <span>{i.name || i.sku || 'Item'} × {i.qty}</span>
              <span className="tabular-nums">{inr(i.amount)}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-gray-500">
          Refund to the customer {inr(request.amount)}
          {request.requested_at && <> · asked {new Date(request.requested_at).toLocaleString('en-IN', time)}</>}
        </p>
        <Photos title="The customer’s photos" photos={(request.photos || []).map((url) => ({ url }))} />
        {(p?.checks?.length > 0 || p?.photos?.length > 0) && (
          <div className="space-y-2 border-t border-gray-100 pt-3">
            <p className="font-medium text-gray-800">
              Checked at the customer’s door
              {p.flagged && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800">Something was not right</span>}
            </p>
            <Checks checks={p.checks} />
            <Photos title="The driver’s photos" photos={p.photos} />
          </div>
        )}
        {p?.tries?.length > 0 && (
          <ul className="space-y-1 border-t border-gray-100 pt-3 text-xs text-gray-600">
            {p.tries.map((t) => (
              <li key={t.attempt}>
                Try {t.attempt}{t.at ? `, ${new Date(t.at).toLocaleString('en-IN', time)}` : ''}: {t.text}{t.note ? ` (“${t.note}”)` : ''}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const CANCEL_REASONS = ['Out of stock', 'Price was wrong', 'Cannot ship in time', 'Shop closed today', 'Buyer asked to cancel'];
const COURIERS = ['Delhivery', 'Blue Dart', 'DTDC', 'Ecom Express', 'Xpressbees', 'Shadowfax', 'Ekart', 'India Post'];

const COPY = {
  reject: { title: 'Reject this order?', action: 'Reject order', fee: true },
  cancel: { title: 'Cancel this order?', action: 'Cancel order', fee: true },
  ship: { title: 'Ship with tracking', action: 'Mark shipped' },
  reject_return: { title: 'Reject the return?', action: 'Reject return' },
};

/**
 * One dialog for the actions that need input: a reason (reject, cancel,
 * reject a return) with the fee the seller will pay, or the courier and
 * tracking ID (ship). onSubmit gets the request body fields.
 */
export function ActionDialog({ kind, order, busy, onSubmit, onClose }) {
  const [reason, setReason] = useState('');
  const [other, setOther] = useState('');
  const [courier, setCourier] = useState(COURIERS[0]);
  const [courierOther, setCourierOther] = useState('');
  const [trackingId, setTrackingId] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const firstRef = useRef(null);
  const copy = COPY[kind];
  const rates = useFeeRates();

  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  if (!copy) return null;
  const fee = copy.fee ? feePreview(order.subtotalValue || 0, rates.cancel, rates.gst) : null;

  const submit = (e) => {
    e.preventDefault();
    setError('');
    if (kind === 'ship') {
      const c = courier === 'Other' ? courierOther.trim() : courier;
      if (!c) return setError('Enter the courier name');
      if (!/^[A-Za-z0-9-]{4,60}$/.test(trackingId.trim())) return setError('Enter the tracking ID: letters, digits and dashes, 4–60 characters');
      if (url.trim() && !/^https:\/\/\S+$/.test(url.trim())) return setError('The tracking link must start with https://');
      return onSubmit({ courier: c, tracking_id: trackingId.trim(), tracking_url: url.trim() || undefined });
    }
    const text = kind === 'reject_return' ? other.trim() : (reason === 'Other' ? other.trim() : reason);
    if (!text) return setError(kind === 'reject_return' ? 'Tell the buyer why' : 'Choose a reason');
    return onSubmit({ reason: text });
  };

  const field = 'mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30';
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-gray-900/40 sm:items-center" onClick={() => !busy && onClose()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-action-title"
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-xl bg-white p-5 shadow-xl sm:rounded-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="order-action-title" className="text-base font-semibold text-gray-900">{copy.title}</h2>
            <p className="mt-0.5 text-xs text-gray-500">Order {order.id}</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
            <Icon icon="mdi:close" width="20" aria-hidden="true" />
          </button>
        </div>

        {kind === 'ship' ? (
          <div className="mt-4 space-y-3">
            <label className="block text-sm font-medium text-gray-700">
              Courier
              <select ref={firstRef} value={courier} onChange={(e) => setCourier(e.target.value)} className={field}>
                {[...COURIERS, 'Other'].map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            {courier === 'Other' && (
              <label className="block text-sm font-medium text-gray-700">
                Courier name
                <input value={courierOther} onChange={(e) => setCourierOther(e.target.value)} maxLength={60} className={field} />
              </label>
            )}
            <label className="block text-sm font-medium text-gray-700">
              Tracking ID
              <input value={trackingId} onChange={(e) => setTrackingId(e.target.value)} maxLength={60} autoComplete="off" className={`${field} font-mono`} placeholder="e.g. DLV1234567890" />
            </label>
            <label className="block text-sm font-medium text-gray-700">
              Tracking link <span className="font-normal text-gray-400">(optional)</span>
              <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={300} className={field} placeholder="https://" />
            </label>
            <p className="text-xs text-gray-500">The buyer sees the courier and tracking ID on their order.</p>
          </div>
        ) : kind === 'reject_return' ? (
          <label className="mt-4 block text-sm font-medium text-gray-700">
            Reason (the buyer sees this)
            <textarea ref={firstRef} value={other} onChange={(e) => setOther(e.target.value)} maxLength={300} rows={3} className={field} placeholder="e.g. The seal was opened and the item used" />
          </label>
        ) : (
          <fieldset className="mt-4">
            <legend className="text-sm font-medium text-gray-700">Reason (the buyer sees this)</legend>
            <div className="mt-2 space-y-1.5">
              {[...CANCEL_REASONS, 'Other'].map((r, i) => (
                <label key={r} className="flex items-center gap-2 text-sm text-gray-700">
                  <input ref={i === 0 ? firstRef : undefined} type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="h-4 w-4 accent-[var(--primary)]" />
                  {r}
                </label>
              ))}
            </div>
            {reason === 'Other' && (
              <input value={other} onChange={(e) => setOther(e.target.value)} maxLength={300} className={field} placeholder="Write the reason" aria-label="Other reason" />
            )}
          </fieldset>
        )}

        {fee && (
          <p className="mt-4 flex gap-2 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <Icon icon="mdi:alert-outline" width="16" className="shrink-0" aria-hidden="true" />
            <span>
              A cancellation fee of {pct(rates.cancel)} of the order value + {pct(rates.gst)} GST
              (<b>{inr(fee.total)}</b>) is taken from your next payout.
            </span>
          </p>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}

        <div className="mt-5 flex gap-3">
          <button type="button" onClick={onClose} disabled={busy} className="flex-1 rounded border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50">
            Go back
          </button>
          <button type="submit" disabled={busy} className={`inline-flex flex-1 items-center justify-center gap-2 rounded px-4 py-2.5 text-sm font-medium text-white disabled:opacity-60 ${kind === 'ship' ? 'bg-primary hover:bg-primary-dark' : 'bg-red-600 hover:bg-red-700'}`}>
            {busy && <Spinner size={14} className="text-white" />}
            {copy.action}
          </button>
        </div>
      </form>
    </div>
  );
}

export { LATE_FEE_RATE, CANCEL_FEE_RATE };
