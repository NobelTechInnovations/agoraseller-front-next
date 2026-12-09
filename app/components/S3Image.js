'use client';

import { useState, useEffect } from 'react';

/**
 * A stored photo by its public link. Uploads are stored by the API and come back
 * as public URLs, so nothing here signs links or needs storage keys.
 * A missing or broken photo shows fallbackSrc.
 */
const S3Image = ({
  src: rawSrc,
  alt,
  width = 150,
  height = 150,
  className = '',
  fallbackSrc = 'https://www.svgrepo.com/show/508699/landscape-placeholder.svg',
  objectFit = 'cover'
}) => {
  // Some callers pass an image record ({ url }) instead of a URL.
  const src = typeof rawSrc === 'string' ? rawSrc.trim() : (rawSrc?.url || '');
  const [loadedSrc, setLoadedSrc] = useState(null);
  const [failedSrc, setFailedSrc] = useState(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const failed = !src || failedSrc === src;
  const loading = !failed && loadedSrc !== src;
  const spinner = (
    <div className="absolute inset-0 flex items-center justify-center bg-gray-100">
      <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
    </div>
  );

  // Until the page is interactive, so load and error events are never missed.
  if (!mounted) {
    return (
      <div className={`relative ${className}`} style={{ width, height }}>
        {spinner}
      </div>
    );
  }

  return (
    <div className={`relative ${className}`}>
      {loading && spinner}
      <img
        src={failed ? fallbackSrc : src}
        alt={alt || 'Product image'}
        width={width}
        height={height}
        className={`${loading ? 'opacity-0' : 'opacity-100'} transition-opacity duration-200`}
        style={{
          objectFit: 'contain',
          width: '100%',
          height: '100%'
        }}
        onError={() => setFailedSrc(src)}
        onLoad={() => setLoadedSrc(src)}
      />
    </div>
  );
};

export default S3Image;
