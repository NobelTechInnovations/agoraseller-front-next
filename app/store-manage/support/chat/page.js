'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import axiosInstance from '../../../utils/axios';

/*
 * Chat with Oykloom: the AI assistant answers first; "Talk to a person" sends the chat to the
 * Oykloom team (Admin ▸ Support chats), whose answers appear here. The chat is the ticket.
 */
const STARTERS = ['How do I add a product?', 'When is my payout?', 'A driver did not collect my order', 'How are fees worked out?'];
const time = (at) => new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const errorOf = (err, fallback) => err?.response?.data?.message || fallback;

export default function SupportChatPage() {
  const [chat, setChat] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const bottom = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await axiosInstance.get('/v1/seller/support/chat');
      setChat(res.data.chat);
    } catch (err) {
      setError(errorOf(err, 'Could not load the chat.'));
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  // With our team on it, their answers come in every few seconds.
  useEffect(() => {
    if (chat?.status !== 'waiting' && chat?.status !== 'agent') return undefined;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [chat?.status, load]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [chat?.messages?.length]);

  async function run(path, body) {
    setBusy(true);
    setError('');
    try {
      const res = await axiosInstance.post(`/v1/seller/support/chat${path}`, body || {});
      setChat(res.data.chat);
    } catch (err) {
      setError(errorOf(err, 'Could not send. Please try again.'));
    } finally {
      setBusy(false);
    }
  }
  const send = (t = text) => {
    if (!t.trim()) return;
    setText('');
    run('/messages', { text: t.trim() });
  };

  const status = !chat ? 'Ask anything about selling on Oykloom' : chat.status === 'bot' ? 'AI assistant' : chat.status === 'waiting' ? `Waiting for our team · ${chat.reference}` : chat.status === 'agent' ? `Oykloom team · ${chat.reference}` : 'Closed';
  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex-1">
          <Link href="/store-manage/support" className="text-sm text-gray-500 hover:text-gray-700">← Support</Link>
          <h3 className="text-2xl font-semibold text-gray-800">Chat with us</h3>
          <p className="text-sm text-gray-600">{status}</p>
        </div>
        {chat && chat.status !== 'closed' && (
          <button type="button" disabled={busy} onClick={() => run('/close')} className="text-sm text-gray-600 border border-gray-300 rounded-lg px-3 py-1.5 hover:bg-gray-50">End chat</button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm flex flex-col" style={{ minHeight: '60vh' }}>
        <div className="flex-1 overflow-auto p-4 space-y-3" style={{ maxHeight: '60vh' }}>
          {loaded && !chat && (
            <div className="text-center py-10">
              <p className="text-lg font-semibold text-gray-800">How can we help?</p>
              <p className="text-sm text-gray-600 mt-1">Our assistant answers straight away. For anything it can’t sort out, choose “Talk to a person” and the Oykloom team answers here.</p>
              <div className="flex flex-wrap justify-center gap-2 mt-4">
                {STARTERS.map((s) => (
                  <button key={s} type="button" disabled={busy} onClick={() => send(s)} className="text-sm border border-emerald-800 text-emerald-900 rounded-full px-3 py-1.5 hover:bg-emerald-50">{s}</button>
                ))}
              </div>
            </div>
          )}
          {(chat?.messages || []).map((m) => (m.from === 'system' ? (
            <p key={m.id} className="text-xs text-gray-500 text-center px-6">{m.text}</p>
          ) : (
            <div key={m.id} className={`flex ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-2xl px-4 py-2 ${m.from === 'user' ? 'bg-emerald-900 text-white' : 'bg-gray-50 border border-gray-200 text-gray-800'}`}>
                {m.from !== 'user' && <p className="text-[11px] text-gray-500">{m.from === 'bot' ? 'Assistant' : m.by || 'Oykloom team'}</p>}
                <p className="text-sm whitespace-pre-line">{m.text}</p>
                <p className={`text-[10px] mt-1 text-right ${m.from === 'user' ? 'text-emerald-100' : 'text-gray-400'}`}>{time(m.at)}</p>
              </div>
            </div>
          )))}
          {chat?.status === 'bot' && (
            <div className="flex justify-center">
              <button type="button" disabled={busy} onClick={() => run('/person')} className={`text-sm rounded-lg px-4 py-2 ${chat.suggestPerson ? 'bg-emerald-900 text-white' : 'border border-emerald-900 text-emerald-900'}`}>Talk to a person</button>
            </div>
          )}
          {error && <p className="text-sm text-red-600 text-center">{error}</p>}
          <div ref={bottom} />
        </div>
        <form className="flex gap-2 p-3 border-t border-gray-100" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <textarea
            rows={1}
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder={chat?.status === 'waiting' || chat?.status === 'agent' ? 'Write to our team' : 'Type your question'}
            className="flex-1 resize-none border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-emerald-800"
          />
          <button type="submit" disabled={busy || !text.trim()} className="bg-emerald-900 text-white rounded-lg px-4 text-sm disabled:opacity-50">Send</button>
        </form>
      </div>
    </div>
  );
}
