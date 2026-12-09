/** Seconds-since-epoch expiry inside a JWT, or null. No imports, so middleware can use it. */
export function tokenExpiry(token) {
  try {
    const part = String(token).split('.')[1];
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof json.exp === 'number' ? json.exp : null;
  } catch {
    return null;
  }
}
