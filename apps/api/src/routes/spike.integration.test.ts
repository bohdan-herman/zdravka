import { SELF } from 'cloudflare:test';
import { afterAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { BASE, signInAnonymously } from '../test/auth.ts';
import { testPrisma } from '../test/db.ts';

const State = z.object({ actor: z.uuid().nullable(), pid: z.number() });
const SpikeResult = z.object({
  before: State,
  inside: z.object({ actorIsCaller: z.boolean(), pid: z.number() }),
  after: State,
  rowsInsertedThenRolledBack: z.literal(50),
  transactionMs: z.number(),
});

/** M0.5 spike A, run locally; the same request is repeated on the deployed preview. */
describe('POST /api/v1/spike/data-path', () => {
  const prisma = testPrisma();
  const userIds: string[] = [];
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  it('shows the actor only inside the request transaction and leaves no rows behind', async () => {
    const { token, user } = await signInAnonymously('198.51.100.20');
    userIds.push(user.id);

    const res = await SELF.fetch(`${BASE}/api/v1/spike/data-path`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const result = SpikeResult.parse(await res.json());

    expect(result.before.actor).toBeNull();
    expect(result.inside.actorIsCaller).toBe(true);
    expect(result.after.actor).toBeNull();
    expect(await prisma.verification.count({ where: { identifier: { startsWith: 'spike:' } } })).toBe(0);
  });

  it('requires a session', async () => {
    const res = await SELF.fetch(`${BASE}/api/v1/spike/data-path`, { method: 'POST' });
    expect(res.status).toBe(401);
  });
});
