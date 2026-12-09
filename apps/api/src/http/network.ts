import type { Context } from 'hono';
import { networkKeyHash } from '../server/security/network-key.ts';
import type { AppEnv } from './types.ts';

/**
 * The network a client address belongs to, as counters and quotas see it
 * (security N-4): an IPv4 address stays as it is; an IPv6 address becomes
 * its /64 prefix, the block one subscriber usually holds; an IPv4-mapped
 * IPv6 address becomes the IPv4 address. Anything unparsable is returned
 * unchanged (Cloudflare sets the header, the client cannot).
 */
export function networkOf(ip: string): string {
  if (!ip.includes(':')) return ip;
  let host: string;
  try {
    // The URL parser validates the address and prints it lower-case, compressed, in hex.
    host = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  } catch {
    return ip;
  }
  const [left = '', right] = host.split('::');
  const head = left === '' ? [] : left.split(':');
  const tail = right === undefined || right === '' ? [] : right.split(':');
  const groups =
    right === undefined
      ? head
      : [...head, ...Array.from({ length: 8 - head.length - tail.length }, () => '0'), ...tail];
  if (groups.slice(0, 5).every((group) => group === '0') && groups[5] === 'ffff') {
    const [high = 0, low = 0] = groups.slice(6).map((group) => Number.parseInt(group, 16));
    return [Math.trunc(high / 256), high % 256, Math.trunc(low / 256), low % 256].join('.');
  }
  return `${groups.slice(0, 4).join(':')}::/64`;
}

/** The caller's network: the counter key for anonymous callers. Never logged or stored raw. */
export function clientNetwork(c: Context<AppEnv>): string {
  return networkOf(c.req.header('cf-connecting-ip') ?? 'no-client-ip');
}

/** The caller's network as stored for quotas: keyed, never the raw address. */
export function clientNetworkHash(c: Context<AppEnv>): Promise<Uint8Array<ArrayBuffer>> {
  return networkKeyHash(c.get('config').BETTER_AUTH_SECRET, clientNetwork(c));
}
