'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { STEP_LINKS, useSellerProfile } from '../../components/onboarding/useSellerProfile';
import { PageLoader } from '../../components/ui/Loader';
import Logo from '../../components/brand/Logo';

// The end of sign-up: what the automatic check decided, and what to do next.
const LOOK = {
  approved: { ring: 'bg-green-100 text-green-700', path: 'M5 13l4 4L19 7' },
  details: { ring: 'bg-amber-100 text-amber-700', path: 'M12 8v5m0 3h.01' },
  staff: { ring: 'bg-primary-light text-primary', path: 'M12 7v5l3 2' },
  checking: { ring: 'bg-primary-light text-primary', path: 'M12 7v5l3 2' },
  refused: { ring: 'bg-red-100 text-red-700', path: 'M7 7l10 10M17 7L7 17' },
};

export default function SignUpResultPage() {
  const router = useRouter();
  const { profile, error, reload } = useSellerProfile('/onboarding/thank-you');
  const [after, setAfter] = useState(null); // the connect page sign-up started from, if any
  const review = profile?.review;

  useEffect(() => { setAfter(sessionStorage.getItem('afterOnboarding')); }, []);

  // An answer that isn't there yet comes within a minute.
  useEffect(() => {
    if (review?.state !== 'checking') return undefined;
    const t = setTimeout(reload, 5000);
    return () => clearTimeout(t);
  }, [review, reload]);

  const goOn = () => {
    sessionStorage.removeItem('afterOnboarding');
    router.push(after || '/store-manage');
  };

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-sm text-red-700" role="alert">
        {error} <button type="button" onClick={reload} className="ml-2 font-medium underline">Try again</button>
      </div>
    );
  }
  if (!review) return <div className="flex min-h-screen items-center justify-center"><PageLoader label="Checking your details…" /></div>;

  const look = LOOK[review.state] || LOOK.checking;
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-6">
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="mb-6"><Logo className="h-8 w-auto" label="Seller" /></div>
        <span className={`mb-4 flex h-12 w-12 items-center justify-center rounded-full ${look.ring}`}>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={look.path} /></svg>
        </span>
        <h1 className="text-xl font-semibold text-gray-900">{review.title}</h1>
        <p className="mt-1.5 text-sm text-gray-600">{review.message}</p>

        {review.reasons?.length > 0 && (
          <ul className="mt-4 divide-y divide-gray-100 rounded-xl border border-gray-200">
            {review.reasons.map((r) => (
              <li key={r.code + r.text} className="flex items-start justify-between gap-4 px-4 py-3 text-sm text-gray-800">
                <span>{r.text}</span>
                <Link href={STEP_LINKS[r.step] || '/store-manage/profile'} className="shrink-0 font-medium text-primary underline">Open</Link>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={goOn} className="rounded-lg bg-primary !px-5 !py-2 text-sm font-medium text-white hover:bg-primary-dark">
            {after ? 'Continue' : 'Go to your dashboard'}
          </button>
          {!after && review.state !== 'refused' && (
            <Link href="/store-manage/inventory/listing" className="rounded-lg border border-gray-300 px-5 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50">See your products</Link>
          )}
        </div>
      </div>
    </div>
  );
}
