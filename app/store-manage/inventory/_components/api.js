import { getSession } from 'next-auth/react';
import axiosInstance from '../../../utils/axios';

async function headers() {
  const session = await getSession();
  return { Authorization: `Bearer ${session?.accessToken}` };
}

const BASE = '/v1/seller/product';

/** The seller product API (seller-service). Every call answers `data` or throws an axios error. */
export const productApi = {
  async list(params) {
    const res = await axiosInstance.get(BASE, { headers: await headers(), params });
    return res.data.data;
  },
  /** One row per simple product or variant, with stock summary (Inventory menu). */
  async inventory(params) {
    const res = await axiosInstance.get(`${BASE}/inventory`, { headers: await headers(), params });
    return res.data.data;
  },
  /** Title, photos, category path and the attributes that category allows. */
  async get(productId) {
    const res = await axiosInstance.get(`${BASE}/${productId}`, { headers: await headers() });
    return res.data.data.product;
  },
  /** Everything: meta, price, variants, images, descriptions, category path. */
  async details(productId) {
    const res = await axiosInstance.get(`${BASE}/${productId}/details`, { headers: await headers() });
    return res.data.data.product;
  },
  async saveBasics(productId, body) {
    const res = await axiosInstance.put(`${BASE}/${productId}`, body, { headers: await headers() });
    return res.data;
  },
  async saveDetails(productId, body) {
    const res = await axiosInstance.post(`${BASE}/${productId}/details`, body, { headers: await headers() });
    return res.data;
  },
  /** Price and stock only; the product keeps its status. */
  async updateInventory(productId, body) {
    const res = await axiosInstance.patch(`${BASE}/${productId}/inventory`, body, { headers: await headers() });
    return res.data;
  },
  async setStatus(productId, status) {
    const res = await axiosInstance.patch(`${BASE}/${productId}/status`, { status }, { headers: await headers() });
    return res.data;
  },
  async remove(productId) {
    const res = await axiosInstance.delete(`${BASE}/${productId}`, { headers: await headers() });
    return res.data;
  },
  /** Brands that start like the text, and what this whole text means for the seller: { brands, exact } (brand.js). */
  async brands(q) {
    const res = await axiosInstance.get('/v1/seller/brands', { headers: await headers(), params: { q } });
    return res.data.data;
  },
  /** Is "Write with AI" switched on for Oykloom? */
  async aiStatus() {
    const res = await axiosInstance.get(`${BASE}/ai`, { headers: await headers() });
    return Boolean(res.data.data?.available);
  },
  /**
   * Title, description, search title and description, keywords and category
   * details, written from what the seller typed: { title, description, html_description, brand, category_id, attributes }.
   */
  async aiWrite(body) {
    const res = await axiosInstance.post(`${BASE}/ai/write`, body, { headers: await headers(), timeout: 90000 });
    return res.data.data.suggestion;
  },
  /** The category for a new product from its photos and name: { category, others, photos_used }. */
  async aiCategory(body) {
    const res = await axiosInstance.post(`${BASE}/ai/category`, body, { headers: await headers(), timeout: 60000 });
    return res.data.data;
  },
};

export default productApi;
