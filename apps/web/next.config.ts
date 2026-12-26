import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@krikbuzz/contracts', '@krikbuzz/shared'],
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
};

export default nextConfig;
