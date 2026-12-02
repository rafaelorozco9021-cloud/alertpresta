/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  eslint: {
    // El lint se ejecuta aparte con `npm run lint`.
    ignoreDuringBuilds: true,
  },
};

module.exports = nextConfig;
