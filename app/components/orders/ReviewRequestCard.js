'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { getSession } from 'next-auth/react';
import axiosInstance from '../../utils/axios';
import { apiError } from '../../utils/apiError';
import { Spinner } from '../ui/Loader';

const RECEIVED = ['delivered', 'return_rejected'];
const day = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');

async function call(method, url, { params, body } = {}) {
  const session = await getSession();
  const res = await axiosInstance.request({ method, url, params, data: body, headers: { Authorization: `Bearer ${session?.accessToken}` } });
  if (!res.data?.success) throw new Error(res.data?.message || 'Unexpected response from the server');
  return res.data;
}

/**
 * Order drawer ▸ Reviews: after delivery the seller can ask Oykloom to email
 * the buyer for a review of each item, once, within 60 days. The buyer's
 * address never reaches the seller.
 */
export default function ReviewRequestCard({ order }) {
  const delivered = RECEIVED.includes(order?.status);
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState(null); // { tone, text }

  useEffect(() => {
    if (!delivered || !order?._id) return undefined;
    let alive = true;
    setItems(null);
    setMessage(null);
    call('get', '/v1/seller/reviews/requests', { params: { order_id: order._id } })
      .then((r) => alive && setItems(r.data.items || []))
      .catch((err) => alive && setMessage({ tone: 'error', text: apiError(err, 'Could not load review requests') }));
    return () => { alive = false; };
  }, [delivered, order?._id]);

  if (!delivered) return null;

  const ask = async (item) => {
    setBusy(item.item_id);
    setMessage(null);
    try {
      const r = await call('post', '/v1/seller/reviews/requests', { body: { order_id: order._id, item_id: item.item_id } });
      setItems((list) => list.map((i) => (i.item_id === item.item_id ? { ...i, can_ask: false, asked_at: r.data.sent_at, reason: 'You have already asked for a review of this item' } : i)));
      setMessage({ tone: 'ok', text: r.message });
    } catch (err) {
      setMessage({ tone: 'error', text: apiError(err, 'Could not send the request') });
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="px-6 py-4">
      <h3 className="mb-1 text-xs font-medium text-gray-500">REVIEWS</h3>
      <p className="mb-3 text-xs text-gray-500">Oykloom can email the buyer once per item to ask for a review; you never see their email address.</p>
      {!items && !message && <p className="flex items-center gap-2 text-xs text-gray-500"><Spinner size={12} /> Checking…</p>}
      {items?.length > 0 && (
        <ul className="space-y-2">
          {items.map((i) => (
            <li key={i.item_id} className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate text-sm text-gray-800" title={i.title}>{i.title}</span>
              {i.can_ask ? (
                <button type="button" onClick={() => ask(i)} disabled={!!busy}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-gray-300 bg-white !px-2.5 !py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60">
                  {busy === i.item_id ? <Spinner size={12} /> : <Icon icon="mdi:star-plus-outline" width="14" aria-hidden="true" />}
                  Ask for a review
                </button>
              ) : (
                <span className="shrink-0 text-right text-xs text-gray-500">{i.asked_at ? `Asked on ${day(i.asked_at)}` : i.reason}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={`mt-2 text-xs ${message.tone === 'error' ? 'text-red-700' : 'text-green-700'}`}>{message.text}</p>
      )}
    </div>
  );
}
