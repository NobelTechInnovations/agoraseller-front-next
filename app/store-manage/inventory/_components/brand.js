/*
 * The brand of a listing: a brand's name, or the tick "This product has no brand".
 * What a brand needs comes from GET /v1/seller/brands (seller-service, services/catalog/brandRules.js):
 * hint = { name, kind: 'open' | 'authorised' | 'undecided', needs_paper, permission, note }.
 */

const GENERIC = new Set(['', 'generic', 'generic product', 'unbranded', 'no brand']);
/** "Generic" is how older listings say that a product has no brand. */
export const isGeneric = (name) => GENERIC.has(String(name ?? '').trim().toLowerCase());

/** What a typed or stored brand says → { brand, noBrand }. */
export function asBrand(name) {
  const text = String(name ?? '').trim();
  return text && isGeneric(text) ? { brand: '', noBrand: true } : { brand: text, noBrand: false };
}

/** What a saved product says. One whose details were never saved says nothing yet. */
export function brandOf(details) {
  const said = asBrand(details.meta?.brand_details?.name || details.brand);
  return said.brand ? said : { brand: '', noBrand: said.noBrand || Boolean(details.no_brand && details.meta?.product_id) };
}

/**
 * What stops the save → {} or { brand } / { brandDoc }.
 * changed: false for a listing that keeps its brand. No hint (yet): the server decides.
 */
export function brandProblems({ brand, noBrand, hint, doc, changed = true }) {
  if (noBrand) return {};
  if (!brand) return { brand: 'Write the brand, or tick “This product has no brand”.' };
  if (changed && !doc && brandNote(hint)?.paper) return { brandDoc: `Upload the paper for “${hint.name}”.` };
  return {};
}

/** The line under the brand → { tone: 'ok' | 'wait' | 'ask', text, paper? }; paper: the seller uploads one. */
export function brandNote(hint) {
  if (!hint) return null;
  const { name, kind, needs_paper: needsPaper, permission, note } = hint;
  if (kind === 'open') return { tone: 'ok', text: `Any shop may sell ${name}. No paper needed.` };
  if (!needsPaper) return { tone: 'ok', text: `You may sell ${name}: our staff checked your paper.` };
  if (permission === 'waiting') return { tone: 'wait', text: `Our staff are checking your paper for ${name}. This product goes live after that.` };
  if (permission === 'refused') return { tone: 'ask', paper: true, text: `Our staff could not accept your paper for ${name}. ${note || ''} Please send another one.`.replace(/\s+/g, ' ') };
  return {
    tone: 'ask',
    paper: true,
    text: kind === 'undecided'
      ? `We don’t know the brand ${name} yet. Upload a paper that shows you may sell it: our staff check it, then this product goes live.`
      : `${name} may be sold only with the brand’s permission. Upload the paper: our staff check it, then this product goes live.`,
  };
}
