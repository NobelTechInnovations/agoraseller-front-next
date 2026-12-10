import { signOut } from 'next-auth/react';

/**
 * The seller API's login token lasts 1 day, but the panel's own session lasts
 * 30 days. When the API says the token is no longer good, end the panel
 * session and send the seller to sign in again, then back to this page.
 */
// USER_NOT_FOUND: the account behind the token no longer exists, so signing in again is the only way on.
const LOGIN_GONE = new Set(['TOKEN_EXPIRED', 'TOKEN_INVALID', 'TOKEN_MALFORMED', 'INVALID_TOKEN', 'USER_NOT_FOUND']);

export function isLoginGone(err) {
  return err?.response?.status === 401 && LOGIN_GONE.has(err?.response?.data?.error);
}

/** A same-site path to come back to after signing in, or null. */
export function safeBackPath(value) {
  if (typeof value !== 'string' || !value) return null;
  let path = value;
  try {
    if (/^https?:\/\//i.test(value)) {
      const url = new URL(value);
      if (typeof window === 'undefined' || url.origin !== window.location.origin) return null;
      path = url.pathname + url.search;
    }
  } catch {
    return null;
  }
  return path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/seller/login') ? path : null;
}

let leaving = false;

export function endSession() {
  if (leaving || typeof window === 'undefined') return;
  leaving = true;
  try { localStorage.removeItem('sellerAuth'); } catch { /* private mode */ }
  const back = safeBackPath(window.location.pathname + window.location.search);
  const query = new URLSearchParams({ expired: '1' });
  if (back) query.set('callbackUrl', back);
  signOut({ callbackUrl: `/seller/login?${query}` });
}

/** Watch an axios instance: an expired login signs the seller out. */
export function watchLogin(instance) {
  instance.interceptors.response.use(
    (response) => response,
    (err) => {
      if (isLoginGone(err)) endSession();
      return Promise.reject(err);
    },
  );
}

export { tokenExpiry } from './jwtExpiry';
