/**
 * The first readable message in an axios error. The APIs answer with
 * { error: '…' } or { message: '…' } (and sometimes error is an object).
 */
export function apiError(err, fallback = 'Something went wrong') {
  const d = err?.response?.data;
  for (const v of [d?.error, d?.message, d?.error?.message, err?.message]) {
    if (typeof v === 'string' && v.trim()) return v;
  }
  return fallback;
}

export default apiError;
