'use client';

import { useJsApiLoader } from '@react-google-maps/api';

// One loader configuration for every map in the panel: Google's loader
// refuses to load twice with different options.
const LIBRARIES = ['places'];
const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';

/** { isLoaded, loadError } — pages fall back to plain fields when the map can't load. */
export function useGoogleMaps() {
  const { isLoaded, loadError } = useJsApiLoader({
    id: 'oykloom-google-maps',
    googleMapsApiKey: API_KEY,
    libraries: LIBRARIES,
  });
  if (!API_KEY) return { isLoaded: false, loadError: new Error('Google Maps key is not set') };
  return { isLoaded, loadError };
}
