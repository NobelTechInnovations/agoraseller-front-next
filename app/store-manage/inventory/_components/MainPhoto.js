'use client';

import { AlertTriangle, Check, ImagePlus } from 'lucide-react';
import S3Image from '../../../components/S3Image';
import { Spinner } from '../../../components/ui/Loader';

const SMALLEST = 300; // px on the longest side: the review sends smaller ones back
const GOOD = 1000;

/**
 * The main photo has its own place: it is the one buyers see in search, on
 * product cards and first on the product page. It should be on white; any other
 * photo is taken too, with a warning.
 *
 * src: the photo (stored or a preview) · check: { white, width, height } or null when not known
 * other: the place of another photo that is on white, offered instead of this one
 */
export default function MainPhoto({ src, check, busy = false, disabled = false, error, onPick, onRemove, other = null, onUseOther }) {
  const white = check?.white ?? null;
  const side = Math.max(check?.width || 0, check?.height || 0);
  const picker = (
    <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy || disabled}
      onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) onPick(file); }} />
  );

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-lg font-medium text-gray-800">Main photo</h4>
        {src && white === true && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700"><Check size={14} aria-hidden /> White background</span>
        )}
      </div>
      <p className="mb-3 mt-0.5 text-xs text-gray-500">
        Buyers see this one in search results. Show the whole product on a plain white background, {GOOD} × {GOOD} pixels or more.
      </p>

      {src ? (
        <div className="relative aspect-square overflow-hidden rounded-lg border border-gray-300 bg-white">
          <S3Image src={src} alt="Main photo" width={320} height={320} className="h-full w-full" />
          {busy && <div className="absolute inset-0 flex items-center justify-center bg-white/70"><Spinner size={24} /></div>}
          <div className="absolute inset-x-2 bottom-2 flex gap-2">
            <label className={`rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-800 shadow-sm ${busy || disabled ? 'opacity-60' : 'cursor-pointer hover:bg-gray-50'} focus-within:ring-2 focus-within:ring-primary`}>
              Change{picker}
            </label>
            {onRemove && (
              <button type="button" onClick={onRemove} disabled={busy || disabled} className="rounded-md border border-gray-300 bg-white !px-3 !py-1.5 !text-xs font-medium text-gray-800 shadow-sm hover:bg-gray-50 disabled:opacity-60">
                Remove
              </button>
            )}
          </div>
        </div>
      ) : (
        <label className={`flex aspect-square flex-col items-center justify-center rounded-lg border-2 border-dashed bg-white p-4 text-center text-sm focus-within:ring-2 focus-within:ring-primary ${error ? 'border-red-400 text-red-600' : 'border-gray-300 text-gray-600'} ${busy || disabled ? 'opacity-70' : 'cursor-pointer hover:border-primary hover:bg-gray-50'}`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const file = e.dataTransfer.files?.[0]; if (file && !busy && !disabled) onPick(file); }}>
          {busy ? <Spinner size={24} /> : <ImagePlus size={30} strokeWidth={1.5} className="text-gray-400" aria-hidden />}
          <span className="mt-2 font-medium">{busy ? 'Uploading…' : 'Add the main photo'}</span>
          <span className="mt-0.5 text-xs text-gray-500">JPG, PNG or WebP, up to 5 MB</span>
          {picker}
        </label>
      )}
      {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}

      {src && side > 0 && side < SMALLEST && (
        <p className="mt-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="status">
          This photo is only {check.width} × {check.height} pixels. Use a bigger one, or the product can’t go live.
        </p>
      )}
      {src && white === false && (
        <div className="mt-3 flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
          <div>
            This photo isn’t on a white background. You can keep it, but products with a white main photo show higher in search results.
            {other !== null && (
              <button type="button" onClick={() => onUseOther(other)} className="mt-1.5 block !p-0 text-left font-medium underline">
                Photo {other + 1} is on white. Use it as the main photo
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
