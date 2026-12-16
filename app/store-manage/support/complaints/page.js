'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Icon } from '@iconify/react';
import { getSession } from 'next-auth/react';
import axiosInstance from '../../../utils/axios';
import { apiError } from '../../../utils/apiError';
import { PageLoader, Spinner } from '../../../components/ui/Loader';
import { btn, fmtDate } from '../../inventory/_components/productUi';

// Support ▸ Buyer complaints: complaints buyers filed about your orders. This
// chat is the only way you and a buyer talk: Oykloom reads it too and decides
// the complaint. You never get the buyer's phone or email, and messages with
// phone numbers, emails or links are not sent.
async function call(method, path, { params, body } = {}) {
  const session = await getSession();
  const res = await axiosInstance.request({ method, url: path, params, data: body, headers: { Authorization: `Bearer ${session?.accessToken}` } });
  if (!res.data?.success) throw new Error(res.data?.message || 'Unexpected response from the server');
  return res.data;
}

const STATUS_TONE = {
  open: 'bg-amber-50 text-amber-800',
  acknowledged: 'bg-blue-50 text-blue-800',
  in_progress: 'bg-blue-50 text-blue-800',
  resolved: 'bg-green-50 text-green-800',
  closed: 'bg-gray-100 text-gray-700',
};

