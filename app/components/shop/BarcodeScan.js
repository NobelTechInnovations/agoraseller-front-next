'use client';

import { useEffect, useRef, useState } from 'react';

/** Camera barcode scan where the browser supports it (Chrome on Android); else type the number. */
export default function BarcodeScan({ onCode, onClose }) {
  const video = useRef(null);
  const [msg, setMsg] = useState('Point the camera at the barcode');
  useEffect(() => {
    let stream;
    let stop = false;
    (async () => {
      if (typeof window === 'undefined' || !('BarcodeDetector' in window)) { setMsg('This phone’s browser can’t scan. Type the number under the bars instead.'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.current.srcObject = stream;
        await video.current.play();
        const detector = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
        while (!stop) {
          const codes = await detector.detect(video.current).catch(() => []);
          if (codes[0]?.rawValue) { onCode(codes[0].rawValue); return; }
          await new Promise((r) => setTimeout(r, 300));
        }
      } catch {
        setMsg('Camera not available. Type the number under the bars instead.');
      }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [onCode]);
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-label="Scan barcode">
      <div className="bg-white rounded-xl p-4 w-full max-w-sm">
        <video ref={video} className="w-full rounded bg-black aspect-video" muted playsInline />
        <p className="text-sm text-gray-700 mt-2">{msg}</p>
        <button type="button" onClick={onClose} className="mt-3 w-full min-h-11 rounded-lg border border-gray-300">Close</button>
      </div>
    </div>
  );
}
