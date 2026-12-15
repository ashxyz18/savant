/** @type {import('next').NextConfig} */
const nextConfig = {
  // The frontend is deployed as a static export to S3 + CloudFront
  // (.github/workflows/deploy-frontend.yml syncs frontend/out). Without
  // `output: 'export'` that folder is never created and every deploy fails
  // silently at the sync step, leaving the live site on an old build.
  // The app is fully client-rendered (all data comes from the Render API),
  // so a static export is safe here.
  output: 'export',
  images: {
    // next/image optimisation needs a server; S3/CloudFront can't provide
    // one, so images are served as-is (they're already remote URLs).
    unoptimized: true,
    remotePatterns: [
      // Cloudinary - multiple subdomains
      { protocol: 'https', hostname: 'res.cloudinary.com', pathname: '/**' },
      { protocol: 'https', hostname: '*.cloudinary.com', pathname: '/**' },
      { protocol: 'https', hostname: 'images.ctfassets.net', pathname: '/**' },
      { protocol: 'https', hostname: '*.res.cloudinary.com', pathname: '/**' },
      // R2 public bucket (product images live here)
      { protocol: 'https', hostname: '*.r2.dev', pathname: '/**' },
      // Backend uploads
      {
        protocol: 'https',
        hostname: 'savant-backend-kgxl.onrender.com',
        pathname: '/uploads/**',
      },
      // Local development
      {
        protocol: 'http',
        hostname: 'localhost',
        pathname: '/uploads/**',
      },
      {
        protocol: 'https',
        hostname: 'localhost',
        pathname: '/uploads/**',
      },
      // Allow any HTTPS for fallback (use with caution - only if needed)
      // { protocol: 'https', hostname: '**' },
    ],
    deviceSizes: [320, 420, 640, 768, 1024, 1280, 1536, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 31536000,
    dangerouslyAllowSVG: false,
  },
  compress: true,
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
};

module.exports = nextConfig;
