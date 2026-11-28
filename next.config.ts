import type { NextConfig } from 'next';

const arrSecurityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Subida local de replays vía Server Action (en Vercel se usa subida directa a Blob).
    serverActions: { bodySizeLimit: '105mb' },
    proxyClientMaxBodySize: '105mb',
  },
  serverExternalPackages: ['@electric-sql/pglite'],
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'ddragon.leagueoflegends.com' }],
  },
  async headers() {
    return [{ source: '/:path*', headers: arrSecurityHeaders }];
  },
};

export default nextConfig;
