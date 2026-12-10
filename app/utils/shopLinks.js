/**
 * The shop (buyer website) runs on its own host and holds the policy pages.
 * NEXT_PUBLIC_SHOP_URL is baked in at build time (.env.production); without
 * it the links are left out and the text stays plain.
 */
export const SHOP_URL = (process.env.NEXT_PUBLIC_SHOP_URL || '').replace(/\/$/, '');

export const shopLink = (path) => (SHOP_URL ? `${SHOP_URL}${path}` : null);

export const SELLER_TERMS_URL = shopLink('/policies/seller-terms');
export const PRIVACY_URL = shopLink('/policies/privacy');
