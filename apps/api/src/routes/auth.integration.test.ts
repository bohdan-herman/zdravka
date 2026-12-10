import { ApiErrorBody } from '@zdravka/contracts';
import { SELF } from 'cloudflare:test';
import { afterAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { nextIp, sameNetwork } from '../test/api.ts';
import { BASE, signInAnonymously } from '../test/auth.ts';
import { testPrisma } from '../test/db.ts';
import { claimForNetwork } from '../test/quota.ts';

const Session = z.object({ user: z.object({ id: z.uuid(), isAnonymous: z.boolean() }) }).nullable();

async function getSession(token: string) {
  const res = await SELF.fetch(`${BASE}/api/auth/get-session`, {
    headers: { authorization: `Bearer ${token}` },
  });
  expect(res.status).toBe(200);
  return Session.parse(await res.json());
}

function signIn(ip: string) {
  return SELF.fetch(`${BASE}/api/auth/sign-in/anonymous`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
    body: '{}',
  });
}

/** M0.7 spike C — Better Auth anonymous + bearer with the Prisma adapter (ADR-0006). */
describe('staff device auth', () => {
  const prisma = testPrisma();
  const userIds: string[] = [];
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  it('creates an anonymous account with a UUID id and returns a bearer token', async () => {
    const { token, user } = await signInAnonymously(nextIp());
    userIds.push(user.id);

    expect(user.isAnonymous).toBe(true);
    expect((await getSession(token))?.user.id).toBe(user.id);
  });

  it('stores neither a password nor an IP address', async () => {
    const { user } = await signInAnonymously(nextIp());
    userIds.push(user.id);

    const sessions = await prisma.session.findMany({ where: { userId: user.id } });
    expect(sessions).toHaveLength(1);
    // Better Auth writes an empty string when IP tracking is disabled.
    expect(sessions[0]?.ipAddress ?? '').toBe('');
    expect(await prisma.account.count({ where: { userId: user.id, password: { not: null } } })).toBe(0);
  });

  it('ignores a forged bearer token', async () => {
    expect(await getSession('forged-session-token.forged-signature')).toBeNull();
  });

  it('rejects the raw session token as stored in the database (signature required)', async () => {
    const { token, rawToken, user } = await signInAnonymously(nextIp());
    userIds.push(user.id);

    const stored = await prisma.session.findFirstOrThrow({ where: { userId: user.id } });
    expect(stored.token).toBe(rawToken);
    expect(token).not.toBe(rawToken);
    expect(await getSession(rawToken)).toBeNull();
    expect((await getSession(token))?.user.id).toBe(user.id);
  });

  it('invalidates the session on the server at sign-out', async () => {
    const { token, user } = await signInAnonymously(nextIp());
    userIds.push(user.id);

    const res = await SELF.fetch(`${BASE}/api/auth/sign-out`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: '{}',
    });
    expect(res.status).toBe(200);
    expect(await getSession(token)).toBeNull();
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it('counts every auth endpoint against RL_API per network (L-11)', async () => {
    const ip = nextIp();
    const ok = () => SELF.fetch(`${BASE}/api/auth/ok`, { headers: { 'cf-connecting-ip': ip } });
    for (let i = 0; i < 300; i++) expect((await ok()).status).toBe(200);
    expect((await ok()).status).toBe(429);
  });

  it('limits anonymous sign-in to 5 per minute per /64 network (RL_AUTH, N-4)', async () => {
    const ip = nextIp();
    for (let i = 0; i < 5; i++) userIds.push((await signInAnonymously(ip)).user.id);

    // Another address of the same IPv6 /64 shares the counter.
    const res = await signIn(sameNetwork(ip));
    expect(res.status).toBe(429);
    expect(ApiErrorBody.parse(await res.json()).error.code).toBe('rate_limited');
  });

  it('limits anonymous sign-ups per network a day, keyed like the Worker keys it (N-2)', async () => {
    const ip = nextIp();
    await claimForNetwork(sameNetwork(ip), 'sign_up', 30);

    const res = await signIn(ip);
    expect(res.status).toBe(429);
    expect(ApiErrorBody.parse(await res.json()).error.code).toBe('quota_exceeded');
    // Another network is not affected.
    userIds.push((await signInAnonymously(nextIp())).user.id);
  });
});
