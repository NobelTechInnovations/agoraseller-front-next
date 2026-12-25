import { getSession } from 'next-auth/react';
import axiosInstance from '../../utils/axios';

/** /v1/seller/shop/* for the signed-in shop. → data */
export const api = async (method, url, data) => {
  const session = await getSession();
  const res = await axiosInstance.request({ method, url: `/v1/seller/shop${url}`, data, headers: { Authorization: `Bearer ${session?.accessToken}` } });
  return res.data.data;
};
export const errText = (err) => err?.response?.data?.error || err?.response?.data?.message || 'Could not save. Try again.';
