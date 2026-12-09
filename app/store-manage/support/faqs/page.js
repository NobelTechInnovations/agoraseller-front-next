'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@iconify/react';
import SellerFaqs from '../../../components/SellerFaqs';

export default function SellerFaqsPage() {
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState('');

  // ?q=payout from the support page search, #faq-<id> from help links
  useEffect(() => {
    const url = new URL(window.location.href);
    setQuery(url.searchParams.get('q') || '');
    const id = url.hash.startsWith('#faq-') ? url.hash.slice(5) : '';
    setOpenId(id);
    if (id) setTimeout(() => document.getElementById(`faq-${id}`)?.scrollIntoView({ block: 'start' }), 50);
  }, []);

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="mb-6">
        <Link href="/store-manage/support" className="text-sm text-primary hover:underline">
          ← Support
        </Link>
        <h3 className="mt-2 text-2xl font-semibold text-gray-800">Frequently asked questions</h3>
        <p className="text-sm text-gray-600 mt-1">How selling on Oykloom works: delivery areas, orders, stock, payouts and ads.</p>
        <div className="relative mt-4">
          <Icon icon="solar:magnifer-linear" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" width="16" height="16" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search the answers, e.g. payout, stock, sponsored"
            aria-label="Search the FAQs"
            className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      <SellerFaqs query={query} openId={openId} />

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary-light px-5 py-4">
        <p className="text-sm text-gray-700">Didn’t find your answer?</p>
        <Link href="/store-manage/support/ticket" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark">
          Raise a ticket
        </Link>
      </div>
    </div>
  );
}
