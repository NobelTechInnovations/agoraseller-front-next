/*
 * Is a photo on a white background? The same rule as the server's
 * (services/seller-service/src/services/catalog/mainImage.js) and Oyklane's, so
 * the answer while uploading is the answer after saving: the photo at 96 × 96,
 * the outer 4 pixels on every side, at least 78% of them nearly white.
 */
const EDGE = 96;
const RING = 4;
const WHITE_FROM = 243;
const WHITE_SHARE = 0.78;

const loadImage = (src, cross) => new Promise((resolve, reject) => {
  const img = new Image();
  if (cross) img.crossOrigin = 'anonymous'; // without it the pixels can't be read
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('not an image'));
  img.src = src;
});

/** { white, width, height } for a File or an address; null when the browser can't read it. */
export async function checkBackground(source) {
  const isFile = typeof Blob !== 'undefined' && source instanceof Blob;
  if (!isFile && (typeof source !== 'string' || !source)) return null;
  const url = isFile ? URL.createObjectURL(source) : source;
  try {
    const img = await loadImage(url, !isFile);
    const canvas = document.createElement('canvas');
    canvas.width = EDGE;
    canvas.height = EDGE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, EDGE, EDGE);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, EDGE, EDGE);
    const { data } = ctx.getImageData(0, 0, EDGE, EDGE);
    let white = 0;
    let total = 0;
    for (let y = 0; y < EDGE; y += 1) {
      for (let x = 0; x < EDGE; x += 1) {
        if (x >= RING && x < EDGE - RING && y >= RING && y < EDGE - RING) continue;
        const i = (y * EDGE + x) * 4;
        total += 1;
        if (Math.min(data[i], data[i + 1], data[i + 2]) >= WHITE_FROM) white += 1;
      }
    }
    return { white: white / total >= WHITE_SHARE, width: img.naturalWidth, height: img.naturalHeight };
  } catch {
    return null;
  } finally {
    if (isFile) URL.revokeObjectURL(url);
  }
}
