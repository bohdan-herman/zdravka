import type { NextConfig } from 'next';

/**
 * Static export served as Workers Static Assets (ADR-0002): no SSR, no Next
 * server at runtime. Security headers come from `out/_headers`
 * (scripts/write-headers.ts) because `headers()` is not available in export.
 */
const config: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
  reactStrictMode: true,
  // Workspace packages ship TypeScript sources.
  transpilePackages: ['@zdravka/contracts', '@zdravka/domain'],
  poweredByHeader: false,
};

export default config;
