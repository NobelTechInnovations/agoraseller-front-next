'use client';

import Link from 'next/link';
import { Icon } from '@iconify/react';
import PayoutList from '../_components/PayoutList';

export default function DuePaymentsPage() {
  return (
    <div className="p-4">
      <div className="flex items-center gap-2 mb-2">
        <Link href="/store-manage/payments" aria-label="Back to payments" className="text-blue-600 text-sm hover:text-blue-700">
          <Icon icon="solar:arrow-left-linear" className="cursor-pointer" width="24" height="24" />
        </Link>
        <h1 className="text-xl font-semibold">Outstanding payments</h1>
      </div>
      <p className="mb-6 text-sm text-gray-500">
        Payouts Oykloom still owes you: scheduled, being processed or failed.{' '}
        <Link href="/store-manage/payments/previous-payments" className="text-primary hover:underline">See paid payouts</Link>
      </p>
      <PayoutList status="due" />
    </div>
  );
}
