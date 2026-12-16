import { createElement, Fragment } from 'react';

// Copy of web/buyer-website/app/shared/components/SafeHtml.js, so the seller's preview
// matches the product page exactly. Change both together (only the link colour differs).

/*
 * The seller's own HTML ("From the seller" and the Product story on the
 * product page), rebuilt from an allow-list instead of being handed to the browser:
 *  - layout and formatting tags only; script, style, iframe, svg, media and
 *    form fields are dropped, most of them with their content;
 *  - no style, id, event or data attributes. A few class names map to fixed
 *    layouts (cols-2, cols-3, center, note, story-*); any other class is ignored;
 *  - images must be https and load lazily without a referrer; links may be
 *    http(s), mailto or a path on this site, and external ones open in a new
 *    tab with rel="nofollow noopener noreferrer ugc";
 *  - text is escaped by React.
 * The seller panel stores what the seller typed: this is where it is made safe.
 */

const TAGS = new Set([
  'h2', 'h3', 'h4', 'h5', 'p', 'br', 'hr', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 's', 'small', 'sub', 'sup', 'mark',
  'blockquote', 'figure', 'figcaption', 'img', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  'div', 'section', 'span', 'a',
]);
const DROP_WITH_CONTENT = new Set(['script', 'style', 'noscript', 'template', 'iframe', 'object', 'svg', 'math', 'select', 'textarea', 'video', 'audio', 'canvas', 'head', 'title']);
const VOID = new Set(['br', 'hr', 'img']);
const BLOCK = new Set(['p', 'div', 'section', 'h2', 'h3', 'h4', 'h5', 'ul', 'ol', 'table', 'figure', 'blockquote', 'hr']);
const HEADINGS = new Set(['h2', 'h3', 'h4', 'h5']);
const TABLE_PARTS = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr']);

// Element look: Tailwind classes per tag, since the site has no typography plugin.
const TAG_CLASS = {
  h2: 'mt-8 mb-3 text-xl font-bold text-gray-900 first:mt-0',
  h3: 'mt-6 mb-2 text-lg font-semibold text-gray-900 first:mt-0',
  h4: 'mt-4 mb-1.5 text-base font-semibold text-gray-900 first:mt-0',
  h5: 'mt-4 mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 first:mt-0',
  p: 'my-3 first:mt-0 last:mb-0',
  ul: 'my-3 list-disc space-y-1 pl-5',
  ol: 'my-3 list-decimal space-y-1 pl-5',
  strong: 'font-semibold text-gray-900',
  b: 'font-semibold text-gray-900',
  small: 'text-xs text-gray-500',
  mark: 'rounded bg-yellow-100 px-0.5',
  blockquote: 'my-4 border-l-4 border-gray-300 pl-4 italic text-gray-600',
  figure: 'my-4 first:mt-0',
  figcaption: 'mt-2 text-xs text-gray-500',
  img: 'h-auto max-w-full rounded-lg',
  table: 'w-full border-collapse text-sm',
  caption: 'mt-2 caption-bottom text-left text-xs text-gray-500',
  th: 'border border-gray-200 bg-gray-50 px-3 py-2 text-left font-semibold text-gray-900',
  td: 'border border-gray-200 px-3 py-2 align-top',
  a: 'font-medium text-blue-700 underline underline-offset-2 hover:no-underline',
  hr: 'my-6 border-gray-200',
};
// The only class names a seller can use (the Product story editor adds the story-* ones;
// seller-service's services/catalog/productStory.js allows exactly these).
const LAYOUT_CLASS = {
  'cols-2': 'my-4 grid gap-4 sm:grid-cols-2 sm:items-center',
  'cols-3': 'my-4 grid gap-3 sm:grid-cols-3 [&>*]:rounded-lg [&>*]:border [&>*]:border-gray-200 [&>*]:bg-gray-50/60 [&>*]:p-4',
  center: 'text-center',
  note: 'my-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900',
  'story-banner': 'my-4 overflow-hidden rounded-xl first:mt-0 [&_img]:w-full [&_img]:rounded-none [&_img]:object-cover',
  'story-split': 'my-6 grid items-center gap-5 first:mt-0 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]',
  'story-caption': 'mt-1.5 text-center text-xs text-gray-500',
};

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  const key = e.toLowerCase();
  if (ENTITIES[key]) return ENTITIES[key];
  const n = key.startsWith('#x') ? parseInt(key.slice(2), 16) : key.startsWith('#') ? parseInt(key.slice(1), 10) : NaN;
  return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
});

