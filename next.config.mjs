/** @type {import('next').NextConfig} */
const nextConfig = {
  compress: false, // Caddy packs the answers (Brotli); it leaves alone what is packed already
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'seller-app-product.s3.eu-north-1.amazonaws.com' },
      { protocol: 'https', hostname: '**.amazonaws.com' },
      { protocol: 'https', hostname: 'via.placeholder.com' },
      { protocol: 'https', hostname: 'placehold.co' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
    ],
  },
};

export default nextConfig;
