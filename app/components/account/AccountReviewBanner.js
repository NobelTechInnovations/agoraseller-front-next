'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { getSession } from 'next-auth/react';
import axiosInstance from '../../utils/axios';
import { STEP_LINKS } from '../onboarding/useSellerProfile';

const TONE = {
  details: 'border-amber-300 bg-amber-50 text-amber-950',
  staff: 'border-gray-200 bg-white text-gray-800',
  checking: 'border-gray-200 bg-white text-gray-800',
  refused: 'border-red-200 bg-red-50 text-red-800',
};

/**
 * Above every seller page until the account is approved: what is missing, or
 * that Oykloom is looking. Checks again when the seller comes back to the tab
 * or opens another page, and says so once the account is approved.
 */
export default function AccountReviewBanner() {
  const pathname = usePathname();
  const [review, setReview] = useState(null);
  const [wasWaiting, setWasWaiting] = useState(false);

  const load = useCallback(async () => {
    try {
      const session = await getSession();
      if (!session?.accessToken) return;
      const res = await axiosInstance.get('/v1/seller/accounts/review', { headers: { Authorization: `Bearer ${session.accessToken}` } });
      const next = res.data?.data?.review || null;
      setReview(next);
      if (next && next.state !== 'approved') setWasWaiting(true);
    } catch { /* the page itself shows connection problems */ }
  }, []);

  // Approved accounts ask once; waiting ones again on every page.
  const settled = review?.state === 'approved';
  useEffect(() => { if (!settled) load(); }, [pathname, settled, load]);
  useEffect(() => {
    if (!review || settled) return undefined;
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [review, settled, load]);

  if (!review || (settled && !wasWaiting)) return null;
  if (settled) {
    return (
      <div className="mx-6 mt-4 flex items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900" role="status">
        <span><b>Your account is approved.</b> You can sell on Oykloom now.</span>
        <button type="button" onClick={() => setWasWaiting(false)} className="!p-0 text-green-800 hover:text-green-950" aria-label="Close">✕</button>
      </div>
    );
  }

  return (
    <section className={`mx-6 mt-4 rounded-xl border px-4 py-3 ${TONE[review.state] || TONE.checking}`} aria-label="Your seller account">
      <p className="text-sm font-semibold">{review.title}</p>
      <p className="mt-0.5 text-sm opacity-90">{review.message}</p>
      {review.reasons?.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {review.reasons.map((r) => (
            <li key={r.code + r.text} className="flex items-start gap-2 text-sm">
              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
              <span>{r.text} <Link href={STEP_LINKS[r.step] || '/store-manage/profile'} className="whitespace-nowrap font-medium text-primary underline">{r.step === 'profile' ? 'Open your profile' : 'Add it'}</Link></span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
