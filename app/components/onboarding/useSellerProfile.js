'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSession } from 'next-auth/react';
import axiosInstance, { setAuthToken } from '../../utils/axios';
import { apiError } from '../../utils/apiError';

/**
 * The signed-in seller's saved details, for the sign-up steps: they open
 * filled in, so a seller can stop halfway and come back, or correct what the
 * approval check asked for. Sends visitors without a login to sign in.
 */
export function useSellerProfile(path) {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    const session = await getSession();
    if (!session?.accessToken) {
      router.replace(`/seller/login?callbackUrl=${encodeURIComponent(path)}`);
      return;
    }
    setAuthToken(session.accessToken);
    try {
      const res = await axiosInstance.get('/v1/seller/accounts/profile');
      setProfile(res.data?.data || {});
    } catch (err) {
      setError(apiError(err, 'Could not load your details'));
    }
  }, [path, router]);

  useEffect(() => { load(); }, [load]);
  return { profile, error, reload: load };
}

/** Where each missing detail is filled in. */
export const STEP_LINKS = {
  personal: '/store-manage/profile?tab=personal',
  business: '/onboarding/business-details',
  bank: '/onboarding/bank-details',
  location: '/store-manage/profile?tab=delivery',
  profile: '/store-manage/profile', // asked by staff: could be any of them
};
