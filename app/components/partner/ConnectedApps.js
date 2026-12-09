'use client';

import { useCallback, useEffect, useState } from 'react';
import { getSession } from 'next-auth/react';
import axiosInstance from '../../utils/axios';
import { apiError } from '../../utils/apiError';

/** Profile ▸ Connected apps: apps that manage this seller's products (e.g. Oyklane), and Disconnect. */
export default function ConnectedApps() {
  const [links, setLinks] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const headers = async () => {
    const s = await getSession();
    return s?.accessToken ? { Authorization: `Bearer ${s.accessToken}` } : {};
  };

  const load = useCallback(async () => {
    try {
      const res = await axiosInstance.get('/v1/seller/partner/links', { headers: await headers() });
      setLinks(res.data?.data?.links || []);
      setError('');
    } catch (err) {
      setError(apiError(err, 'Couldn’t load connected apps'));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const disconnect = async (link) => {
    if (!window.confirm(`Disconnect ${link.name}? It stops updating your products and stops getting your orders. Products it listed stay as they are.`)) return;
    setBusy(link.id);
    try {
      await axiosInstance.delete(`/v1/seller/partner/links/${link.id}`, { headers: await headers() });
      await load();
    } catch (err) {
      setError(apiError(err, 'Couldn’t disconnect'));
    } finally {
      setBusy('');
    }
  };

  return (
    <div>
      <h3 className="text-lg font-medium text-gray-900">Connected apps</h3>
      <p className="mt-1 mb-4 text-sm text-gray-600">Apps you allowed to list your products and see your orders. You still accept, pack and ship orders here.</p>
      {error && <p className="mb-3 text-sm text-red-700">{error}</p>}
      {links === null && !error && <p className="text-sm text-gray-500">Loading…</p>}
      {links && !links.length && <p className="text-sm text-gray-500">No apps connected.</p>}
      {links && links.length > 0 && (
        <ul className="divide-y divide-gray-200 rounded border border-gray-200">
          {links.map((l) => (
            <li key={l.id} className="flex items-center justify-between px-4 py-3">
              <div>
                <p className="text-sm font-medium text-gray-900">{l.name}</p>
                <p className="text-xs text-gray-500">Connected {new Date(l.connected_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
              </div>
              <button type="button" disabled={busy === l.id} onClick={() => disconnect(l)} className="rounded border border-red-300 px-3 py-1 text-sm text-red-700 hover:bg-red-50 disabled:opacity-60">
                {busy === l.id ? 'Disconnecting…' : 'Disconnect'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
