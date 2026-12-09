import { getSession } from 'next-auth/react';
import axiosInstance from '../../../utils/axios';

async function headers() {
  const session = await getSession();
  return { Authorization: `Bearer ${session?.accessToken}` };
}

const BASE = '/v1/seller/ads';

/** Sponsored listings (seller-service /v1/seller/ads). Every call answers `data` or throws an axios error. */
export const adsApi = {
  /** Totals, daily series and every campaign with its numbers. days: 7 | 30 | 90 */
  async overview(days) {
    const res = await axiosInstance.get(`${BASE}/overview`, { headers: await headers(), params: { days } });
    return res.data.data;
  },
  /** One campaign, its products (with why any are not showing) and numbers. */
  async campaign(id, days) {
    const res = await axiosInstance.get(`${BASE}/campaigns/${id}`, { headers: await headers(), params: { days } });
    return res.data.data;
  },
  async create(body) {
    const res = await axiosInstance.post(`${BASE}/campaigns`, body, { headers: await headers() });
    return res.data;
  },
  async update(id, body) {
    const res = await axiosInstance.patch(`${BASE}/campaigns/${id}`, body, { headers: await headers() });
    return res.data;
  },
  /** status: active | paused | ended (ending is final) */
  async setStatus(id, status) {
    const res = await axiosInstance.patch(`${BASE}/campaigns/${id}/status`, { status }, { headers: await headers() });
    return res.data;
  },
  /** What other sellers bid in the same categories. */
  async suggestCpc(productIds) {
    const res = await axiosInstance.get(`${BASE}/suggest-cpc`, { headers: await headers(), params: { product_ids: productIds.join(',') } });
    return res.data.data;
  },
};

export default adsApi;
