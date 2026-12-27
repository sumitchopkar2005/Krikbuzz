import type { NextConfig } from 'next';

// Keep the refresh cookie first-party on Vercel. WebSockets still go directly to Render.
const proxyAuth = process.env.VERCEL === '1' || process.env.PROXY_AUTH === 'true';
const api = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '');
if (proxyAuth && (!api || new URL(api).origin !== api ||
    (!api.startsWith('https://') && !(process.env.VERCEL !== '1' && /^http:\/\/localhost:\d+$/.test(api))))) {
  throw new Error('Set NEXT_PUBLIC_API_URL to the HTTPS API origin without a path');
}

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_PROXY_AUTH: String(proxyAuth) },
  async rewrites() {
    return proxyAuth ? [{ source: '/api/auth/:path*', destination: `${api}/api/auth/:path*` }] : [];
  },
  transpilePackages: ['@krikbuzz/contracts', '@krikbuzz/shared'],
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
};

export default nextConfig;
