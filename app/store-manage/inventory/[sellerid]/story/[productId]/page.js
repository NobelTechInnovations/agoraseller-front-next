'use client';

import { use, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@iconify/react';
import DOMPurify from 'dompurify';
import { PageLoader, Spinner } from '../../../../../components/ui/Loader';
import { apiError } from '../../../../../utils/apiError';
import { checkFile, uploadFile } from '../../../../../utils/uploadImage';
import storyApi from '../../../_components/storyApi';
import SafeHtml from '../../../_components/SafeHtml';
import { btn, fmtDate } from '../../../_components/productUi';
import styles from './story.module.css';

const LISTINGS = '/store-manage/inventory/listing';
// The layouts the product page knows (seller-service allows exactly these classes).
const CLASSES = ['cols-2', 'cols-3', 'center', 'note', 'story-banner', 'story-split', 'story-caption'];
// Sample text the blocks start with: saving with it still there asks first.
const SAMPLES = ['Your heading', 'Describe this feature in a sentence or two.', 'Feature one', 'Feature two', 'Feature three', 'Photo caption'];

/** What the editor may hold: the same allow-list as the server, so pasting never runs anything. */
function clean(html) {
  if (typeof window === 'undefined') return '';
  return DOMPurify.sanitize(String(html || ''), {
    ALLOWED_TAGS: ['h2', 'h3', 'h4', 'p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'small', 'sub', 'sup', 'mark', 'ul', 'ol', 'li', 'blockquote', 'a', 'img', 'figure', 'figcaption', 'div', 'section', 'span', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td'],
    ALLOWED_ATTR: ['href', 'title', 'src', 'alt', 'width', 'height', 'class', 'colspan', 'rowspan', 'scope', 'start'],
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ['style', 'script', 'iframe', 'form', 'input', 'button', 'svg', 'math', 'video', 'audio', 'object', 'embed'],
  }).replace(/class="([^"]*)"/g, (m, list) => {
    const kept = list.split(/\s+/).filter((c) => CLASSES.includes(c));
    return kept.length ? `class="${kept.join(' ')}"` : '';
  });
}

