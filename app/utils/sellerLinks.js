/**
 * Add-product URL. The [sellerid] segment only travels along in the URL
 * (the API knows the seller from the login), so "me" stands in until the
 * session has loaded.
 */
export function addProductHref(session) {
  const id = session?.user?.id;
  let segment = 'me';
  if (id) {
    try { segment = btoa(String(id)); } catch { /* keep "me" */ }
  }
  return `/store-manage/inventory/${segment}/add`;
}

export default addProductHref;
