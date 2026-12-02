/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com', pathname: '/**' },
      {
        protocol: process.env.BACKEND_PROTOCOL || 'https',
        hostname: process.env.BACKEND_HOSTNAME || 'localhost',
        pathname: '/uploads/**',
      },
    ],
  },
  compress: true,
};

module.exports = nextConfig;