const textOf = (html) => {
  if (typeof window === 'undefined') return '';
  const box = document.createElement('div');
  box.innerHTML = clean(html);
  return (box.textContent || '').replace(/\s+/g, ' ').trim();
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function ToolButton({ icon, label, onClick, disabled, active }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active || undefined}
      disabled={disabled}
      // keep the selection in the editor when the button is pressed
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md border !px-2 !py-0 text-xs font-medium disabled:opacity-40 ${active ? 'border-primary bg-primary-faint text-primary' : 'border-transparent text-gray-700 hover:border-gray-300 hover:bg-white'}`}
    >
      <Icon icon={icon} width="17" aria-hidden="true" />
    </button>
  );
}

const Divider = () => <span className="mx-1 h-5 w-px bg-gray-300" aria-hidden="true" />;

export default function ProductStoryPage({ params }) {
  const { productId } = use(params);
  const editor = useRef(null);
  const fileInput = useRef(null);
  const pendingPhoto = useRef(null); // which block the chosen photo is for
  const [loaded, setLoaded] = useState(null); // { title, html, updated_at, rules }
  const [loadError, setLoadError] = useState('');
  const [html, setHtml] = useState('');
  const [saved, setSaved] = useState('');
  const [mode, setMode] = useState('edit'); // edit | html | preview
  const [preview, setPreview] = useState(null); // { html, removed } from the server
  const [previewWidth, setPreviewWidth] = useState('desktop');
  const [busy, setBusy] = useState('');
  const [banner, setBanner] = useState(null);
  const dirty = clean(html) !== clean(saved);

  useEffect(() => {
    let alive = true;
    storyApi.get(productId)
      .then((d) => {
        if (!alive) return;
        setLoaded(d);
        setHtml(d.html || '');
        setSaved(d.html || '');
      })
      .catch((err) => alive && setLoadError(apiError(err, 'Could not open this product')));
    return () => { alive = false; };
  }, [productId]);

  // The visual editor gets the HTML when it opens; after that it is the source of truth.
  useEffect(() => {
    if (mode === 'edit' && editor.current && loaded) editor.current.innerHTML = clean(html);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, loaded]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const sync = useCallback(() => { if (editor.current) setHtml(editor.current.innerHTML); }, []);

  const exec = (command, value = null) => {
    editor.current?.focus();
    document.execCommand(command, false, value);
    sync();
  };
  const insert = (markup) => {
    editor.current?.focus();
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !editor.current.contains(sel.anchorNode)) {
      // nothing selected in the editor: add at the end
      editor.current.insertAdjacentHTML('beforeend', markup);
    } else {
      document.execCommand('insertHTML', false, markup);
    }
    sync();
  };
  /** The block (p, h2, li…) the cursor is in. */
  const currentBlock = () => {
    const sel = window.getSelection();
    let node = sel?.anchorNode;
    while (node && node !== editor.current) {
      if (node.nodeType === 1 && /^(P|H2|H3|H4|LI|BLOCKQUOTE|DIV|FIGURE|TD|TH)$/.test(node.nodeName)) return node;
      node = node.parentNode;
    }
    return null;
  };
  const toggleClass = (name) => {
    const block = currentBlock();
    if (!block) return;
    block.classList.toggle(name);
    if (!block.classList.length) block.removeAttribute('class');
    sync();
  };
  const addLink = () => {
    const path = window.prompt('Link to a page on Oykloom (for example /gspin/…/… for one of your products). Links to other sites are removed when you save.', '/');
    if (!path) return;
    if (!/^\/(?!\/)/.test(path.trim())) {
      setBanner({ tone: 'error', text: 'Links must stay on Oykloom: start them with “/”.' });
      return;
    }
    exec('createLink', path.trim());
  };

  const choosePhoto = (kind) => {
    pendingPhoto.current = kind;
    fileInput.current?.click();
  };
  const onPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = checkFile(file, 'image');
    if (problem) { setBanner({ tone: 'error', text: problem }); return; }
    setBusy('photo');
    try {
      const url = await uploadFile(file, 'products');
      const src = esc(url);
      const alt = esc(file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').slice(0, 80));
      const kind = pendingPhoto.current;
      if (kind === 'banner') insert(`<div class="story-banner"><img src="${src}" alt="${alt}"></div><p><br></p>`);
      else if (kind === 'split') insert(`<div class="story-split"><div><img src="${src}" alt="${alt}"></div><div><h3>Your heading</h3><p>Describe this feature in a sentence or two.</p></div></div><p><br></p>`);
      else insert(`<figure><img src="${src}" alt="${alt}"><figcaption class="story-caption">Photo caption</figcaption></figure><p><br></p>`);
    } catch (err) {
      setBanner({ tone: 'error', text: apiError(err, 'The photo did not upload. Please try again') });
    } finally {
      setBusy('');
    }
  };

  const switchMode = async (next) => {
    if (next === mode) return;
    if (mode === 'html') setHtml((h) => clean(h));
    setMode(next);
    if (next === 'preview') {
      setBusy('preview');
      setPreview(null);
      try {
        setPreview(await storyApi.preview(productId, html));
      } catch (err) {
        setPreview({ error: apiError(err, 'Could not make the preview') });
      } finally {
        setBusy('');
      }
    }
  };

  const save = async (value = html) => {
    const text = textOf(value);
    const leftover = SAMPLES.filter((s) => text.includes(s));
    if (value.trim() && leftover.length && !window.confirm(`Some blocks still have their sample text (“${leftover[0]}”). Save anyway?`)) return;
    setBusy('save');
    setBanner(null);
    try {
      const res = await storyApi.save(productId, value);
      const out = res.data || {};
      setSaved(out.html || '');
      setHtml(out.html || '');
      setLoaded((l) => ({ ...l, updated_at: out.updated_at || null }));
      if (mode === 'edit' && editor.current) editor.current.innerHTML = clean(out.html || '');
      setBanner({
        tone: 'ok',
        text: res.message || 'Saved',
        removed: out.removed || [],
      });
    } catch (err) {
      setBanner({ tone: 'error', text: apiError(err, 'Could not save the story') });
    } finally {
      setBusy('');
    }
  };
  const remove = () => {
    if (!window.confirm('Remove the Product story from this product? Buyers will no longer see it.')) return;
    if (editor.current) editor.current.innerHTML = '';
    setHtml('');
    save('');
  };

  // Pasted content keeps only what the page can show (no scripts, styles or outside markup).
  const onPaste = (e) => {
    const pasted = e.clipboardData?.getData('text/html');
    if (!pasted) return; // plain text pastes as plain text
    e.preventDefault();
    document.execCommand('insertHTML', false, clean(pasted).replace(/<a [^>]*href="(?!\/)[^"]*"[^>]*>([\s\S]*?)<\/a>/gi, '$1'));
    sync();
  };

  if (loadError) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</p>
        <Link href={LISTINGS} className="mt-4 inline-block text-sm text-primary underline">Back to listings</Link>
      </div>
    );
  }
  if (!loaded) return <PageLoader label="Opening the Product story" />;

  const rules = loaded.rules || { max_chars: 60000, max_images: 30 };
  const photos = (html.match(/<img\b/gi) || []).length;
  const chars = html.length;

  return (
    <div className="mx-auto max-w-6xl p-6">
      <nav className="mb-3 text-sm text-gray-500" aria-label="Breadcrumb">
        <Link href={LISTINGS} className="hover:text-primary hover:underline">Listings</Link>
        <span className="mx-2">›</span>
        <span className="text-gray-800">Product story</span>
      </nav>

      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-gray-800">Product story</h1>
          <p className="truncate text-sm text-gray-600">{loaded.title || productId}</p>
          <p className="mt-1 max-w-3xl text-xs text-gray-500">
            Your own section on the product page, under “About this product”: photos, layouts and text that show buyers what
            makes it special. Oykloom cleans it when you save: no scripts, styles, outside links or contact details.
            {loaded.updated_at ? ` Last saved ${fmtDate(loaded.updated_at, true)}.` : ' Not saved yet.'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {saved && <button type="button" className={btn.danger} onClick={remove} disabled={!!busy}>Remove story</button>}
          <button type="button" className={btn.primary} onClick={() => save()} disabled={!!busy || !dirty}>
            {busy === 'save' ? <Spinner size={14} /> : <Icon icon="mdi:content-save-outline" width="16" aria-hidden="true" />}
            {dirty ? 'Save story' : 'Saved'}
          </button>
        </div>
      </div>

      {banner && (
        <div role={banner.tone === 'error' ? 'alert' : 'status'} className={`mb-4 rounded-md border px-4 py-3 text-sm ${banner.tone === 'ok' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
          <div className="flex items-start justify-between gap-3">
            <span>{banner.text}</span>
            <button type="button" aria-label="Dismiss" className="!p-0 opacity-70 hover:opacity-100" onClick={() => setBanner(null)}>✕</button>
          </div>
          {banner.removed?.length > 0 && (
            <p className="mt-1 text-xs">Oykloom removed: {banner.removed.join('; ')}.</p>
          )}
        </div>
      )}

      <div className="rounded-lg border border-gray-300 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-3 py-2">
          <div role="tablist" aria-label="View" className="flex gap-1">
            {[['edit', 'Edit'], ['html', 'HTML'], ['preview', 'Preview']].map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={mode === key} onClick={() => switchMode(key)}
                className={`rounded-md !px-3 !py-1.5 text-sm font-medium ${mode === key ? 'bg-primary text-white' : 'text-gray-700 hover:bg-gray-100'}`}>
                {label}
              </button>
            ))}
          </div>
          <p className="text-xs text-gray-500">
            {photos} / {rules.max_images} photos · {chars.toLocaleString('en-IN')} / {Number(rules.max_chars).toLocaleString('en-IN')} characters
            {dirty ? ' · unsaved changes' : ''}
          </p>
        </div>

        {mode === 'edit' && (
          <>
            <div className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 border-b border-gray-200 bg-gray-50 px-2 py-1.5" role="toolbar" aria-label="Formatting">
              <ToolButton icon="mdi:format-header-2" label="Heading" onClick={() => exec('formatBlock', 'H2')} />
              <ToolButton icon="mdi:format-header-3" label="Subheading" onClick={() => exec('formatBlock', 'H3')} />
              <ToolButton icon="mdi:format-paragraph" label="Paragraph" onClick={() => exec('formatBlock', 'P')} />
              <Divider />
              <ToolButton icon="mdi:format-bold" label="Bold" onClick={() => exec('bold')} />
              <ToolButton icon="mdi:format-italic" label="Italic" onClick={() => exec('italic')} />
              <ToolButton icon="mdi:format-underline" label="Underline" onClick={() => exec('underline')} />
              <ToolButton icon="mdi:format-list-bulleted" label="Bulleted list" onClick={() => exec('insertUnorderedList')} />
              <ToolButton icon="mdi:format-list-numbered" label="Numbered list" onClick={() => exec('insertOrderedList')} />
              <ToolButton icon="mdi:format-align-center" label="Centre this block" onClick={() => toggleClass('center')} />
              <ToolButton icon="mdi:link-variant" label="Link to a page on Oykloom" onClick={addLink} />
              <Divider />
              <ToolButton icon="mdi:image-outline" label="Photo with caption" onClick={() => choosePhoto('photo')} disabled={busy === 'photo'} />
              <ToolButton icon="mdi:panorama-variant-outline" label="Wide banner photo" onClick={() => choosePhoto('banner')} disabled={busy === 'photo'} />
              <ToolButton icon="mdi:image-text" label="Photo beside text" onClick={() => choosePhoto('split')} disabled={busy === 'photo'} />
              <ToolButton icon="mdi:view-column-outline" label="Two columns" onClick={() => insert('<div class="cols-2"><div><h3>Your heading</h3><p>Describe this feature in a sentence or two.</p></div><div><h3>Your heading</h3><p>Describe this feature in a sentence or two.</p></div></div><p><br></p>')} />
              <ToolButton icon="mdi:view-grid-outline" label="Three feature tiles" onClick={() => insert('<div class="cols-3"><div><h4>Feature one</h4><p>Describe this feature in a sentence or two.</p></div><div><h4>Feature two</h4><p>Describe this feature in a sentence or two.</p></div><div><h4>Feature three</h4><p>Describe this feature in a sentence or two.</p></div></div><p><br></p>')} />
              <ToolButton icon="mdi:note-text-outline" label="Highlighted note" onClick={() => insert('<div class="note"><p>Describe this feature in a sentence or two.</p></div><p><br></p>')} />
              <ToolButton icon="mdi:table" label="Comparison table" onClick={() => insert('<table><thead><tr><th>Feature</th><th>This product</th></tr></thead><tbody><tr><td>Feature one</td><td>Describe this feature in a sentence or two.</td></tr><tr><td>Feature two</td><td>Describe this feature in a sentence or two.</td></tr></tbody></table><p><br></p>')} />
              <ToolButton icon="mdi:minus" label="Divider line" onClick={() => insert('<hr><p><br></p>')} />
              <Divider />
              <ToolButton icon="mdi:undo" label="Undo" onClick={() => exec('undo')} />
              <ToolButton icon="mdi:redo" label="Redo" onClick={() => exec('redo')} />
              <ToolButton icon="mdi:format-clear" label="Clear formatting" onClick={() => exec('removeFormat')} />
              {busy === 'photo' && <span className="ml-2 flex items-center gap-1.5 text-xs text-gray-500"><Spinner size={12} /> Uploading photo…</span>}
            </div>
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onPhoto} />
            <div
              ref={editor}
              contentEditable
              suppressContentEditableWarning
              role="textbox"
              aria-multiline="true"
              aria-label="Product story"
              onInput={sync}
              onBlur={sync}
              onPaste={onPaste}
              data-placeholder="Start with a heading, add a wide banner photo, or a photo beside text…"
              className={`${styles.editor} min-h-[420px] px-6 py-5 text-[15px] leading-relaxed text-gray-700 outline-none`}
            />
          </>
        )}

        {mode === 'html' && (
          <div className="p-3">
            <p className="mb-2 text-xs text-gray-500">
              Headings h2–h4, paragraphs, lists, bold, italic, tables, photos (https) and links to pages on Oykloom. Layout classes on a div:
              {' '}{CLASSES.map((c) => <code key={c} className="mx-0.5 rounded bg-gray-100 px-1">{c}</code>)}. Everything else is removed when you save.
            </p>
            <textarea
              value={html}
              spellCheck={false}
              onChange={(e) => setHtml(e.target.value)}
              aria-label="Product story HTML"
              rows={22}
              className="block w-full rounded border border-gray-300 p-3 font-mono text-xs"
            />
          </div>
        )}

        {mode === 'preview' && (
          <div className="bg-gray-100 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-xs text-gray-600">Exactly what buyers will see, after Oykloom’s cleaning.</p>
              <div className="flex gap-1" role="group" aria-label="Preview width">
                {[['desktop', 'mdi:monitor'], ['phone', 'mdi:cellphone']].map(([key, icon]) => (
                  <button key={key} type="button" aria-pressed={previewWidth === key} onClick={() => setPreviewWidth(key)}
                    className={`inline-flex items-center gap-1 rounded-md border !px-2 !py-1 text-xs ${previewWidth === key ? 'border-primary bg-white text-primary' : 'border-gray-300 bg-white text-gray-600'}`}>
                    <Icon icon={icon} width="14" aria-hidden="true" /> {key === 'desktop' ? 'Computer' : 'Phone'}
                  </button>
                ))}
              </div>
            </div>
            {busy === 'preview' && <p className="flex items-center gap-2 text-sm text-gray-500"><Spinner size={14} /> Making the preview…</p>}
            {preview?.error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{preview.error}</p>}
            {preview && !preview.error && (
              <>
                {preview.removed?.length > 0 && (
                  <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">Removed when saved: {preview.removed.join('; ')}.</p>
                )}
                <section className={`mx-auto overflow-hidden rounded-2xl border border-gray-200 bg-white ${previewWidth === 'phone' ? 'max-w-[390px]' : ''}`}>
                  <div className="border-b border-gray-200 px-5 py-4">
                    <h2 className="text-base font-semibold text-gray-900">Product story</h2>
                    <p className="mt-0.5 text-xs text-gray-500">How it appears on your product page</p>
                  </div>
                  {preview.html
                    ? <SafeHtml html={preview.html} className="mx-auto max-w-5xl px-5 py-5 text-[15px] leading-relaxed text-gray-700" />
                    : <p className="px-5 py-6 text-sm text-gray-400">Nothing to show yet.</p>}
                </section>
              </>
            )}
          </div>
        )}
      </div>

      <p className="mt-3 text-xs text-gray-500">
        Tips: use photos at least 1200 px wide for banners; keep text short and specific. Don’t add phone numbers, email
        addresses, web links or offers that need buyers to contact you outside Oykloom; the story won’t save with them.
      </p>
    </div>
  );
}
