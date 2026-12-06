import type { NextConfig } from 'next';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API_URL = process.env.API_URL ?? 'http://127.0.0.1:3001';

const config: NextConfig = {
  poweredByHeader: false,
  // Keep the development badge away from the sign-out button in the sidebar.
  devIndicators: { position: 'bottom-right' },
  // Extra hosts allowed to load dev assets, e.g. DEV_ORIGINS=*.trycloudflare.com when sharing through a tunnel.
  allowedDevOrigins: process.env.DEV_ORIGINS?.split(',').map((origin) => origin.trim()),
  turbopack: { root: join(dirname(fileURLToPath(import.meta.url)), '..') },
  // Same-origin proxy: the browser only talks to the web app, so the session cookie stays first-party.
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${API_URL}/v1/:path*` }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
        ],
      },
    ];
  },
};

export default config;
