'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import axiosInstance from '../../utils/axios';
import { apiError } from '../../utils/apiError';
import { currentPosition } from '../../utils/geolocation';
import { completeBusinessProfile } from '../../services/api';
import { useSellerProfile } from '../../components/onboarding/useSellerProfile';
import OnboardingShell, { Field, FormError, Note, inputClass } from '../../components/onboarding/OnboardingShell';
import { Spinner } from '../../components/ui/Loader';

const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]{3}$/;

const savedPoint = (business) => {
  const c = business?.location?.coordinates;
  return Array.isArray(c) && c.length === 2 && !(Number(c[0]) === 0 && Number(c[1]) === 0) ? { latitude: Number(c[1]), longitude: Number(c[0]), from: 'saved' } : null;
};

export default function BusinessDetailsPage() {
  const router = useRouter();
  const { profile, error: loadError, reload } = useSellerProfile('/onboarding/business-details');
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(null); // 'gps' | 'find' | 'save'
  const [point, setPoint] = useState(null); // { latitude, longitude, accuracy?, from }
  const [placeNote, setPlaceNote] = useState(null); // { tone: 'ok' | 'warn' | 'error', text }

  useEffect(() => {
    if (!profile || form) return;
    const b = profile.business_details || {};
    const docs = b.documents || {};
    setForm({
      name: b.business_name || '',
      address: b.business_address || '',
      pincode: b.pincode || '',
      idType: docs.tax_id ? 'gst' : 'pan',
      idNumber: docs.tax_id || docs.pan || '',
    });
    setPoint(savedPoint(b));
  }, [profile, form]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const mapLine = useRef(''); // the address line last filled in from the map
  const fillFromMap = ({ line, pincode }) => {
    mapLine.current = line;
    set({ address: line, ...(pincode ? { pincode } : {}) });
    setErrors((e) => ({ ...e, address: null, pincode: null }));
  };

  // The address at the seller's own position. The map knows the street, not the shop number.
  const useMyLocation = async () => {
    setBusy('gps');
    setPlaceNote(null);
    try {
      const here = await currentPosition();
      const res = await axiosInstance.post('/v1/seller/accounts/place/reverse', here);
      const place = res.data?.data || {};
      const rough = here.accuracy > 1000; // a desktop without GPS: good enough for the area, not for the shop's point
      if (!rough) setPoint({ ...here, from: 'gps' });
      const line = place.address && place.pincode ? place.address.replace(new RegExp(`\\s*${place.pincode}$`), '') : place.address;
      // An address the seller typed stays; the map's one is offered next to it.
      const typed = form.address.trim().length >= 12 && form.address.trim() !== mapLine.current;
      if (rough) {
        setPlaceNote({ tone: 'warn', text: `This device only knows your location to about ${Math.round(here.accuracy / 1000)} km. Check the address, or open this page on your phone at the shop.`, offer: typed ? { line, pincode: place.pincode } : null });
        if (!typed && line) fillFromMap({ line, pincode: place.pincode });
      } else if (!line) {
        setPlaceNote({ tone: 'warn', text: 'Your location is saved, but the map doesn’t know its address. Type the address below.' });
      } else if (typed) {
        setPlaceNote({ tone: 'ok', text: `Map point set where you are now. The map calls it: ${place.address}.`, offer: { line, pincode: place.pincode } });
      } else {
        fillFromMap({ line, pincode: place.pincode });
        setPlaceNote({
          tone: place.pincode && place.pincode_sure ? 'ok' : 'warn',
          text: !place.pincode ? 'Address found. Add your shop number at the start, and the pincode.'
            : place.pincode_sure ? 'Address found. Add your shop number or building at the start.'
              : 'Address found. Add your shop number at the start, and check that the pincode is right.',
        });
      }
    } catch (err) {
      setPlaceNote({ tone: 'error', text: err?.response ? apiError(err, 'Could not look up the address') : err.message });
    } finally {
      setBusy(null);
    }
  };

  // The map point for a typed address.
  const findOnMap = async () => {
    setBusy('find');
    setPlaceNote(null);
    try {
      const res = await axiosInstance.post('/v1/seller/accounts/place/find', { address: form.address, pincode: form.pincode });
      const place = res.data?.data || {};
      setPoint({ latitude: place.latitude, longitude: place.longitude, from: place.source });
      setPlaceNote(place.source === 'address'
        ? { tone: 'ok', text: `Found on the map: ${place.address || place.label}.` }
        : { tone: 'warn', text: `The map only knows the area (${place.label || form.pincode}). At the shop, press “Use my current location” for the exact spot, or move the pin later in Profile ▸ Delivery area.` });
      if (!form.pincode && place.pincode) set({ pincode: place.pincode });
    } catch (err) {
      setPlaceNote({ tone: 'error', text: apiError(err, 'Could not find this address') });
    } finally {
      setBusy(null);
    }
  };

  const validate = () => {
    const e = {};
    if (form.name.trim().length < 2) e.name = 'Add your shop or business name.';
    if (form.address.trim().length < 12) e.address = 'Write the full address: shop number, street, area and city.';
    if (!/^[1-9]\d{5}$/.test(form.pincode)) e.pincode = 'The pincode has 6 digits.';
    const id = form.idNumber.replace(/[\s-]+/g, '').toUpperCase();
    if (form.idType === 'pan' && !PAN.test(id)) e.idNumber = 'A PAN has 10 characters, like ABCPE1234F.';
    if (form.idType === 'gst' && !GSTIN.test(id)) e.idNumber = 'A GSTIN has 15 characters, like 27ABCPE1234F1ZB.';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const save = async () => {
    if (!validate()) return;
    setBusy('save');
    try {
      const id = form.idNumber.replace(/[\s-]+/g, '').toUpperCase();
      await completeBusinessProfile({
        business_name: form.name.trim(),
        business_address: form.address.trim(),
        pincode: form.pincode,
        documents: form.idType === 'pan' ? { pan: id } : { tax_id: id },
        ...(point ? { latitude: point.latitude, longitude: point.longitude } : {}),
      });
      router.push((profile?.bank_details || []).length ? '/onboarding/thank-you' : '/onboarding/bank-details');
    } catch (err) {
      setErrors({ form: apiError(err, 'Could not save the details. Try again.') });
    } finally {
      setBusy(null);
    }
  };

  const tone = { ok: 'border-green-200 bg-green-50 text-green-800', warn: 'border-amber-200 bg-amber-50 text-amber-900', error: 'border-red-200 bg-red-50 text-red-700' };

  return (
    <OnboardingShell
      step="business"
      title="Business details"
      loading={!form}
      error={loadError}
      onRetry={reload}
      aside={(
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-gray-800">What happens with these details</h2>
          <Note title="Checked straight away">When everything matches, your account is approved by itself. If something is missing or looks mistyped, we tell you exactly what to change.</Note>
          <Note title="PAN or GSTIN">
            <p><b>GSTIN:</b> use the one registered in the state you send goods from.</p>
            <p className="mt-1"><b>PAN:</b> for sellers who don’t have a GST registration.</p>
          </Note>
          <Note title="Your shop on the map">Buyers near your shop see your products first, and local drivers collect orders from this point.</Note>
        </div>
      )}
    >
      {form && (
        <div className="space-y-4">
          <FormError>{errors.form}</FormError>

          <Field id="business-name" label="Shop or business name *" error={errors.name}>
            <input id="business-name" type="text" value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={120} autoComplete="organization" className={inputClass(errors.name)} />
          </Field>

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-gray-800">Shop or warehouse address *</p>
              <button type="button" onClick={useMyLocation} disabled={Boolean(busy)} className="inline-flex items-center gap-1.5 rounded-lg bg-primary !px-3 !py-1.5 text-xs font-medium text-white hover:bg-primary-dark disabled:opacity-60">
                {busy === 'gps' ? <Spinner size={14} className="text-white" /> : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                    <circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" fill="currentColor" /><path strokeLinecap="round" d="M12 2v3m0 14v3M2 12h3m14 0h3" />
                  </svg>
                )}
                {busy === 'gps' ? 'Finding you…' : 'Use my current location'}
              </button>
            </div>

            <Field id="business-address" label="Address" error={errors.address} hint="Shop number, building, street, area, city">
              <textarea id="business-address" value={form.address} onChange={(e) => set({ address: e.target.value })} rows={3} maxLength={400} autoComplete="street-address" className={inputClass(errors.address)} />
            </Field>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <div className="w-40">
                <Field id="pincode" label="Pincode" error={errors.pincode}>
                  <input id="pincode" type="text" inputMode="numeric" value={form.pincode} onChange={(e) => set({ pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })} autoComplete="postal-code" className={inputClass(errors.pincode)} />
                </Field>
              </div>
              <button type="button" onClick={findOnMap} disabled={Boolean(busy) || (form.address.trim().length < 5 && form.pincode.length !== 6)} className="mb-px inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white !px-3 !py-2 text-sm text-gray-800 hover:bg-gray-50 disabled:opacity-60">
                {busy === 'find' && <Spinner size={14} />}
                {busy === 'find' ? 'Looking…' : 'Find this address on the map'}
              </button>
            </div>

            {placeNote && (
              <p className={`mt-3 rounded-lg border px-3 py-2 text-xs ${tone[placeNote.tone]}`} role="status">
                {placeNote.text}
                {placeNote.offer?.line && (
                  <button type="button" onClick={() => { fillFromMap(placeNote.offer); setPlaceNote({ tone: 'ok', text: 'Add your shop number or building at the start.' }); }} className="ml-1.5 !p-0 font-medium underline">Use this address</button>
                )}
              </p>
            )}
            <p className="mt-2 text-xs text-gray-500">
              {point ? (
                <>
                  Map point set{point.from === 'gps' && point.accuracy ? ` (to about ${point.accuracy} m)` : ''}.{' '}
                  <a href={`https://www.google.com/maps?q=${point.latitude},${point.longitude}`} target="_blank" rel="noreferrer" className="font-medium text-primary underline">See it on the map</a>
                </>
              ) : 'No map point yet. If you skip it, we look it up from the address.'}
            </p>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-gray-700">Business identification *</legend>
            <div className="mb-2 flex gap-5">
              {[['pan', 'PAN'], ['gst', 'GSTIN']].map(([id, label]) => (
                <label key={id} className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                  <input type="radio" name="id-type" checked={form.idType === id} onChange={() => set({ idType: id, idNumber: '' })} className="h-4 w-4 accent-primary" />
                  {label}
                </label>
              ))}
            </div>
            <Field id="id-number" label={form.idType === 'pan' ? 'PAN' : 'GSTIN'} error={errors.idNumber} hint={form.idType === 'pan' ? '10 characters, as on the PAN card' : '15 characters, as on the GST certificate'}>
              <input id="id-number" type="text" value={form.idNumber} onChange={(e) => set({ idNumber: e.target.value.toUpperCase().replace(/\s+/g, '') })} maxLength={form.idType === 'pan' ? 10 : 15} autoComplete="off" spellCheck={false} className={`${inputClass(errors.idNumber)} font-mono tracking-wide`} />
            </Field>
          </fieldset>

          <div className="flex justify-between pt-2">
            <Link href="/store-manage" className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Finish later</Link>
            <button type="button" onClick={save} disabled={Boolean(busy)} className="inline-flex items-center gap-2 rounded-lg bg-primary !px-5 !py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-60">
              {busy === 'save' && <Spinner size={14} className="text-white" />}
              {busy === 'save' ? 'Saving…' : 'Save and continue'}
            </button>
          </div>
        </div>
      )}
    </OnboardingShell>
  );
}
