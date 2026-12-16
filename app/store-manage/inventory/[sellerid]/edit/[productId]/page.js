'use client';

import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@iconify/react';
import Select from 'react-select';
import CreatableSelect from 'react-select/creatable';
import S3Image from '../../../../../components/S3Image';
import { PageLoader, Spinner } from '../../../../../components/ui/Loader';
import { apiError } from '../../../../../utils/apiError';
import { checkFile, uploadFile } from '../../../../../utils/uploadImage';
import { checkBackground } from '../../../../../utils/whiteBackground';
import productApi from '../../../_components/api';
import HtmlDescriptionField, { HTML_DESCRIPTION_MAX } from '../../../_components/HtmlDescriptionField';
import MainPhoto from '../../../_components/MainPhoto';
import { StatusBadge, STATUS, btn, discountPct } from '../../../_components/productUi';
import { usePayoutEstimates, PayoutBreakdown, YouReceiveLine } from '../../../../../components/inventory/PayoutEstimate';
import { useAiAvailable, AiWriteButton, keywordsText, keywordsList } from '../../../_components/aiWrite';

const MAX_PHOTOS = 7;
const LISTINGS = '/store-manage/inventory/listing';
const GENERIC = ['generic', 'generic product', 'unbranded', 'no brand'];
const isGeneric = (b) => GENERIC.includes(String(b || '').trim().toLowerCase());

const inputCls = (bad) => `mt-1 block w-full border ${bad ? 'border-red-500' : 'border-gray-300'} focus:border-blue-500 focus:ring-blue-500 sm:text-sm p-2`;
const selectStyles = (bad) => ({
  control: (base) => ({ ...base, borderColor: bad ? '#EF4444' : '#111827', '&:hover': { borderColor: bad ? '#EF4444' : '#111827' } }),
  menu: (base) => ({ ...base, zIndex: 50 }),
});

const keyOf = (attrs) => Object.keys(attrs).sort().map((k) => `${k}=${attrs[k]}`).join('|');
const comboLabel = (attrs) => Object.entries(attrs).map(([k, v]) => `${k}: ${v}`).join(' · ');
const str = (v) => (v === null || v === undefined ? '' : String(v));
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

// Older descriptions hold HTML; the seller edits (and we store) plain text with line breaks.
function htmlToText(value) {
  const s = String(value || '');
  if (!/<\/?[a-zA-Z][^>]*>/.test(s)) return s;
  return s
    .replace(/<li[^>]*>/gi, '• ').replace(/<\/li>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h[1-6]|ul|ol)>/gi, '\n')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n')
    .trim();
}

/*
 * Variants after the seller changes the chosen options. Not every size comes in
 * every colour, so this doesn't rebuild the whole grid: it drops variants that
 * use an option that was unticked, and adds rows only for a newly ticked
 * option (or the whole grid when a new kind of option, e.g. Colour, is added).
 * A variant that comes back gets its saved price and stock again.
 */
function reconcileCombos(selections, names, current, saved) {
  const chosen = names.filter((n) => selections[n]?.length);
  if (!chosen.length) return [];
  let grid = [{}];
  for (const n of chosen) grid = grid.flatMap((r) => selections[n].map((v) => ({ ...r, [n]: v })));
  const order = new Map(grid.map((a, i) => [keyOf(a), i]));

  const shape = (list) => (list[0] ? Object.keys(list[0].attrs).sort().join('|') : '');
  const newShape = current.length === 0 || shape(current) !== [...chosen].sort().join('|');
  const kept = newShape ? [] : current.filter((c) => order.has(c.key));
  const used = Object.fromEntries(chosen.map((n) => [n, new Set(kept.map((c) => c.attrs[n]))]));
  const pool = [...current, ...saved.filter((x) => !current.some((c) => c.key === x.key))];
  const have = new Set(kept.map((c) => c.key));

  const added = [];
  for (const attrs of grid) {
    const key = keyOf(attrs);
    if (have.has(key)) continue;
    if (!newShape && !chosen.some((n) => !used[n].has(attrs[n]))) continue; // a variant the seller doesn't sell
    const exact = pool.find((c) => c.key === key);
    if (exact) { added.push({ ...exact }); continue; }
    // same price as the variant it grew from (e.g. "S" → "S · Black"); stock starts empty
    const near = pool.find((c) => Object.entries(c.attrs).every(([k, v]) => attrs[k] === v))
      || pool.find((c) => Object.entries(attrs).every(([k, v]) => c.attrs[k] === v));
    added.push({ key, attrs, price: near?.price ?? '', stock: '', images: [] });
  }
  return [...kept, ...added].sort((a, b) => order.get(a.key) - order.get(b.key));
}

function formFrom(base, details) {
  const en = details.descriptions?.find((d) => d.language === 'en') || details.descriptions?.[0] || {};
  const combos = (details.combinations || []).map((c) => {
    const attrs = Object.fromEntries(Object.entries(c.variant || {}).map(([k, v]) => [k, v?.value ?? v]));
    return { key: keyOf(attrs), attrs, price: str(c.price), stock: str(c.stock), images: c.imageUrl || [] };
  });
  // The options in use: the saved variation set plus anything a variant uses.
  const selections = {};
  const add = (k, v) => {
    selections[k] = selections[k] || [];
    if (v !== undefined && v !== null && !selections[k].includes(v)) selections[k].push(v);
  };
  (details.variations?.attributes || []).forEach((a) => a.values.forEach((v) => add(a.name, v.value)));
  combos.forEach((c) => Object.entries(c.attrs).forEach(([k, v]) => add(k, v)));
  const brandDetails = details.meta?.brand_details || {};
  return {
    title: en.title || base.title || '',
    description: htmlToText(en.description),
    htmlDescription: en.html_description || '',
    metaTitle: en.meta_title || '',
    metaDescription: en.meta_description || '',
    keywords: keywordsText(en.meta_details),
    photos: [details.images?.thumbnail_image, ...(details.images?.gallery_images || [])].filter(Boolean),
    attrs: Object.fromEntries((details.meta?.attributes || []).filter((a) => a?.name).map((a) => [a.name, a.value ?? ''])),
    brand: brandDetails.name || details.brand || '',
    manufacturer: brandDetails.manufacturer || '',
    packer: brandDetails.packer || '',
    mrp: str(details.price?.mrp),
    price: str(details.price?.selling_price),
    stock: str(details.meta?.stock ?? ''),
    weight: str(details.meta?.weight ?? ''),
    hasVariations: Boolean(details.meta?.has_variations || combos.length),
    selections,
    combos,
  };
}

