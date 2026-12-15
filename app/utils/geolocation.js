/**
 * The browser's position, as exact as the device gives it:
 * { latitude, longitude, accuracy } (accuracy in metres). Tries GPS first and
 * falls back to the rough position when GPS doesn't answer. Rejects with a
 * message the seller can act on.
 */
const ask = (options) => new Promise((resolve, reject) => {
  navigator.geolocation.getCurrentPosition(resolve, reject, options);
});

export async function currentPosition() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) throw new Error('This browser can’t share its location. Type the address instead.');
  if (!window.isSecureContext) throw new Error('The browser shares its location only on a secure (https) page. Type the address instead.');
  let pos;
  try {
    pos = await ask({ enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  } catch (err) {
    if (err?.code === 1) throw new Error('Location is blocked for this site. Allow it from the icon next to the web address, or type the address.');
    try {
      pos = await ask({ enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
    } catch {
      throw new Error('We couldn’t read your location. Type the address instead.');
    }
  }
  return { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy || 0) };
}
