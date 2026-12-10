import { env } from 'cloudflare:test';
import { networkOf } from '../http/network.ts';
import { networkKeyHash } from '../server/security/network-key.ts';
import { testPrisma } from './db.ts';

/**
 * Uses up `count` units of a network quota for the network of `ip`, keyed the
 * way the Worker keys it. A route that hashed anything else (another key,
 * the raw address, a random value) would not see these claims.
 */
export async function claimForNetwork(ip: string, kind: 'demo' | 'camp' | 'sign_up', count: number) {
  const requester = await networkKeyHash(env.BETTER_AUTH_SECRET, networkOf(ip));
  const prisma = testPrisma();
  try {
    for (let i = 0; i < count; i += 1) {
      await prisma.$executeRaw`select app.claim_network_quota(${kind}, ${requester})`;
    }
  } finally {
    await prisma.$disconnect();
  }
}
