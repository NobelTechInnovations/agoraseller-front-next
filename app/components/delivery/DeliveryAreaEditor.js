'use client';

import { useEffect, useMemo, useState } from 'react';
import { GoogleMap, MarkerF, CircleF } from '@react-google-maps/api';
import { Icon } from '@iconify/react';
import { useGoogleMaps } from '../maps/useGoogleMaps';
import { Spinner } from '../ui/Loader';
import { apiError } from '../../utils/apiError';

/**
 * Same-day delivery area: the store location plus a radius (20-50 km).
 * Buyers inside the circle see the store's products and get same-day
 * delivery by a local driver. Buyers outside can still order; those orders
 * ship by Oykloom standard delivery.
 *
 * Used by the seller profile (location + radius) and the admin zone page
 * (`admin`: also the on/off switch and the status).
 */
const INDIA = { lat: 22.9734, lng: 78.6569 };
const round6 = (n) => Math.round(Number(n) * 1e6) / 1e6;

function validPoint(lat, lng) {
  const a = Number(lat);
  const b = Number(lng);
  if (lat === '' || lng === '' || !Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (Math.abs(a) > 90 || Math.abs(b) > 180 || (a === 0 && b === 0)) return null;
  return { lat: a, lng: b };
}

function formFrom(area, store, limits) {
  const def = limits?.default_km ?? 20;
  return {
    lat: area?.latitude ?? store?.latitude ?? '',
    lng: area?.longitude ?? store?.longitude ?? '',
    radiusKm: Math.round(area?.radius_km ?? def),
    isActive: area?.is_active ?? true,
    status: area?.status ?? 'active',
  };
}

export function AreaStatus({ area }) {
  let tone = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  let icon = 'mdi:check-circle';
  let text = `Taking same-day orders within ${area?.radius_km} km`;
  if (!area) {
    tone = 'bg-amber-50 text-amber-800 border-amber-200'; icon = 'mdi:map-marker-alert'; text = 'Not set up: nearby buyers can’t see this store yet';
  } else if (area.status === 'suspended') {
    tone = 'bg-red-50 text-red-700 border-red-200'; icon = 'mdi:block-helper'; text = 'Suspended: hidden from local results';
  } else if (area.status === 'inactive') {
    tone = 'bg-gray-100 text-gray-700 border-gray-200'; icon = 'mdi:pause-circle'; text = 'Inactive: hidden from local results';
  } else if (!area.is_active) {
    tone = 'bg-gray-100 text-gray-700 border-gray-200'; icon = 'mdi:pause-circle'; text = 'Paused: same-day orders switched off';
  }
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${tone}`}>
      <Icon icon={icon} width="14" height="14" />
      {text}
    </span>
  );
}

export default function DeliveryAreaEditor({ area, store, limits, onSave, admin = false }) {
  const min = limits?.min_km ?? 20;
  const max = limits?.max_km ?? 50;
  const [form, setForm] = useState(() => formFrom(area, store, limits));
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState(null);
  const { isLoaded, loadError } = useGoogleMaps();

  // A fresh area from the server (after loading or saving) resets the form.
  useEffect(() => { setForm(formFrom(area, store, limits)); }, [area, store, limits]);

  const point = validPoint(form.lat, form.lng);
  const initial = formFrom(area, store, limits);
  const changed = JSON.stringify(form) !== JSON.stringify(initial) || !area;
  const radiusKm = Math.min(Math.max(Number(form.radiusKm) || min, min), max);
  const center = useMemo(() => point || INDIA, [point?.lat, point?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch) => { setMessage(null); setForm((f) => ({ ...f, ...patch })); };
  const moveTo = (latLng) => set({ lat: round6(latLng.lat()), lng: round6(latLng.lng()) });

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setMessage({ type: 'error', text: 'This browser can’t share its location. Enter the coordinates instead.' });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { set({ lat: round6(pos.coords.latitude), lng: round6(pos.coords.longitude) }); setLocating(false); },
      (err) => { setMessage({ type: 'error', text: `Couldn’t read your location (${err.message}). Allow location access or enter the coordinates.` }); setLocating(false); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const save = async () => {
    if (!point) {
      setMessage({ type: 'error', text: 'Set the store location first: use your current location, click the map, or enter latitude and longitude.' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const payload = { latitude: point.lat, longitude: point.lng, radius_km: radiusKm };
      if (admin) { payload.is_active = !!form.isActive; payload.status = form.status; }
      await onSave(payload);
      setMessage({ type: 'success', text: 'Delivery area saved. Buyers see the change within about a minute.' });
    } catch (err) {
      setMessage({ type: 'error', text: apiError(err, 'Could not save the delivery area') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AreaStatus area={area} />
        {store?.business_address && (
          <p className="text-xs text-gray-500">
            <Icon icon="mdi:storefront-outline" className="mr-1 inline" width="14" />
            {store.business_name ? `${store.business_name} · ` : ''}{store.business_address}{store.pincode ? ` · ${store.pincode}` : ''}
          </p>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        {/* Map */}
        <div className="overflow-hidden rounded-lg border border-gray-200 lg:col-span-3">
          {isLoaded && !loadError ? (
            <GoogleMap
              mapContainerStyle={{ width: '100%', height: 340 }}
              center={center}
              zoom={point ? (radiusKm > 28 ? 8 : 9) : 4}
              onClick={(e) => e.latLng && moveTo(e.latLng)}
              options={{ streetViewControl: false, mapTypeControl: false, fullscreenControl: false, clickableIcons: false }}
            >
              {point && (
                <>
                  <MarkerF position={point} draggable onDragEnd={(e) => e.latLng && moveTo(e.latLng)} title="Store location (drag to move)" />
                  <CircleF
                    center={point}
                    radius={radiusKm * 1000}
                    options={{ fillColor: '#0b503d', fillOpacity: 0.08, strokeColor: '#0b503d', strokeOpacity: 0.9, strokeWeight: 1.5, clickable: false }}
                  />
                </>
              )}
            </GoogleMap>
          ) : (
            <div className="flex h-[340px] flex-col items-center justify-center gap-2 bg-gray-50 px-6 text-center text-sm text-gray-500">
              {loadError ? (
                <>
                  <Icon icon="mdi:map-marker-radius-outline" width="36" className="text-gray-400" />
                  <p>The map isn’t available here. Set the location with the button or the fields on the right.</p>
                </>
              ) : (
                <>
                  <Spinner size={28} />
                  <p>Loading map…</p>
                </>
              )}
            </div>
          )}
          {isLoaded && !loadError && (
            <p className="border-t border-gray-100 bg-gray-50 px-3 py-1.5 text-[11px] text-gray-500">Click the map or drag the pin to place the store.</p>
          )}
        </div>

        {/* Controls */}
        <div className="space-y-4 lg:col-span-2">
          <div>
            <p className="mb-1.5 text-sm font-medium text-gray-800">Store location</p>
            <button
              type="button"
              onClick={useMyLocation}
              disabled={locating}
              className="mb-2 inline-flex items-center gap-1.5 rounded-md border border-primary px-3 py-1.5 text-sm text-primary hover:bg-primary-light disabled:opacity-60"
            >
              {locating ? <Spinner size={14} /> : <Icon icon="mdi:crosshairs-gps" width="16" />}
              {locating ? 'Finding you…' : 'Use my current location'}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-gray-600">
                Latitude
                <input
                  type="number" step="any" inputMode="decimal" value={form.lat}
                  onChange={(e) => set({ lat: e.target.value })}
                  className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
                  placeholder="19.0760"
                />
              </label>
              <label className="text-xs text-gray-600">
                Longitude
                <input
                  type="number" step="any" inputMode="decimal" value={form.lng}
                  onChange={(e) => set({ lng: e.target.value })}
                  className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
                  placeholder="72.8777"
                />
              </label>
            </div>
            {(form.lat !== '' || form.lng !== '') && !point && (
              <p className="mt-1 text-xs text-red-600">Latitude must be between -90 and 90, longitude between -180 and 180.</p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-baseline justify-between">
              <p className="text-sm font-medium text-gray-800">Same-day delivery radius</p>
              <span className="text-lg font-semibold text-primary">{radiusKm} km</span>
            </div>
            <input
              type="range" min={min} max={max} step={1} value={radiusKm}
              onChange={(e) => set({ radiusKm: Number(e.target.value) })}
              className="w-full accent-primary"
              aria-label="Delivery radius in km"
            />
            <div className="flex justify-between text-[11px] text-gray-500"><span>{min} km</span><span>{max} km</span></div>
          </div>

          {admin && (
            <div className="space-y-3 rounded-lg border border-gray-200 p-3">
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>
                  <span className="font-medium text-gray-800">Same-day orders</span>
                  <span className="block text-xs text-gray-500">Off hides the store from local results</span>
                </span>
                <input type="checkbox" checked={!!form.isActive} onChange={(e) => set({ isActive: e.target.checked })} className="h-5 w-5 accent-primary" />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-gray-800">Status</span>
                <select value={form.status} onChange={(e) => set({ status: e.target.value })} className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm">
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="suspended">Suspended</option>
                </select>
                <span className="mt-1 block text-xs text-gray-500">Approving or suspending the seller also updates this.</span>
              </label>
            </div>
          )}

          <div className="rounded-lg bg-primary-light p-3 text-xs leading-relaxed text-gray-700">
            Buyers within <b>{radiusKm} km</b> of the store see its products and get <b>same-day delivery</b> by a local driver.
            Buyers farther away can still order; those orders ship by <b>Oykloom standard delivery</b>.
          </div>

          {message && (
            <p className={`rounded-md px-3 py-2 text-sm ${message.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{message.text}</p>
          )}

          <button
            type="button"
            onClick={save}
            disabled={saving || !changed}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving && <Spinner size={16} className="text-white" />}
            {saving ? 'Saving…' : area ? 'Save delivery area' : 'Set up delivery area'}
          </button>
        </div>
      </div>
    </div>
  );
}
