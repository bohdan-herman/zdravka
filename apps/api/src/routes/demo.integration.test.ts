import { CampDto, DemoParentLinkResponse, ParentContextResponse } from '@zdravka/contracts';
import { SELF } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, newStaff, nextIp, sameNetwork, utcDay } from '../test/api.ts';
import { BASE } from '../test/auth.ts';
import type { Tx } from '../server/db/request-context.ts';
import { testPrisma } from '../test/db.ts';
import { claimForNetwork } from '../test/quota.ts';
import { pull } from '../test/sync.ts';

/** M7.1 / M7.2b: demo provisioning, the daily cap and the Turnstile gate. */

const realFetch = globalThis.fetch;
function mockSiteverify(body: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.startsWith('https://challenges.cloudflare.com/')) return Response.json(body);
    return realFetch(input, init);
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

/** A demo camp created through the SQL entry point, as the user set in `tx`. */
function createDemoCampInSql(tx: Tx) {
  return tx.$queryRaw`
    select app.create_camp(gen_random_uuid(), 'Ukázkový tábor', ${utcDay(-130)}::date, ${utcDay(-116)}::date,
                           'Europe/Prague', ${utcDay(60)}::date, true)`;
}

describe('app demo (US-23)', () => {
  it('creates a private demo camp with the caller as medic and syncs ~2,000 changes', async () => {
    const medic = await newStaff();
    const started = Date.now();
    const res = await api(medic, 'POST', '/demo/camps', {});
    expect(res.status).toBe(201);
    const camp = CampDto.parse(await res.json());
    expect(camp.role).toBe('medic');
    expect(camp.isDemo).toBe(true);
    expect(Date.now() - started).toBeLessThan(5_000);

    const page = await pull(medic, camp.id);
    const children = page.changes.filter((change) => change.op === 'upsert' && change.entity === 'child');
    expect(children.length + (page.hasMore ? 1 : 0)).toBeGreaterThanOrEqual(46);

    // Another user sees nothing of it (tenant isolation).
    const stranger = await newStaff();
    expect((await api(stranger, 'GET', `/camps/${camp.id}`)).status).toBe(403);
  });

  it('refuses over the daily cap (checked in SQL, under a lock)', async () => {
    const prisma = testPrisma();
    try {
      const rows = await prisma.$queryRaw<{ outcome: string }[]>`
        select app.provision_demo_camp('{}'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
                                       null, interval '1 hour', 0) as outcome`;
      expect(rows[0]?.outcome).toBe('cap_reached');
      await expect(
        prisma.$queryRaw`select app.provision_demo_camp('{}'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
                                                        '[]'::jsonb, null, interval '30 days', 300)`,
      ).rejects.toThrow();
    } finally {
      await prisma.$disconnect();
    }
  });

  it('limits demos per user and per network (M-2, N-2, SQL)', async () => {
    const medic = await newStaff();
    const prisma = testPrisma();
    const asMedic = (fn: (tx: Tx) => Promise<unknown>) =>
      prisma.$transaction(async (tx) => {
        await tx.$executeRaw`select set_config('app.user_id', ${medic.userId}, true)`;
        return fn(tx);
      });
    const randomNetwork = () => crypto.getRandomValues(new Uint8Array(32));
    try {
      for (let i = 0; i < 3; i += 1) await asMedic((tx) => createDemoCampInSql(tx));
      await expect(
        asMedic((tx) => tx.$executeRaw`select app.claim_demo_quota(${randomNetwork()})`),
      ).rejects.toThrow(/ZQ001|demo quota/);

      const network = randomNetwork();
      for (let i = 0; i < 5; i += 1) await prisma.$executeRaw`select app.claim_demo_quota(${network})`;
      await expect(prisma.$executeRaw`select app.claim_demo_quota(${network})`).rejects.toThrow(
        /ZQ001|network quota/,
      );
      await prisma.$executeRaw`select app.claim_demo_quota(${randomNetwork()})`;
      // Every demo, app or web, needs a network to count.
      await expect(prisma.$executeRaw`select app.claim_demo_quota(null)`).rejects.toThrow();
      await expect(asMedic((tx) => tx.$executeRaw`select app.claim_demo_quota(null)`)).rejects.toThrow();
      // Unknown quota kinds are refused; zdravka_app cannot read or clear the claims.
      await expect(
        prisma.$executeRaw`select app.claim_network_quota('export', ${randomNetwork()})`,
      ).rejects.toThrow();
      await expect(prisma.$queryRaw`select count(*) from app.network_claims`).rejects.toThrow(
        /permission denied/,
      );
    } finally {
      await prisma.$disconnect();
    }
  });

  it('refuses a 4th app demo of one user a day (M-2)', async () => {
    const medic = await newStaff();
    const prisma = testPrisma();
    try {
      await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`select set_config('app.user_id', ${medic.userId}, true)`;
        for (let i = 0; i < 3; i += 1) await createDemoCampInSql(tx);
      });
    } finally {
      await prisma.$disconnect();
    }
    const res = await api(medic, 'POST', '/demo/camps', {});
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ error: { code: 'quota_exceeded' } });
  });

  it('counts app demos per network across accounts, by the /64 of the address (N-2, N-4)', async () => {
    const medic = await newStaff();
    // Five demos already taken from another address of the same network by other accounts.
    await claimForNetwork(sameNetwork(medic.ip), 'demo', 5);

    const res = await api(medic, 'POST', '/demo/camps', {});
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ error: { code: 'quota_exceeded' } });
  });

  it('needs a session', async () => {
    expect((await api(null, 'POST', '/demo/camps', {}, { 'cf-connecting-ip': nextIp() })).status).toBe(401);
  });
});

