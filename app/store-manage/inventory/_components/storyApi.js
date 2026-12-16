import { getSession } from 'next-auth/react';
import axiosInstance from '../../../utils/axios';

async function headers() {
  const session = await getSession();
  return { Authorization: `Bearer ${session?.accessToken}` };
}

const url = (productId) => `/v1/seller/product/${encodeURIComponent(productId)}/story`;

/**
 * The Product story of one product (seller-service). seller-service cleans
 * the HTML on preview and save, so the preview is exactly what buyers see.
 */
export const storyApi = {
  /** { product_id, title, html, updated_at, rules: { max_chars, max_text_chars, max_images, classes } } */
  async get(productId) {
    const res = await axiosInstance.get(url(productId), { headers: await headers() });
    return res.data.data;
  },
  /** { html, removed: [what was taken out], images, text_chars }; nothing is saved. */
  async preview(productId, html) {
    const res = await axiosInstance.post(`${url(productId)}/preview`, { html }, { headers: await headers() });
    return res.data.data;
  },
  /** { message, data: { html, updated_at, removed, images, text_chars } }; '' removes the story. */
  async save(productId, html) {
    const res = await axiosInstance.put(url(productId), { html }, { headers: await headers() });
    return res.data;
  },
};

export default storyApi;