const BASE = 'https://site.invalid';
function safeHref(raw) {
  try {
    const u = new URL(decode(raw).trim(), BASE);
    if (u.origin === BASE) return { href: `${u.pathname}${u.search}${u.hash}`, external: false };
    if (u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:') return { href: u.href, external: true };
  } catch { /* not a URL */ }
  return null;
}
// Local test servers serve photos over http: allowed only in a development build.
const DEV_HOSTS = new Set(['localhost', '127.0.0.1']);
function safeImageSrc(raw) {
  try {
    const u = new URL(decode(raw).trim());
    if (u.protocol === 'https:') return u.href;
    return u.protocol === 'http:' && process.env.NODE_ENV !== 'production' && DEV_HOSTS.has(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}
const int = (v, max) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n >= 1 && n <= max ? n : undefined;
};

function attributes(tag, raw) {
  const a = {};
  for (const m of raw.matchAll(/([a-zA-Z][\w:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
    a[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  const props = {};
  const layout = String(a.class || '').split(/\s+/).map((c) => LAYOUT_CLASS[c]).filter(Boolean);
  const className = [TAG_CLASS[tag], ...layout].filter(Boolean).join(' ');
  if (className) props.className = className;

  if (tag === 'img') {
    const src = safeImageSrc(a.src || '');
    if (!src) return null; // an image we won't load is left out
    Object.assign(props, {
      src, alt: decode(a.alt || ''), loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer',
      width: int(a.width, 4000), height: int(a.height, 4000),
    });
  } else if (tag === 'a') {
    const link = a.href ? safeHref(a.href) : null;
    if (link) {
      props.href = link.href;
      props.rel = 'nofollow noopener noreferrer ugc';
      if (link.external) props.target = '_blank';
    }
  } else if (tag === 'td' || tag === 'th') {
    props.colSpan = int(a.colspan, 20);
    props.rowSpan = int(a.rowspan, 50);
    if (tag === 'th' && (a.scope === 'row' || a.scope === 'col')) props.scope = a.scope;
  }
  return props;
}

/** Parses into { tag, props, children } nodes, closing tags the way a browser would. */
function parse(html) {
  const root = { tag: null, props: {}, children: [] };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const open = (tag, props) => {
    const node = { tag, props, children: [] };
    top().children.push(node);
    if (!VOID.has(tag)) stack.push(node);
    return node;
  };
  // Nearest open `tag`, not looking past a `boundary` element; -1 if none.
  const openAt = (tag, boundary) => {
    for (let i = stack.length - 1; i > 0; i -= 1) {
      if (stack[i].tag === tag) return i;
      if (boundary.has(stack[i].tag)) return -1;
    }
    return -1;
  };
  const closeAt = (i) => { if (i > 0) stack.length = i; };
  const TABLE_SCOPE = new Set(['table', 'td', 'th', 'caption']);
  let skipping = null;

  for (const token of html.split(/(<!--[\s\S]*?-->|<\/?[a-zA-Z][a-zA-Z0-9]*\b[^>]*>)/g)) {
    if (!token || token.startsWith('<!--')) continue;
    const m = token.match(/^<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*?)(\/?)>$/);
    if (!m) {
      if (skipping) continue;
      if (TABLE_PARTS.has(top().tag)) continue; // a browser would move stray text out of the table
      top().children.push(decode(token));
      continue;
    }
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    if (skipping) {
      if (closing && tag === skipping) skipping = null;
      continue;
    }
    if (DROP_WITH_CONTENT.has(tag)) {
      if (!closing && m[4] !== '/') skipping = tag;
      continue;
    }
    if (!TAGS.has(tag)) continue; // drop the tag, keep its text

    if (closing) {
      if (VOID.has(tag)) continue;
      closeAt(stack.map((n) => n.tag).lastIndexOf(tag));
      continue;
    }
    if (tag === 'a' && openAt('a', new Set()) > 0) continue; // no links inside links
    const props = attributes(tag, m[3]);
    if (!props) continue;

    if (BLOCK.has(tag)) closeAt(openAt('p', TABLE_SCOPE));
    if (HEADINGS.has(tag) && HEADINGS.has(top().tag)) stack.pop();
    if (tag === 'li') closeAt(openAt('li', new Set(['ul', 'ol'])));
    if (tag === 'tr') {
      closeAt(openAt('tr', new Set(['table'])));
      if (top().tag === 'table') open('tbody', {});
    }
    if (tag === 'td' || tag === 'th') {
      closeAt(Math.max(openAt('td', new Set(['tr', 'table'])), openAt('th', new Set(['tr', 'table']))));
      if (top().tag === 'table') open('tbody', {});
      if (top().tag !== 'tr') open('tr', {});
    }
    if ((tag === 'thead' || tag === 'tbody' || tag === 'tfoot') && top().tag !== 'table') {
      closeAt(openAt('table', new Set()) + 1);
      if (top().tag !== 'table') continue;
    }
    open(tag, props);
  }
  return root.children;
}

function render(nodes) {
  return nodes.map((n, i) => {
    if (typeof n === 'string') return createElement(Fragment, { key: i }, n);
    const el = createElement(n.tag, { key: i, ...n.props }, VOID.has(n.tag) || !n.children.length ? undefined : render(n.children));
    // wide tables scroll sideways instead of stretching the page
    return n.tag === 'table' ? createElement('div', { key: i, className: 'my-4 overflow-x-auto' }, el) : el;
  });
}

/** Renders seller HTML safely. Plain text keeps its line breaks. */
export default function SafeHtml({ html, className = '' }) {
  const value = String(html || '');
  if (!/<\/?[a-zA-Z][^>]*>/.test(value)) {
    return <div className={`whitespace-pre-line ${className}`}>{value}</div>;
  }
  return <div className={className}>{render(parse(value))}</div>;
}
