'use client';

import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { getSession } from 'next-auth/react';
import axiosInstance from '../../utils/axios';
import { apiError } from '../../utils/apiError';
import { Spinner } from '../../components/ui/Loader';
import { Modal, btn, fmtDate } from '../inventory/_components/productUi';

async function call(method, path, { params, body } = {}) {
  const session = await getSession();
  const res = await axiosInstance.request({ method, url: path, params, data: body, headers: { Authorization: `Bearer ${session?.accessToken}` } });
  if (!res.data?.success) throw new Error(res.data?.message || 'Unexpected response from the server');
  return res.data;
}

function Stars({ value, size = 16 }) {
  return (
    <span className="inline-flex text-amber-500" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} icon={n <= value ? 'mdi:star' : 'mdi:star-outline'} width={size} aria-hidden="true" />
      ))}
    </span>
  );
}

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white px-4 py-3">
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-gray-900">{value}</p>
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

function AskDialog({ review, rules, onClose, onSent }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await call('post', `/v1/seller/reviews/${review.id}/removal-request`, { body: { note: note.trim() } });
      onSent(r.message);
    } catch (err) {
      setError(apiError(err, 'Could not send the request'));
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Ask the buyer to reconsider"
      subtitle={review.product_title}
      onClose={busy ? () => {} : onClose}
      size="max-w-lg"
      labelId="ask-title"
      footer={(
        <>
          <button type="button" className={btn.secondary} onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className={btn.primary} onClick={send} disabled={busy}>
            {busy && <Spinner size={14} />} Send through Oykloom
          </button>
        </>
      )}
    >
      <div className="space-y-3 text-sm text-gray-700">
        <div className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2">
          <Stars value={review.rating} size={14} />
          {review.title && <p className="mt-1 font-medium text-gray-900">{review.title}</p>}
          {review.body && <p className="mt-0.5 line-clamp-3 text-gray-600">{review.body}</p>}
        </div>
        <p>
          Oykloom emails {review.name} for you; you never see their email address. They don’t have to change anything.
        </p>
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-gray-600">
          <li>You can ask each buyer only once, and at most {rules.removal_per_product} times per product ({review.removal.left_for_product} left for this one).</li>
          <li>Don’t offer money, gifts or discounts for changing a review, and don’t add phone numbers, emails or links.</li>
          <li>To make it right (a replacement or refund), use the order’s return or Oykloom support.</li>
        </ul>
        <div>
          <label htmlFor="ask-note" className="mb-1 block text-xs font-medium text-gray-700">Your note to the buyer (optional)</label>
          <textarea
            id="ask-note"
            rows={4}
            maxLength={rules.note_max_chars}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Sorry about the torn bag. We have changed how we pack rice."
            className="block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
          <p className="mt-0.5 text-right text-xs text-gray-500">{note.length}/{rules.note_max_chars}</p>
        </div>
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </div>
    </Modal>
  );
}