function Thread({ reference, onChanged }) {
  const [c, setC] = useState(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState('');
  const end = useRef(null);

  useEffect(() => {
    let alive = true;
    setC(null);
    setError('');
    setText('');
    setSendError('');
    call('get', `/v1/seller/complaints/${reference}`)
      .then((r) => alive && setC(r.data.complaint))
      .catch((err) => alive && setError(apiError(err, 'Could not load the complaint')));
    return () => { alive = false; };
  }, [reference]);

  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [c?.messages?.length]);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setSendError('');
    try {
      const r = await call('post', `/v1/seller/complaints/${reference}/messages`, { body: { text: text.trim() } });
      setC(r.data.complaint);
      setText('');
      onChanged?.();
    } catch (err) {
      setSendError(apiError(err, 'Could not send the message'));
    } finally {
      setBusy(false);
    }
  };

  if (error) return <p role="alert" className="p-6 text-sm text-red-700">{error}</p>;
  if (!c) return <PageLoader label="Loading the conversation…" className="!py-10" />;

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-gray-200 px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-gray-500">{c.reference}</span>
          <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_TONE[c.status] || STATUS_TONE.closed}`}>{c.status_label}</span>
        </div>
        <h2 className="mt-1 text-base font-semibold text-gray-900">{c.subject}</h2>
        <p className="text-xs text-gray-500">
          {c.category_label}{c.order_number ? ` · order ${c.order_number}` : ''} · {c.buyer_name} · filed {fmtDate(c.filed_at, true)}
        </p>
        {c.resolution && <p className="mt-2 rounded-md bg-green-50 px-3 py-2 text-sm text-green-900">Oykloom’s decision: {c.resolution}</p>}
      </div>

      <ol className="flex-1 space-y-3 overflow-y-auto bg-gray-50 px-5 py-4" aria-label="Messages">
        {c.messages.map((m, i) => (
          <li key={i} className={`flex ${m.from === 'seller' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm shadow-sm ${m.from === 'seller' ? 'bg-primary text-white' : m.from === 'oykloom' ? 'border border-blue-100 bg-blue-50 text-gray-900' : 'border border-gray-200 bg-white text-gray-900'}`}>
              <p className={`mb-0.5 text-[11px] font-medium ${m.from === 'seller' ? 'text-white/80' : 'text-gray-500'}`}>
                {m.from === 'seller' ? `You (${m.by_name || 'your shop'})` : m.from === 'oykloom' ? 'Oykloom support' : c.buyer_name} · {fmtDate(m.at, true)}
              </p>
              <p className="whitespace-pre-wrap break-words">{m.text}</p>
            </div>
          </li>
        ))}
        <li ref={end} aria-hidden="true" />
      </ol>

      {c.can_reply ? (
        <form onSubmit={send} className="border-t border-gray-200 bg-white px-5 py-3">
          <label htmlFor="complaint-reply" className="sr-only">Your reply</label>
          <textarea
            id="complaint-reply"
            rows={3}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Reply to the buyer. Oykloom support reads this chat too."
            className="w-full resize-y rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-gray-500">No phone numbers, emails or links: buyers and sellers talk only here.</p>
            <button type="submit" disabled={busy || !text.trim()} className={btn.primary}>
              {busy ? <Spinner size={14} /> : <Icon icon="mdi:send" width="16" aria-hidden="true" />} Send
            </button>
          </div>
          {sendError && <p role="alert" className="mt-2 text-xs text-red-700">{sendError}</p>}
        </form>
      ) : (
        <p className="border-t border-gray-200 bg-white px-5 py-3 text-xs text-gray-500">This complaint is closed.</p>
      )}
    </div>
  );
}

// useSearchParams (?ref=) needs a Suspense boundary when the page is prerendered.
export default function BuyerComplaintsPage() {
  return (
    <Suspense fallback={<PageLoader label="Loading complaints…" />}>
      <BuyerComplaints />
    </Suspense>
  );
}

function BuyerComplaints() {
  const params = useSearchParams();
  const [status, setStatus] = useState('active');
  const [rows, setRows] = useState(null);
  const [waiting, setWaiting] = useState(0);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(params.get('ref') || null);

  const load = useCallback(async () => {
    try {
      const r = await call('get', '/v1/seller/complaints', { params: { status } });
      setRows(r.data.complaints);
      setWaiting(r.data.waiting);
      setError('');
    } catch (err) {
      setError(apiError(err, 'Could not load complaints'));
      setRows([]);
    }
  }, [status]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="mx-auto max-w-7xl p-6">
      <nav className="mb-2 text-xs text-gray-500" aria-label="Breadcrumb">
        <Link href="/store-manage/support" className="hover:underline">Support</Link> <span aria-hidden="true">›</span> Buyer complaints
      </nav>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800">Buyer complaints</h1>
          <p className="mt-1 max-w-3xl text-sm text-gray-600">
            Complaints buyers filed about your orders. Reply here: it is the only way you and a buyer talk. Oykloom support reads every
            message and decides the complaint. You never see the buyer’s phone or email.
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-gray-200 bg-white p-1" role="group" aria-label="Show">
          {[['active', 'Open'], ['all', 'All']].map(([key, label]) => (
            <button key={key} type="button" aria-pressed={status === key} onClick={() => setStatus(key)}
              className={`rounded-md !px-3 !py-1 text-sm ${status === key ? 'bg-primary text-white' : 'text-gray-700 hover:bg-gray-50'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="grid min-h-[520px] grid-cols-1 overflow-hidden rounded-xl border border-gray-200 bg-white md:grid-cols-[320px_1fr]">
        <div className="border-b border-gray-200 md:border-b-0 md:border-r">
          <p className="border-b border-gray-100 px-4 py-2 text-xs text-gray-500">{waiting ? `${waiting} waiting for your reply` : 'Nothing waiting for you'}</p>
          {!rows ? <PageLoader label="Loading…" className="!py-10" /> : rows.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-gray-500">No complaints here. 🎉</p>
          ) : (
            <ul className="max-h-[600px] overflow-y-auto">
              {rows.map((c) => (
                <li key={c.reference}>
                  <button type="button" onClick={() => setOpen(c.reference)} aria-current={open === c.reference}
                    className={`w-full border-b border-gray-100 px-4 py-3 text-left hover:bg-gray-50 ${open === c.reference ? 'bg-primary/5' : ''}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-gray-900">{c.subject}</span>
                      {c.waiting_for_you && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" title="Waiting for your reply" />}
                    </div>
                    <p className="mt-0.5 text-xs text-gray-500">{c.order_number || c.reference} · {c.buyer_name} · {c.status_label}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-h-[520px]">
          {open ? <Thread reference={open} onChanged={load} /> : (
            <div className="flex h-full flex-col items-center justify-center p-10 text-center text-sm text-gray-500">
              <Icon icon="mdi:message-text-outline" width="36" className="mb-2 text-gray-300" aria-hidden="true" />
              Pick a complaint to read it and reply.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