// The parts of the form whose change sends a live product back to review.
const contentOf = (f) => JSON.stringify([
  f.title.trim(), f.description.trim(), f.htmlDescription.trim(), f.metaTitle.trim(), f.metaDescription.trim(), keywordsList(f.keywords),
  f.photos, f.attrs, f.brand.trim(), f.manufacturer.trim(), f.packer.trim(),
  f.weight === '' ? null : Number(f.weight), f.hasVariations, f.hasVariations ? f.combos.map((c) => c.key).sort() : [],
]);

/** The banner after a save, from the product's status and its automatic check. */
function savedBanner(d, before) {
  const st = d?.status;
  if (st === 'published') return { tone: 'ok', text: before === 'published' ? 'Saved. Your changes are live.' : 'Saved. Your product is live.' };
  if (st === 'varification_failed') return { tone: 'error', text: 'Saved, but it can’t go live yet. Change the points shown in the note, then save again.' };
  if (st === 'in-review') {
    if (d.review?.state === 'checking') return { tone: 'ok', text: 'Saved. Checking your listing now; this page updates when it’s done.' };
    return { tone: 'ok', text: `Saved. ${d.review?.message || 'Your listing is being checked.'}` };
  }
  return { tone: 'ok', text: 'Saved.' };
}

function Section({ title, hint, children, right }) {
  return (
    <>
      <div className="col-span-2 mt-6 flex items-start justify-between gap-4 bg-gray-100 p-4 first:mt-0">
        <div>
          <h4 className="font-medium text-gray-800">{title}</h4>
          {hint ? <p className="text-sm text-gray-600">{hint}</p> : null}
        </div>
        {right}
      </div>
      {children}
    </>
  );
}

const Err = ({ children }) => (children ? <p data-field-error className="mt-1 text-sm text-red-600">{children}</p> : null);

