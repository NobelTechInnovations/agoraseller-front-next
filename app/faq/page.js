'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '../components/Header';
import SellerFaqs from '../components/SellerFaqs';

/** Public seller FAQs (linked from the landing page footer). */
export default function PublicFaqPage() {
  const router = useRouter();
  return (
    <div className="min-h-screen bg-primary-faint">
      <Header onLoginClick={() => router.push('/seller/login')} />
      <main className="mx-auto max-w-4xl px-4 py-10">
        <h1 className="text-3xl font-bold text-gray-900">Seller FAQs</h1>
        <p className="mt-2 mb-8 text-gray-600">How selling on Oykloom works: delivery areas, orders and pickups.</p>
        <SellerFaqs />
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-5 py-4 shadow-sm">
          <p className="text-sm text-gray-700">Ready to start? Sign up with your phone number.</p>
          <Link href="/seller/login" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark">
            Register as a seller
          </Link>
        </div>
      </main>
    </div>
  );
}
