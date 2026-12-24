import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  trailingSlash: false,

  // Ensure sharp + libvips native binaries are included in the
  // serverless bundle for /api/upload (fixes 500 on Vercel).
  outputFileTracingIncludes: {
    '/api/upload': [
      './node_modules/sharp/**/*',
      './node_modules/@img/**/*',
    ],
  },

  images: {
    // Cache transformed images for 30 days instead of the default (60 seconds).
    // This is the #1 cause of high transformation counts — the same image variant
    // gets re-transformed repeatedly instead of being served from cache.
    minimumCacheTTL: 2592000,

    // Only generate WebP (not AVIF + WebP). AVIF would double the transformation count.
    formats: ['image/webp'],

    // Reduce device breakpoints from 8 defaults to 4.
    // Fewer sizes = fewer transformations per image.
    deviceSizes: [640, 1080, 1920, 3840],

    // Reduce inline image sizes from 8 defaults to 4.
    imageSizes: [32, 64, 128, 256],

    remotePatterns: [
      {
        protocol: "https",
        hostname: "qootzfndochmcoijnwxf.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "https",
        hostname: "cdn.nimart.ng",
      },
    ],
  },

  async redirects() {
    return [
      {
        source: '/marketplace',
        destination: '/search',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;