export default function EditProductPage({ params }) {
  const { productId, sellerid } = use(params);

  const [base, setBase] = useState(null);
  const [details, setDetails] = useState(null);
  const [form, setForm] = useState(null);
  const [initial, setInitial] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState(null);
  const [photoBusy, setPhotoBusy] = useState(0);
  const [photoError, setPhotoError] = useState('');
  const [mainBusy, setMainBusy] = useState(false);
  const [photoChecks, setPhotoChecks] = useState({}); // by address: { white, width, height }, null when it can't be read
  const [comboBusy, setComboBusy] = useState({});
  const [brandDoc, setBrandDoc] = useState(null); // { name, url } once uploaded
  const [docBusy, setDocBusy] = useState(false);
  const aiAvailable = useAiAvailable();
  const [aiBusy, setAiBusy] = useState(false);
  const [aiUndo, setAiUndo] = useState(null); // the form before "Write with AI", for Undo
  const watchRef = useRef(null);
  // What the seller receives after Oykloom's fees, for the price (or each variant's price).
  const payout = usePayoutEstimates({
    prices: form?.hasVariations ? (form?.combos || []).map((c) => c.price) : [form?.price],
    weightG: form?.weight,
    categoryId: details?.category_id?._id || base?.category?._id,
  });
  const topRef = useRef(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [b, d] = await Promise.all([productApi.get(productId), productApi.details(productId)]);
      const f = formFrom(b, d);
      setBase(b);
      setDetails(d);
      setForm(f);
      setInitial(f);
      setBrandDoc(null);
      return d;
    } catch (err) {
      setLoadError(apiError(err, 'Could not load this product'));
      return null;
    }
  }, [productId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => () => clearTimeout(watchRef.current), []);

  // Which of the stored photos are on white: the server's answer for the main one, the browser's for the rest.
  const photos = form?.photos;
  const savedCheck = details?.images?.main_check;
  useEffect(() => {
    let gone = false;
    for (const url of photos || []) {
      if (photoChecks[url] !== undefined) continue;
      if (savedCheck?.url === url && typeof savedCheck.white === 'boolean') {
        setPhotoChecks((c) => ({ ...c, [url]: { white: savedCheck.white, width: savedCheck.width, height: savedCheck.height } }));
      } else {
        checkBackground(url).then((check) => { if (!gone) setPhotoChecks((c) => (c[url] === undefined ? { ...c, [url]: check } : c)); });
      }
    }
    return () => { gone = true; };
  }, [photos, savedCheck, photoChecks]);

  // While the automatic check runs (usually seconds), look again until it answers.
  const watchReview = useCallback((before, tries = 0) => {
    clearTimeout(watchRef.current);
    watchRef.current = setTimeout(async () => {
      try {
        const d = await productApi.details(productId);
        if (d.status !== 'in-review' || d.review?.state !== 'checking') {
          setDetails((cur) => ({ ...cur, status: d.status, review: d.review }));
          setBanner(savedBanner(d, before));
          return;
        }
      } catch { /* try again below */ }
      if (tries < 20) watchReview(before, tries + 1);
    }, 3000);
  }, [productId]);

  const set = (patch) => setForm((f) => ({ ...f, ...(typeof patch === 'function' ? patch(f) : patch) }));
  const clearError = (...keys) => setErrors((e) => {
    if (!keys.some((k) => e[k])) return e;
    const next = { ...e };
    keys.forEach((k) => delete next[k]);
    return next;
  });

  const metaAttrs = useMemo(() => (base?.attributes || []).filter((a) => a.type === 'meta'), [base]);
  const variantAttrs = useMemo(() => (base?.attributes || []).filter((a) => a.type === 'variant'), [base]);
  const attrDef = (name) => (base?.attributes || []).find((a) => a.name === name);
  const optionOf = (name, value) => attrDef(name)?.options?.find((o) => o.value === value);

  const dirty = form && initial && JSON.stringify(form) !== JSON.stringify(initial);
  const contentDirty = form && initial && contentOf(form) !== contentOf(initial);
  const brandChanged = form && initial && form.brand.trim().toLowerCase() !== initial.brand.trim().toLowerCase();
  const needsDoc = brandChanged && form.brand.trim() && !isGeneric(form.brand);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // ───────── photos (the first one is the main photo)
  const upload = async (file) => {
    const check = await checkBackground(file);
    const url = await uploadFile(file, 'products');
    setPhotoChecks((c) => ({ ...c, [url]: check }));
    return url;
  };
  const addPhotos = async (files) => {
    setPhotoError('');
    const list = Array.from(files || []);
    const room = MAX_PHOTOS - form.photos.length - photoBusy;
    if (room <= 0) { setPhotoError(`You can add up to ${MAX_PHOTOS} photos`); return; }
    const picked = list.slice(0, room);
    if (list.length > room) setPhotoError(`Only ${room} more photo${room === 1 ? '' : 's'} fit (max ${MAX_PHOTOS})`);
    for (const file of picked) {
      const bad = checkFile(file, 'image');
      if (bad) { setPhotoError(`${file.name}: ${bad}`); continue; }
      setPhotoBusy((n) => n + 1);
      try {
        const url = await upload(file);
        set((f) => ({ photos: [...f.photos, url] }));
        clearError('photos');
      } catch (err) {
        setPhotoError(`${file.name}: upload failed (${apiError(err, 'try again')})`);
      } finally {
        setPhotoBusy((n) => n - 1);
      }
    }
  };
  // A new main photo goes first; the one before it stays among the others.
  const setMainPhoto = async (file) => {
    setPhotoError('');
    const bad = checkFile(file, 'image');
    if (bad) { setErrors((e) => ({ ...e, photos: `${file.name}: ${bad}` })); return; }
    if (form.photos.length + photoBusy >= MAX_PHOTOS) {
      setErrors((e) => ({ ...e, photos: `You have ${MAX_PHOTOS} photos. Remove one below, then add the new main photo.` }));
      return;
    }
    setMainBusy(true);
    try {
      const url = await upload(file);
      set((f) => ({ photos: [url, ...f.photos] }));
      clearError('photos');
    } catch (err) {
      setErrors((e) => ({ ...e, photos: `${file.name}: upload failed (${apiError(err, 'try again')})` }));
    } finally {
      setMainBusy(false);
    }
  };
  const movePhotoFirst = (i) => set((f) => ({ photos: [f.photos[i], ...f.photos.filter((_, j) => j !== i)] }));
  const removePhoto = (i) => set((f) => ({ photos: f.photos.filter((_, j) => j !== i) }));

  // ───────── variants
  const changeSelection = (name, values) => {
    set((f) => {
      const selections = { ...f.selections, [name]: values };
      return { selections, combos: reconcileCombos(selections, variantAttrs.map((a) => a.name), f.combos, initial.combos) };
    });
    clearError(name, 'combos');
  };
  const changeCombo = (key, patch) => set((f) => ({ combos: f.combos.map((c) => (c.key === key ? { ...c, ...patch } : c)) }));
  const removeCombo = (key) => set((f) => ({ combos: f.combos.filter((c) => c.key !== key) }));
  const comboPhoto = async (key, file) => {
    const bad = checkFile(file, 'image');
    if (bad) { setErrors((e) => ({ ...e, [`combo_${key}_image`]: bad })); return; }
    setComboBusy((b) => ({ ...b, [key]: true }));
    try {
      const url = await uploadFile(file, 'variations');
      changeCombo(key, { images: [url] });
      clearError(`combo_${key}_image`);
    } catch (err) {
      setErrors((e) => ({ ...e, [`combo_${key}_image`]: `Upload failed (${err.message || 'try again'})` }));
    } finally {
      setComboBusy((b) => ({ ...b, [key]: false }));
    }
  };

  const uploadBrandDoc = async (file) => {
    const bad = checkFile(file, 'document');
    if (bad) { setErrors((e) => ({ ...e, brandDoc: bad })); return; }
    setDocBusy(true);
    try {
      const url = await uploadFile(file, 'documents');
      setBrandDoc({ name: file.name, url });
      clearError('brandDoc');
    } catch (err) {
      setErrors((e) => ({ ...e, brandDoc: `Upload failed (${err.message || 'try again'})` }));
    } finally {
      setDocBusy(false);
    }
  };

  // ───────── Write with AI
  const writeWithAi = async () => {
    setBanner(null);
    setAiBusy(true);
    try {
      const s = await productApi.aiWrite({
        title: form.title,
        description: form.description,
        html_description: form.htmlDescription,
        brand: form.brand,
        category_id: details.category_id?._id || base.category?._id,
        attributes: Object.entries(form.attrs).map(([name, value]) => ({ name, value })),
        images: form.photos,
      });
      const attrs = { ...form.attrs };
      let filled = 0;
      for (const a of s.attributes || []) {
        // Details the seller already chose are kept.
        if (!metaAttrs.some((m) => m.name === a.name) || str(attrs[a.name]).trim()) continue;
        attrs[a.name] = a.value;
        filled += 1;
      }
      setAiUndo(form);
      set({
        title: s.title || form.title,
        description: s.description || form.description,
        metaTitle: s.meta_title || form.metaTitle,
        metaDescription: s.meta_description || form.metaDescription,
        keywords: s.keywords?.length ? keywordsText(s.keywords) : form.keywords,
        attrs,
      });
      clearError('title', ...Object.keys(attrs).map((n) => `attr_${n}`));
      setBanner({ tone: 'ok', undo: true, text: `AI wrote the title, description and search text${filled ? ` and filled ${filled} detail${filled === 1 ? '' : 's'}` : ''}. Check them, then save.` });
    } catch (err) {
      setBanner({ tone: 'error', text: apiError(err, 'The AI couldn’t write that just now. Try again in a moment.') });
    } finally {
      setAiBusy(false);
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };
  const undoAi = () => {
    if (aiUndo) setForm(aiUndo);
    setAiUndo(null);
    setBanner(null);
  };

  // ───────── validate + save
  const validate = () => {
    const e = {};
    const mrp = num(form.mrp);
    if (!form.title.trim()) e.title = 'Enter a product title';
    if (form.htmlDescription.length > HTML_DESCRIPTION_MAX) e.htmlDescription = 'Keep the HTML description under 60,000 characters';
    if (form.metaTitle.trim().length > 70) e.metaTitle = 'Keep the search title to 70 characters or fewer';
    if (form.metaDescription.trim().length > 160) e.metaDescription = 'Keep the search description to 160 characters or fewer';
    if (!form.photos.length) e.photos = 'Add the main photo';
    metaAttrs.forEach((a) => { if (a.isRequired && !str(form.attrs[a.name]).trim()) e[`attr_${a.name}`] = `${a.name} is required`; });
    if (!form.brand.trim()) e.brand = 'Choose or type a brand (pick “Generic” if it has none)';
    if (needsDoc && !brandDoc) e.brandDoc = 'Upload the brand authorisation document for the new brand';
    if (!(mrp > 0)) e.mrp = 'Enter the MRP';
    if (form.weight !== '' && !(num(form.weight) > 0)) e.weight = 'Weight must be more than 0';
    if (!form.hasVariations) {
      const p = num(form.price);
      const s = num(form.stock);
      if (!(p > 0)) e.price = 'Enter the selling price';
      else if (mrp > 0 && p > mrp) e.price = 'Selling price can’t be more than the MRP';
      if (!Number.isInteger(s) || s < 0) e.stock = 'Stock must be a whole number, 0 or more';
    } else {
      variantAttrs.forEach((a) => { if (a.isRequired && !form.selections[a.name]?.length) e[a.name] = `Choose at least one ${a.name}`; });
      if (!form.combos.length) e.combos = 'Choose variant options to create at least one variant';
      form.combos.forEach((c) => {
        const p = num(c.price);
        const s = num(c.stock);
        if (!(p > 0)) e[`combo_${c.key}_price`] = 'Enter a price';
        else if (mrp > 0 && p > mrp) e[`combo_${c.key}_price`] = 'More than the MRP';
        if (!Number.isInteger(s) || s < 0) e[`combo_${c.key}_stock`] = 'Whole number, 0 or more';
      });
    }
    setErrors(e);
    return e;
  };

  const save = async () => {
    setBanner(null);
    setAiUndo(null);
    clearTimeout(watchRef.current);
    const e = validate();
    if (Object.keys(e).length) {
      setBanner({ tone: 'error', text: `Fix the ${Object.keys(e).length === 1 ? 'highlighted field' : `${Object.keys(e).length} highlighted fields`} before saving.` });
      // bring the first problem into view (after React paints the messages)
      setTimeout(() => (document.querySelector('[data-field-error]') || topRef.current)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
      return;
    }
    setSaving(true);
    const before = details.status;
    try {
      const definedNames = new Set(metaAttrs.map((a) => a.name));
      const attributes = [
        ...metaAttrs.filter((a) => str(form.attrs[a.name]).trim()).map((a) => ({
          attributeId: a._id, name: a.name, value: str(form.attrs[a.name]).trim(), optionId: optionOf(a.name, form.attrs[a.name])?._id || null,
        })),
        // keep attributes the category no longer defines, untouched
        ...(details.meta?.attributes || []).filter((a) => a?.name && !definedNames.has(a.name)),
      ];
      const payload = {
        categoryId: details.category_id?._id || base.category?._id,
        attributes,
        pricing: { mrp: Number(form.mrp), ...(form.hasVariations ? {} : { selling_price: Number(form.price) }), ...(details.price?.wdrp ? { wdrp: details.price.wdrp } : {}) },
        stock: form.hasVariations ? null : Number(form.stock),
        weight: form.weight === '' ? null : Number(form.weight),
        brand: { name: form.brand.trim(), manufacturer: form.manufacturer.trim(), packer: form.packer.trim(), ...(brandDoc ? { documentUrl: brandDoc.url } : {}) },
        hasVariations: form.hasVariations,
      };
      if (form.hasVariations) {
        const names = variantAttrs.map((a) => a.name).filter((n) => form.selections[n]?.length);
        payload.variations = {
          attributes: names.map((n) => ({
            attributeId: attrDef(n)?._id, name: n, values: form.selections[n].map((v) => ({ optionId: optionOf(n, v)?._id, value: v })),
          })),
          combinations: form.combos.map((c) => ({
            variant: Object.fromEntries(Object.entries(c.attrs).map(([n, v]) => [n, { attributeId: attrDef(n)?._id, optionId: optionOf(n, v)?._id, value: v }])),
            price: Number(c.price),
            stock: Number(c.stock),
            imageUrl: c.images,
          })),
        };
      }

      const res = await productApi.saveDetails(productId, payload);
      let status = res.data?.status;

      const basicsChanged = form.title.trim() !== initial.title.trim()
        || form.description.trim() !== initial.description.trim()
        || form.htmlDescription.trim() !== initial.htmlDescription.trim()
        || form.metaTitle.trim() !== initial.metaTitle.trim()
        || form.metaDescription.trim() !== initial.metaDescription.trim()
        || JSON.stringify(keywordsList(form.keywords)) !== JSON.stringify(keywordsList(initial.keywords))
        || JSON.stringify(form.photos) !== JSON.stringify(initial.photos);
      if (basicsChanged) {
        try {
          const r2 = await productApi.saveBasics(productId, {
            title: {
              title: form.title.trim(),
              description: form.description.trim(),
              html_description: form.htmlDescription.trim(),
              meta_title: form.metaTitle.trim(),
              meta_description: form.metaDescription.trim(),
              meta_details: keywordsList(form.keywords),
            },
            images: form.photos,
          });
          status = r2.data?.product?.status || status;
        } catch (err) {
          await load();
          setBanner({ tone: 'error', text: `Price, stock and details were saved, but the title, description or photos were not: ${apiError(err)}` });
          return;
        }
      }

      const fresh = await load();
      const now = fresh || { status, review: null };
      setBanner(savedBanner(now, before));
      if (now.status === 'in-review' && now.review?.state === 'checking') watchReview(before);
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      setBanner({ tone: 'error', text: apiError(err, 'Could not save. Try again.') });
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } finally {
      setSaving(false);
    }
  };

  // ───────── render
  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          <p className="font-medium">{loadError}</p>
          <div className="mt-4 flex gap-2">
            <button type="button" className={btn.secondary} onClick={load}>Try again</button>
            <Link href={LISTINGS} className={btn.secondary}>Back to listings</Link>
          </div>
        </div>
      </div>
    );
  }
  if (!form) return <PageLoader label="Loading product…" />;

  const status = details.status;
  const off = discountPct(form.mrp, form.price);
  const brandOptions = [
    { value: 'Generic', label: 'Generic (no brand)' },
    ...[initial.brand].filter((b) => b && !isGeneric(b)).map((b) => ({ value: b, label: b })),
  ];
  const brandValue = form.brand ? (brandOptions.find((o) => o.value.toLowerCase() === form.brand.toLowerCase()) || { value: form.brand, label: form.brand }) : null;
  const review = details.review || null;
  // Another photo that is on white, when the main one isn't.
  const whiteOther = photoChecks[form.photos[0]]?.white === false ? form.photos.findIndex((u, i) => i > 0 && photoChecks[u]?.white) : -1;
  const tips = ['published', 'in-review'].includes(status) ? review?.warnings || [] : [];
  const statusNote = {
    published: 'This product is live. Price and stock changes reach buyers within about a minute. Changes to the title, description, photos, brand, details or variants are checked again automatically; most are live within a minute.',
    'in-review': review?.message || 'Checking your listing now.',
    draft: 'Finish the details and save. Every new product is checked first, then goes live by itself.',
    varification_failed: review?.reasons?.length ? 'This listing can’t go live yet. Change these, then save:' : (review?.message || 'This listing can’t go live yet. Fix the details and save.'),
    suspended: 'Oykloom suspended this product. You can update it, but it stays hidden until Oykloom reviews it.',
    archived: 'This product is archived and hidden from buyers. Saving keeps it archived; use “Publish” on the listings page to sell it again.',
  }[status];

  return (
    <div className="mx-auto max-w-7xl p-6" ref={topRef}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <nav className="text-sm text-gray-500" aria-label="Breadcrumb">
          <Link href={LISTINGS} className="hover:text-primary hover:underline">Listings</Link>
          <span className="mx-2">›</span>
          <span className="text-gray-800">Edit product</span>
        </nav>
        <Link href={`/store-manage/inventory/${sellerid}/story/${productId}`} className={btn.secondary}>
          <Icon icon="mdi:image-text" width="16" aria-hidden="true" /> Product story
        </Link>
      </div>

      <div className="mb-4">
        <span className="text-md font-bold">Category</span>
        <div className="flex flex-wrap items-center text-sm text-gray-600">
          {(base.category_hierarchy || []).map((c, i, all) => (
            <span key={c._id} className="flex items-center">
              <span className="text-md font-bold underline">{c.name}</span>
              {i < all.length - 1 && <span className="mx-2">{'>'}</span>}
            </span>
          ))}
          <span className="ml-3 text-xs text-gray-500">(to sell it in another category, add it as a new product)</span>
        </div>
      </div>

      {banner && (
        <div role={banner.tone === 'error' ? 'alert' : 'status'} className={`mb-4 flex items-start justify-between gap-3 rounded-md border px-4 py-3 text-sm ${banner.tone === 'ok' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
          <span>{banner.text}</span>
          <span className="flex shrink-0 items-center gap-3">
            {banner.undo && aiUndo && <button type="button" className="!p-0 font-medium underline" onClick={undoAi}>Undo</button>}
            {banner.tone === 'ok' && !banner.undo && <Link href={LISTINGS} className="font-medium underline">Back to listings</Link>}
            <button type="button" aria-label="Dismiss" className="!p-0 opacity-70 hover:opacity-100" onClick={() => setBanner(null)}>✕</button>
          </span>
        </div>
      )}

      <div className="flex flex-col gap-4 lg:flex-row">
        {/* Main form */}
        <div className="min-w-0 flex-1">
          <div className="rounded-lg border border-gray-300 bg-white p-6">
            <div className="mb-6">
              <h4 className="text-md font-bold text-gray-600">Edit product</h4>
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-2xl font-semibold text-gray-800">{initial.title || 'Untitled product'}</h3>
                <StatusBadge status={status} />
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Product ID {details.product_id}{details.snapzo_sku ? ` · Oykloom SKU ${details.snapzo_sku}` : ''}{details.unified_sku ? ` · ${details.unified_sku}` : ''}
              </p>
            </div>

            {statusNote && (
              <div className={`mb-6 p-4 text-sm ${STATUS[status]?.tone || 'bg-gray-200 text-gray-700'}`}>
                <b>Note:</b> {statusNote}
                {status === 'in-review' && review?.state === 'checking' && <Spinner size={12} className="ml-2 inline-block align-middle" />}
                {status === 'varification_failed' && review?.reasons?.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {review.reasons.map((r) => <li key={r}>{r}</li>)}
                  </ul>
                )}
                {tips.length > 0 && (
                  <div className="mt-3 border-t border-current/15 pt-2">
                    <p className="font-medium">Could be better (not required):</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5">
                      {tips.map((w) => <li key={w.code}>{w.text}</li>)}
                    </ul>
                  </div>
                )}
                {status === 'suspended' && <> <Link href="/store-manage/support" className="font-medium underline">Raise a support ticket</Link></>}
              </div>
            )}

            <form onSubmit={(e) => { e.preventDefault(); save(); }} noValidate>
              <div className="grid grid-cols-2 gap-6">
                <Section title="Basic details" hint="What buyers see first."
                  right={aiAvailable ? <AiWriteButton onClick={writeWithAi} busy={aiBusy} disabled={saving} /> : null}>
                  <div className="col-span-2">
                    <label htmlFor="title" className="mb-1 block text-sm font-bold text-gray-700">Product title*</label>
                    <input id="title" className={inputCls(errors.title)} value={form.title} maxLength={200}
                      onChange={(e) => { set({ title: e.target.value }); clearError('title'); }} placeholder="e.g. Alphonso Mangoes (Ratnagiri) – 1 kg" />
                    <Err>{errors.title}</Err>
                  </div>
                  <div className="col-span-2">
                    <label htmlFor="description" className="mb-1 block text-sm font-bold text-gray-700">Description</label>
                    <textarea id="description" rows={5} className={inputCls(false)} value={form.description}
                      onChange={(e) => set({ description: e.target.value })} placeholder="Size, taste, ingredients, how it’s packed…" />
                  </div>
                  <div className="col-span-2">
                    <HtmlDescriptionField
                      value={form.htmlDescription}
                      onChange={(v) => set({ htmlDescription: v })}
                      className={inputCls(Boolean(errors.htmlDescription))}
                    />
                    <Err>{errors.htmlDescription}</Err>
                  </div>
                </Section>

                <Section title="Search and SEO" hint="How this product shows in search results. Left blank, the title and description are used.">
                  <div className="col-span-2">
                    <label htmlFor="meta-title" className="mb-1 block text-sm font-bold text-gray-700">Search title</label>
                    <input id="meta-title" className={inputCls(errors.metaTitle)} value={form.metaTitle} maxLength={70}
                      onChange={(e) => { set({ metaTitle: e.target.value }); clearError('metaTitle'); }} placeholder={form.title || 'Shown as the page title in search results'} />
                    {errors.metaTitle ? <Err>{errors.metaTitle}</Err> : <p className="mt-1 text-xs text-gray-500">{form.metaTitle.trim().length}/60 characters recommended.</p>}
                  </div>
                  <div className="col-span-2">
                    <label htmlFor="meta-description" className="mb-1 block text-sm font-bold text-gray-700">Search description</label>
                    <textarea id="meta-description" rows={2} className={inputCls(errors.metaDescription)} value={form.metaDescription} maxLength={160}
                      onChange={(e) => { set({ metaDescription: e.target.value }); clearError('metaDescription'); }} placeholder="One sentence about the product, shown under the title in search results" />
                    {errors.metaDescription ? <Err>{errors.metaDescription}</Err> : <p className="mt-1 text-xs text-gray-500">{form.metaDescription.trim().length}/155 characters recommended.</p>}
                  </div>
                  <div className="col-span-2">
                    <label htmlFor="keywords" className="mb-1 block text-sm font-bold text-gray-700">Search keywords</label>
                    <input id="keywords" className={inputCls(false)} value={form.keywords}
                      onChange={(e) => set({ keywords: e.target.value })} placeholder="e.g. cotton t-shirt, block print, summer wear" />
                    <p className="mt-1 text-xs text-gray-500">Separate with commas. Buyers who search for these words find this product.</p>
                  </div>
                </Section>

                {metaAttrs.length > 0 && (
                  <Section title="Product attributes" hint="Provide information about the product’s attributes.">
                    {metaAttrs.map((a) => {
                      const err = errors[`attr_${a.name}`];
                      const value = form.attrs[a.name] ?? '';
                      return (
                        <div key={a._id} className="col-span-2 sm:col-span-1">
                          <label htmlFor={`attr-${a._id}`} className="mb-1 block text-sm font-bold text-gray-700">{a.name}{a.isRequired ? '*' : ''}</label>
                          {a.options?.length ? (
                            <Select
                              inputId={`attr-${a._id}`}
                              options={a.options.map((o) => ({ value: o.value, label: o.name || o.value }))}
                              value={value ? { value, label: a.options.find((o) => o.value === value)?.name || value } : null}
                              onChange={(o) => { set((f) => ({ attrs: { ...f.attrs, [a.name]: o?.value || '' } })); clearError(`attr_${a.name}`); }}
                              isClearable={!a.isRequired}
                              placeholder={`Choose ${a.name}…`}
                              styles={selectStyles(err)}
                            />
                          ) : (
                            <input id={`attr-${a._id}`} className={inputCls(err)} value={value} placeholder={`Enter ${a.name}`}
                              onChange={(e) => { set((f) => ({ attrs: { ...f.attrs, [a.name]: e.target.value } })); clearError(`attr_${a.name}`); }} />
                          )}
                          <Err>{err}</Err>
                        </div>
                      );
                    })}
                  </Section>
                )}

                <Section title="Manufacturer & brand information" hint="Pick “Generic” for unbranded goods, or type the brand name.">
                  <div className="col-span-2">
                    <label htmlFor="brand" className="mb-1 block text-sm font-bold text-gray-700">Brand*</label>
                    <CreatableSelect
                      inputId="brand"
                      options={brandOptions}
                      value={brandValue}
                      onChange={(o) => { set({ brand: o?.value || '' }); clearError('brand', 'brandDoc'); }}
                      formatCreateLabel={(v) => `Use “${v}”`}
                      isClearable
                      placeholder="Search or type a brand…"
                      styles={selectStyles(errors.brand)}
                    />
                    <Err>{errors.brand}</Err>
                    {(needsDoc || brandDoc) && (
                      <div className="mt-3">
                        <label htmlFor="brand-doc" className="mb-1 block text-sm font-bold text-gray-700">Brand authorisation document{needsDoc ? '*' : ''}</label>
                        <input id="brand-doc" type="file" accept=".pdf,.jpg,.jpeg,.png" disabled={docBusy}
                          onChange={(e) => e.target.files?.[0] && uploadBrandDoc(e.target.files[0])}
                          className="block w-full text-sm text-gray-500 file:mr-4 file:rounded-md file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-blue-700 hover:file:bg-blue-100" />
                        {docBusy && <p className="mt-1 flex items-center gap-2 text-sm text-gray-600"><Spinner size={14} /> Uploading…</p>}
                        {brandDoc && <p className="mt-1 text-sm text-green-700">✓ {brandDoc.name} uploaded</p>}
                        <Err>{errors.brandDoc}</Err>
                        <p className="mt-1 text-xs text-gray-500">A purchase invoice or letter from the brand showing you may sell it (PDF, JPG or PNG, up to 5 MB).</p>
                      </div>
                    )}
                    {!needsDoc && !brandDoc && details.meta?.brand_details?.documentUrl && !brandChanged && (
                      <p className="mt-1 text-xs text-gray-500">✓ Brand document on file</p>
                    )}
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label htmlFor="manufacturer" className="mb-1 block text-sm font-bold text-gray-700">Manufacturer</label>
                    <input id="manufacturer" className={inputCls(false)} value={form.manufacturer} onChange={(e) => set({ manufacturer: e.target.value })} placeholder="Who makes it" />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label htmlFor="packer" className="mb-1 block text-sm font-bold text-gray-700">Packer</label>
                    <input id="packer" className={inputCls(false)} value={form.packer} onChange={(e) => set({ packer: e.target.value })} placeholder="Who packs it (if different)" />
                  </div>
                </Section>

                <Section
                  title="Price & stock"
                  hint={form.hasVariations ? 'Each variant has its own price and stock. The MRP is the most any variant can cost.' : 'What buyers pay and how many you have.'}
                  right={variantAttrs.length > 0 ? (
                    <label className="inline-flex shrink-0 items-center text-sm text-gray-700">
                      <input type="checkbox" className="h-4 w-4" checked={form.hasVariations}
                        onChange={(e) => { set({ hasVariations: e.target.checked }); clearError('combos', 'price', 'stock'); }} />
                      <span className="ml-2">This product has variants (size, colour…)</span>
                    </label>
                  ) : null}
                >
                  <div className="col-span-2 sm:col-span-1">
                    <label htmlFor="mrp" className="mb-1 block text-sm font-bold text-gray-700">MRP (₹)*</label>
                    <input id="mrp" type="number" min="0" step="0.01" inputMode="decimal" className={inputCls(errors.mrp)} value={form.mrp}
                      onChange={(e) => { set({ mrp: e.target.value }); clearError('mrp', 'price'); }} placeholder="0.00" />
                    <Err>{errors.mrp}</Err>
                  </div>
                  {!form.hasVariations ? (
                    <>
                      <div className="col-span-2 sm:col-span-1">
                        <label htmlFor="price" className="mb-1 block text-sm font-bold text-gray-700">Selling price (₹)*</label>
                        <input id="price" type="number" min="0" step="0.01" inputMode="decimal" className={inputCls(errors.price)} value={form.price}
                          onChange={(e) => { set({ price: e.target.value }); clearError('price'); }} placeholder="0.00" />
                        {errors.price ? <Err>{errors.price}</Err> : <p className="mt-1 text-xs text-gray-500">{off > 0 ? `${off}% off MRP` : 'Same as MRP (no discount)'}</p>}
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <label htmlFor="stock" className="mb-1 block text-sm font-bold text-gray-700">Stock (units)*</label>
                        <input id="stock" type="number" min="0" step="1" inputMode="numeric" className={inputCls(errors.stock)} value={form.stock}
                          onChange={(e) => { set({ stock: e.target.value }); clearError('stock'); }} placeholder="0" />
                        <Err>{errors.stock}</Err>
                      </div>
                    </>
                  ) : (
                    <>
                      {variantAttrs.map((a) => (
                        <div key={a._id} className="col-span-2 sm:col-span-1">
                          <label htmlFor={`var-${a._id}`} className="mb-1 block text-sm font-bold text-gray-700">{a.name}{a.isRequired ? '*' : ''}</label>
                          <Select
                            inputId={`var-${a._id}`}
                            isMulti
                            options={(a.options || []).map((o) => ({ value: o.value, label: o.name || o.value }))}
                            value={(form.selections[a.name] || []).map((v) => ({ value: v, label: a.options?.find((o) => o.value === v)?.name || v }))}
                            onChange={(list) => changeSelection(a.name, (list || []).map((o) => o.value))}
                            placeholder={`Choose ${a.name}…`}
                            styles={selectStyles(errors[a.name])}
                          />
                          <Err>{errors[a.name]}</Err>
                        </div>
                      ))}
                      <div className="col-span-2">
                        <Err>{errors.combos}</Err>
                        {form.combos.length > 0 && (
                          <div className="overflow-x-auto border border-gray-200">
                            <table className="min-w-full divide-y divide-gray-200 text-sm">
                              <thead className="bg-gray-50 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                                <tr>
                                  <th className="px-4 py-3">Variant</th>
                                  <th className="w-36 px-4 py-3">Price (₹)</th>
                                  <th className="w-32 px-4 py-3">Stock</th>
                                  <th className="w-24 px-4 py-3">Photo</th>
                                  <th className="w-20 px-4 py-3"><span className="sr-only">Remove</span></th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-200 bg-white">
                                {form.combos.map((c, index) => (
                                  <tr key={c.key}>
                                    <td className="px-4 py-3">
                                      <div className="flex items-center gap-2">
                                        {Object.entries(c.attrs).filter(([k]) => k.toLowerCase().startsWith('colo')).map(([k, v]) => (
                                          <span key={k} className="h-4 w-4 shrink-0 rounded border border-gray-300" style={{ backgroundColor: String(v).toLowerCase() }} />
                                        ))}
                                        <span className="text-gray-800">{comboLabel(c.attrs)}</span>
                                      </div>
                                      {initial.combos.every((o) => o.key !== c.key) && <span className="mt-0.5 inline-block rounded bg-indigo-50 px-1.5 text-[11px] text-indigo-700">New</span>}
                                    </td>
                                    <td className="px-4 py-3">
                                      <input type="number" min="0" step="0.01" inputMode="decimal" aria-label={`Price for ${comboLabel(c.attrs)}`}
                                        className={`block w-full border ${errors[`combo_${c.key}_price`] ? 'border-red-500' : 'border-gray-300'} p-2 text-sm`}
                                        value={c.price} onChange={(e) => { changeCombo(c.key, { price: e.target.value }); clearError(`combo_${c.key}_price`); }} />
                                      <Err>{errors[`combo_${c.key}_price`]}</Err>
                                      <YouReceiveLine estimate={payout.data?.estimates?.[index] || null} />
                                    </td>
                                    <td className="px-4 py-3">
                                      <input type="number" min="0" step="1" inputMode="numeric" aria-label={`Stock for ${comboLabel(c.attrs)}`}
                                        className={`block w-full border ${errors[`combo_${c.key}_stock`] ? 'border-red-500' : 'border-gray-300'} p-2 text-sm`}
                                        value={c.stock} onChange={(e) => { changeCombo(c.key, { stock: e.target.value }); clearError(`combo_${c.key}_stock`); }} />
                                      <Err>{errors[`combo_${c.key}_stock`]}</Err>
                                    </td>
                                    <td className="px-4 py-3">
                                      <label className="block cursor-pointer" title="Change the variant photo">
                                        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={comboBusy[c.key]}
                                          onChange={(e) => e.target.files?.[0] && comboPhoto(c.key, e.target.files[0])} />
                                        {comboBusy[c.key] ? (
                                          <span className="flex h-12 w-12 items-center justify-center rounded bg-gray-100"><Spinner size={16} /></span>
                                        ) : c.images?.[0] ? (
                                          <S3Image src={c.images[0]} alt="" width={48} height={48} className="h-12 w-12 overflow-hidden rounded" />
                                        ) : (
                                          <span className="flex h-12 w-12 items-center justify-center rounded bg-gray-100 text-xs text-gray-400">Upload</span>
                                        )}
                                      </label>
                                      <Err>{errors[`combo_${c.key}_image`]}</Err>
                                    </td>
                                    <td className="px-4 py-3">
                                      <button type="button" className="text-sm text-red-600 hover:text-red-900 !px-0" onClick={() => removeCombo(c.key)}>Remove</button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </Section>

                <Section title="Shipping" hint="Sets the Oykloom delivery fee taken from each sale.">
                  <div className="col-span-2 sm:col-span-1">
                    <label htmlFor="weight" className="mb-1 block text-sm font-bold text-gray-700">Packed weight (grams)</label>
                    <input id="weight" type="number" min="0" step="1" inputMode="decimal" className={inputCls(errors.weight)} value={form.weight}
                      onChange={(e) => { set({ weight: e.target.value }); clearError('weight'); }} placeholder="e.g. 500" />
                    {errors.weight ? <Err>{errors.weight}</Err> : <p className="mt-1 text-xs text-gray-500">Sets what the buyer pays for standard delivery: ₹49 up to 500 g, +₹25 per extra 500 g.</p>}
                  </div>
                  {!form.hasVariations && (
                    <PayoutBreakdown
                      className="col-span-2"
                      estimate={payout.data?.estimates?.[0] || null}
                      meta={payout.data}
                      loading={payout.loading}
                      error={payout.error}
                    />
                  )}
                </Section>
              </div>

              <div className="mt-8 flex flex-col gap-3 border-t border-gray-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-gray-600" aria-live="polite">
                  {!dirty ? 'No unsaved changes.'
                    : status === 'published' && contentDirty ? <span className="text-amber-700">These changes are checked again before they go live. Most are live within a minute.</span>
                      : status === 'published' ? 'Price and stock changes reach buyers within about a minute.'
                        : (status === 'draft' || status === 'varification_failed') ? 'Saving sends the listing for review. It goes live by itself when everything is in order.'
                          : 'You have unsaved changes.'}
                </p>
                <div className="flex gap-2">
                  <Link href={LISTINGS} className="inline-flex items-center border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
                    {dirty ? 'Cancel' : 'Back to listings'}
                  </Link>
                  <button type="submit" disabled={saving || photoBusy > 0 || mainBusy || docBusy || Object.values(comboBusy).some(Boolean)}
                    className="inline-flex items-center gap-2 border border-blue-700 bg-blue-700 !px-4 !py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60">
                    {saving && <Spinner size={14} className="text-white" />}
                    {saving ? 'Saving…' : (status === 'draft' || status === 'varification_failed') ? 'Save & publish' : 'Save changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>

        {/* Photos */}
        <aside className="w-full shrink-0 lg:w-80">
          <div className="rounded-lg border border-gray-300 bg-white p-5 lg:sticky lg:top-4">
            <MainPhoto
              src={form.photos[0]}
              check={photoChecks[form.photos[0]]}
              busy={mainBusy}
              disabled={saving}
              error={errors.photos}
              onPick={setMainPhoto}
              onRemove={() => removePhoto(0)}
              other={whiteOther > 0 ? whiteOther : null}
              onUseOther={movePhotoFirst}
            />

            <h4 className="mt-6 text-sm font-semibold text-gray-800">More photos</h4>
            <p className="mb-3 mt-0.5 text-xs text-gray-500">The back, close-ups, the product in use, in any setting. Up to {MAX_PHOTOS - 1}.</p>
            <div className="grid grid-cols-3 gap-2">
              {form.photos.slice(1).map((src, n) => {
                const i = n + 1;
                return (
                  <div key={src} className="group relative aspect-square overflow-hidden rounded-lg border border-gray-200 bg-white">
                    <S3Image src={src} alt={`Photo ${i + 1}`} width={140} height={140} className="h-full w-full" />
                    <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-black/55 p-0.5">
                      <button type="button" onClick={() => movePhotoFirst(i)} title="Use as the main photo" aria-label={`Use photo ${i + 1} as the main photo`}
                        className="rounded !p-1 text-white hover:bg-white/20">
                        <Icon icon="mdi:star-outline" width="16" />
                      </button>
                      <button type="button" onClick={() => removePhoto(i)} title="Remove this photo" aria-label={`Remove photo ${i + 1}`}
                        className="rounded !p-1 text-white hover:bg-white/20">
                        <Icon icon="mdi:trash-can-outline" width="16" />
                      </button>
                    </div>
                  </div>
                );
              })}
              {Array.from({ length: photoBusy }).map((_, i) => (
                <div key={`busy-${i}`} className="flex aspect-square items-center justify-center rounded-lg border border-dashed border-gray-300 bg-gray-50"><Spinner /></div>
              ))}
              {form.photos.length + photoBusy < MAX_PHOTOS && (
                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 text-center text-xs text-gray-500 focus-within:ring-2 focus-within:ring-primary hover:border-primary hover:text-primary">
                  <span className="text-2xl leading-none">+</span>
                  Add photos
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only"
                    onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
                </label>
              )}
            </div>
            {photoError && <p className="mt-2 text-sm text-red-600">{photoError}</p>}
            {status === 'published' && <p className="mt-3 text-xs text-gray-500">Photo changes are checked automatically before they go live.</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}
