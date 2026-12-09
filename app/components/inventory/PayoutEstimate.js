'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@iconify/react';
import axiosInstance from '../../utils/axios';

export const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const pct = (r) => `${+(Number(r || 0) * 100).toFixed(2)}%`;

/**
 * What the seller receives for each price, from the server's fee maths
 * (POST /v1/seller/fees/estimate), so it always matches the payout.
 * Debounced; prices without a value give null.
 */
export function usePayoutEstimates({ prices, weightG, categoryId }) {
  const list = (prices || []).map((p) => Number(p) || 0);
  const weight = Number(weightG) > 0 ? Number(weightG) : 0;
  const key = JSON.stringify([list, weight, categoryId || null]);
  const [state, setState] = useState({ data: null, loading: false, error: null });

  useEffect(() => {
    if (!list.some((p) => p > 0)) {
      setState({ data: null, loading: false, error: null });
      return undefined;
    }
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    const t = setTimeout(async () => {
      try {
        const res = await axiosInstance.post('/v1/seller/fees/estimate', {
          prices: list,
          weight_g: weight,
          ...(categoryId ? { category_id: categoryId } : {}),
        });
        if (alive) setState({ data: res.data?.data || null, loading: false, error: null });
      } catch (err) {
        if (alive) setState({ data: null, loading: false, error: err?.response?.data?.error || 'Could not work out the fees right now.' });
      }
    }, 400);
    return () => { alive = false; clearTimeout(t); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return state;
}

function Row({ label, value, minus, strong, hint }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1.5 ${strong ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>
      <dt className="text-sm">
        {label}
        {hint && <span className="ml-1 text-xs font-normal text-gray-500">{hint}</span>}
      </dt>
      <dd className="text-sm tabular-nums">{minus ? `− ${inr(value)}` : inr(value)}</dd>
    </div>
  );
}

/**
 * The breakdown card: selling price → each fee → what reaches the bank.
 *   estimate: one entry of the estimate response; meta: { weight_g, weight_assumed }
 */
export function PayoutBreakdown({ estimate, meta, loading, error, showLink = true, className = '' }) {
  const weightText = meta?.weight_assumed ? 'counted as 500 g' : `${Number(meta?.weight_g || 0).toLocaleString('en-IN')} g`;
  return (
    <section aria-live="polite" className={`rounded-lg border border-green-200 bg-green-50/60 p-4 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
            <Icon icon="mdi:bank-transfer-in" width={18} className="text-green-700" aria-hidden="true" />
            You receive in your bank
          </h4>
          <p className="mt-0.5 text-xs text-gray-600">For one unit sold, after every Oykloom fee</p>
        </div>
        <p className="text-right">
          <span className="block text-2xl font-bold tabular-nums text-green-700">
            {estimate ? inr(estimate.you_receive) : '—'}
          </span>
          {loading && <span className="text-xs text-gray-500">Updating…</span>}
        </p>
      </div>

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {!estimate && !error && !loading && (
        <p className="mt-2 text-sm text-gray-600">Enter a selling price to see your fees and what you receive.</p>
      )}

      {estimate && (
        <>
          <dl className="mt-3 divide-y divide-green-100 border-t border-green-200">
            <Row label="Selling price" value={estimate.selling_price} />
            <Row label="Commission" hint={`(${pct(estimate.commission_rate)})`} value={estimate.commission} minus />
            <Row label="Platform fee" hint="(per unit)" value={estimate.platform_fee} minus />
            <Row label="Oykloom delivery" hint={`(${weightText})`} value={estimate.delivery_fee} minus />
            <Row label="GST on fees" hint={`(${pct(estimate.gst_rate)})`} value={estimate.gst} minus />
            <Row label="Total fees" value={estimate.total_fees} minus />
            <Row label="You receive" value={estimate.you_receive} strong />
          </dl>
          {meta?.weight_assumed && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-800">
              <Icon icon="mdi:scale" width={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              No weight entered, so delivery is counted for 500 g. Enter the packed weight for the exact fee.
            </p>
          )}
          <p className="mt-2 text-xs text-gray-600">
            Delivery is ₹49 up to 500 g, then ₹25 for each extra 500 g. Fees are fixed when the order is placed and taken from the payout once the order is delivered.
            {showLink && <> <Link href="/fees" className="font-medium text-primary underline" target="_blank">All fees and charges</Link></>}
          </p>
        </>
      )}
    </section>
  );
}

/** One line under a variation's price: what that price pays out. */
export function YouReceiveLine({ estimate }) {
  if (!estimate) return null;
  return (
    <p className="mt-1 text-xs text-gray-600">
      You receive <span className="font-semibold text-green-700">{inr(estimate.you_receive)}</span>
      <span className="text-gray-500"> · fees {inr(estimate.total_fees)}</span>
    </p>
  );
}
