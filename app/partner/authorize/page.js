'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { getSession, signOut } from 'next-auth/react';
import axiosInstance from '../../utils/axios';
import { apiError } from '../../utils/apiError';
import Logo from '../../components/brand/Logo';

/**
 * A partner app (Oyklane) asks to connect to this seller account (OAuth consent).
 * The seller is signed in first (middleware); a new seller onboards first and
 * comes back here. Allow → back to the app with a one-time code.
 */
function back(redirectUri, params) {
  const url = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
  window.location.assign(url.toString());
}

function Consent() {
  const q = useSearchParams();
  const clientId = q.get('client_id') || '';
  const redirectUri = q.get('redirect_uri') || '';
  const state = q.get('state') || '';
  const storeName = (q.get('store_name') || '').slice(0, 80);
  const [client, setClient] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState('');

  const auth = async () => {
    const session = await getSession();
    setPhone(session?.user?.phone || '');
    return session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {};
  };

  useEffect(() => {
    (async () => {
      try {
        const headers = await auth();
        const res = await axiosInstance.get('/v1/seller/partner/client', { params: { client_id: clientId, redirect_uri: redirectUri }, headers });
        setClient(res.data?.data || null);
      } catch (err) {
        setError(apiError(err, 'This connect link isn’t valid.'));
      }
    })();
  }, [clientId, redirectUri]);

  const allow = async () => {
    setBusy(true);
    setError('');
    try {
      const headers = await auth();
      const res = await axiosInstance.post('/v1/seller/partner/authorize', {
        client_id: clientId,
        redirect_uri: redirectUri,
        code_challenge: q.get('code_challenge'),
        code_challenge_method: q.get('code_challenge_method'),
      }, { headers });
      back(redirectUri, { code: res.data?.data?.code, state });
    } catch (err) {
      setError(apiError(err, 'Couldn’t connect. Please try again.'));
      setBusy(false);
    }
  };

  const cancel = () => back(redirectUri, { error: 'access_denied', state });

  const switchAccount = () => {
    const here = `${window.location.pathname}${window.location.search}`;
    signOut({ callbackUrl: `/seller/login?callbackUrl=${encodeURIComponent(here)}` });
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-start justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6"><Logo className="h-10 w-auto" label="Seller" /></div>
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          {!client && !error && <p className="text-sm text-gray-600">Loading…</p>}
          {error && !client && (
            <>
              <h1 className="text-lg font-semibold text-gray-900">Can’t connect</h1>
              <p className="mt-2 text-sm text-red-700">{error}</p>
              <p className="mt-2 text-sm text-gray-600">Go back to the app and press Connect again.</p>
            </>
          )}
          {client && (
            <>
              <h1 className="text-lg font-semibold text-gray-900">Connect {client.name} to your Oykloom seller account</h1>
              {storeName && <p className="mt-1 text-sm text-gray-600">Store: {storeName}</p>}
              <p className="mt-4 text-sm text-gray-800">{client.name} will be able to:</p>
              <ul className="mt-2 list-disc pl-5 text-sm text-gray-800 space-y-1">
                {client.scopes.map((s) => <li key={s}>{s}</li>)}
              </ul>
              <p className="mt-4 text-sm text-gray-600">
                You still accept, pack and ship these orders here on Oykloom. You can disconnect at any time in Profile ▸ Connected apps.
              </p>
              {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
              <div className="mt-6 flex gap-3">
                <button type="button" onClick={allow} disabled={busy} className="rounded bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-60">
                  {busy ? 'Connecting…' : 'Allow'}
                </button>
                <button type="button" onClick={cancel} disabled={busy} className="rounded border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50">
                  Cancel
                </button>
              </div>
              <p className="mt-6 border-t border-gray-100 pt-3 text-xs text-gray-500">
                Signed in{phone ? ` as ${phone}` : ''}.{' '}
                <button type="button" onClick={switchAccount} className="text-primary hover:underline">Use another account</button>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PartnerAuthorizePage() {
  return (
    <Suspense fallback={null}>
      <Consent />
    </Suspense>
  );
}
