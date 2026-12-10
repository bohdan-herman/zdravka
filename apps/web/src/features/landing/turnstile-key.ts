/**
 * The site key is public. The widget `zdravka` covers exactly the deployed
 * hosts, so they get its real key; anywhere else (local dev, e2e) gets
 * Cloudflare's always-pass test key. Chosen at runtime, so no build step can
 * ship the wrong key (a build without the env once did). An explicit
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY still wins.
 */
const DEPLOYED_SITE_KEY = '0x4AAAAAAGnjNHTmOXKcVncG';
const DEPLOYED_HOSTS = new Set([
  'zdravka.bohdan-herman.workers.dev',
  'zdravka-preview.bohdan-herman.workers.dev',
]);
const TEST_SITE_KEY = '1x00000000000000000000AA';
const CONFIGURED_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

export function siteKeyFor(hostname: string): string {
  if (CONFIGURED_SITE_KEY !== undefined && CONFIGURED_SITE_KEY !== '') return CONFIGURED_SITE_KEY;
  return DEPLOYED_HOSTS.has(hostname) ? DEPLOYED_SITE_KEY : TEST_SITE_KEY;
}