describe('web demo (US-24)', () => {
  const post = (token: string, ip = nextIp()) =>
    SELF.fetch(`${BASE}/api/v1/public/demo-parent-link`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
      body: JSON.stringify({ turnstileToken: token }),
    });

  it('a verified browser gets a working parent link to a camp starting tomorrow', async () => {
    const siteverify = mockSiteverify({ success: true, hostname: 'example.com' });
    const res = await post('XXXX.DUMMY.TOKEN.XXXX');
    expect(res.status).toBe(201);
    const { url } = DemoParentLinkResponse.parse(await res.json());
    expect(siteverify).toHaveBeenCalledOnce();
    const token = new URL(url).hash.replace('#t=', '');
    const context = await SELF.fetch(`${BASE}/api/v1/parent/context`, {
      headers: { authorization: `ParentLink ${token}`, 'cf-connecting-ip': nextIp() },
    });
    expect(context.status).toBe(200);
    const body = ParentContextResponse.parse(await context.json());
    expect(body.camp.isDemo).toBe(true);
    expect(body.child.firstName).toBe('Tomáš');
    expect(body.open.declaration).toBe(true);
  });

  it('rejects a failed or replayed Turnstile token', async () => {
    mockSiteverify({ success: false, 'error-codes': ['timeout-or-duplicate'] });
    const res = await post('XXXX.DUMMY.TOKEN.XXXX');
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: 'turnstile_failed' } });
  });

  it('validates the body before calling Cloudflare', async () => {
    const siteverify = mockSiteverify({ success: true });
    expect((await post('')).status).toBe(400);
    expect(siteverify).not.toHaveBeenCalled();
  });

  it('counts web demos per network with the app demos, keyed by the caller’s network (N-2)', async () => {
    mockSiteverify({ success: true, hostname: 'example.com' });
    const ip = nextIp();
    await claimForNetwork(sameNetwork(ip), 'demo', 5);

    const res = await post('XXXX.DUMMY.TOKEN.XXXX', ip);
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ error: { code: 'quota_exceeded' } });
    expect((await post('XXXX.DUMMY.TOKEN.XXXX')).status).toBe(201);
  });
});