export default function SellerReviewsPage() {
  const [filter, setFilter] = useState('all'); // all | negative | 1..5
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page };
      if (filter === 'negative') params.negative = '1';
      else if (filter !== 'all') params.rating = filter;
      const r = await call('get', '/v1/seller/reviews', { params });
      setData(r.data);
    } catch (err) {
      setError(apiError(err, 'Could not load reviews'));
    } finally {
      setLoading(false);
    }
  }, [filter, page]);

  useEffect(() => { load(); }, [load]);

  const s = data?.summary;
  const rules = data?.rules || { removal_per_product: 3, note_max_chars: 500, request_window_days: 60 };

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="mb-4">
        <h1 className="text-2xl font-semibold text-gray-800">Reviews</h1>
        <p className="mt-1 max-w-3xl text-sm text-gray-600">
          What buyers wrote about the products you delivered. Every review is a verified purchase and is checked by Oykloom
          before it goes live. Buyers’ contact details stay with Oykloom: to talk to a buyer, use the order’s complaint chat.
        </p>
      </div>

      {notice && (
        <div role="status" className="mb-4 flex items-start justify-between gap-3 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          <span>{notice}</span>
          <button type="button" aria-label="Dismiss" className="!p-0 opacity-70 hover:opacity-100" onClick={() => setNotice('')}>✕</button>
        </div>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Stat label="Average rating" value={s?.average ? <span className="flex items-center gap-2">{s.average.toFixed(1)} <Stars value={Math.round(s.average)} /></span> : '—'} />
        <Stat label="Published reviews" value={s ? s.count.toLocaleString('en-IN') : '—'} />
        <Stat label="1- and 2-star reviews" value={s ? s.negative.toLocaleString('en-IN') : '—'} hint="You can ask each buyer once to reconsider" />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Show">
        {[['all', 'All'], ['negative', '1–2 stars'], ['5', '5 ★'], ['4', '4 ★'], ['3', '3 ★']].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => { setFilter(key); setPage(1); }}
            className={`rounded-full border !px-3 !py-1 text-xs font-medium ${filter === key ? 'border-primary bg-primary text-white' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-gray-200 bg-white">
        {loading && !data ? (
          <div className="flex items-center gap-2 p-6 text-sm text-gray-500"><Spinner size={16} /> Loading reviews…</div>
        ) : error ? (
          <div className="p-6 text-sm text-red-700" role="alert">
            {error} <button type="button" className="ml-2 font-medium text-primary underline" onClick={load}>Try again</button>
          </div>
        ) : !data?.reviews?.length ? (
          <div className="p-8 text-center">
            <Icon icon="mdi:star-outline" width="32" className="mx-auto text-gray-300" aria-hidden="true" />
            <p className="mt-2 font-medium text-gray-800">No reviews here yet</p>
            <p className="mt-1 text-sm text-gray-500">
              After an order is delivered, open it in Orders and use “Ask for a review” (up to {rules.request_window_days} days after delivery).
            </p>
          </div>
        ) : (
          <ul className={`divide-y divide-gray-100 ${loading ? 'opacity-60' : ''}`}>
            {data.reviews.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-gray-500">{r.product_title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <Stars value={r.rating} />
                    {r.title && <span className="text-sm font-semibold text-gray-900">{r.title}</span>}
                  </div>
                  {r.body && <p className="mt-1 whitespace-pre-line text-sm text-gray-700">{r.body}</p>}
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                    <span>{r.name}</span>
                    <span aria-hidden="true">·</span>
                    <span>{fmtDate(r.published_at)}</span>
                    {r.verified_purchase && (
                      <span className="inline-flex items-center gap-0.5 font-medium text-primary"><Icon icon="mdi:check-decagram" width="13" aria-hidden="true" /> Verified purchase</span>
                    )}
                    {r.order_number && <><span aria-hidden="true">·</span><span>Order {r.order_number}</span></>}
                  </p>
                </div>
                <div className="shrink-0 sm:w-52 sm:text-right">
                  {r.removal.asked_at ? (
                    <p className="text-xs text-gray-500">You asked them to reconsider on {fmtDate(r.removal.asked_at)}</p>
                  ) : r.removal.can_ask ? (
                    <button type="button" className={`${btn.secondary} !text-xs`} onClick={() => setAsking(r)}>
                      <Icon icon="mdi:email-fast-outline" width="15" aria-hidden="true" /> Ask to reconsider
                    </button>
                  ) : r.rating <= 2 ? (
                    <p className="text-xs text-gray-500">{r.removal.reason}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {data?.pagination?.pages > 1 && (
        <div className="mt-3 flex items-center justify-end gap-2 text-sm">
          <button type="button" className={btn.secondary} disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>Previous</button>
          <span className="text-gray-600">Page {page} of {data.pagination.pages}</span>
          <button type="button" className={btn.secondary} disabled={page >= data.pagination.pages || loading} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}

      {asking && (
        <AskDialog
          review={asking}
          rules={rules}
          onClose={() => setAsking(null)}
          onSent={(message) => { setAsking(null); setNotice(message); load(); }}
        />
      )}
    </div>
  );
}
