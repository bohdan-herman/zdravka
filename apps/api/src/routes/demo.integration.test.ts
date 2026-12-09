import { CampDto, DemoParentLinkResponse, ParentContextResponse } from '@zdravka/contracts';
import { SELF } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, newStaff, nextIp } from '../test/api.ts';
import { BASE } from '../test/auth.ts';
import { testPrisma } from '../test/db.ts';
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
                                       null, now() + interval '1 hour', 0) as outcome`;
      expect(rows[0]?.outcome).toBe('cap_reached');
      await expect(
        prisma.$queryRaw`select app.provision_demo_camp('{}'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
                                                        '[]'::jsonb, null, now() + interval '30 days', 300)`,
      ).rejects.toThrow();
    } finally {
      await prisma.$disconnect();
    }
  });

  it('needs a session', async () => {
    expect((await api(null, 'POST', '/demo/camps', {}, { 'cf-connecting-ip': nextIp() })).status).toBe(401);
  });
});

describe('web demo (US-24)', () => {
  const post = (token: string) =>
    SELF.fetch(`${BASE}/api/v1/public/demo-parent-link`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': nextIp() },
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
});
