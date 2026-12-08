import { afterAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.ts';
import { testPrisma } from '../../test/db.ts';
import { withRequestContext, type Tx } from './request-context.ts';

const USER_A = '0193f0a0-0000-7000-8000-00000000000a';
const USER_B = '0193f0a0-0000-7000-8000-00000000000b';
const LINK = '0193f0a0-0000-7000-8000-0000000000c1';

const State = z.object({ userId: z.string().nullable(), linkId: z.string().nullable(), pid: z.number() });

async function state(db: PrismaClient | Tx) {
  const rows = await db.$queryRaw<unknown[]>`
    select nullif(current_setting('app.user_id', true), '') as "userId",
           nullif(current_setting('app.parent_link_id', true), '') as "linkId",
           pg_backend_pid() as pid`;
  return State.parse(rows[0]);
}

describe('withRequestContext (ADR-0004, threat model T-32)', () => {
  const prisma = testPrisma(1);
  afterAll(() => prisma.$disconnect());

  it('sets the member actor inside the transaction only', async () => {
    const inside = await withRequestContext(prisma, { kind: 'member', userId: USER_A }, (tx) => state(tx));
    const after = await state(prisma);

    expect(inside).toMatchObject({ userId: USER_A, linkId: null });
    expect(after.pid).toBe(inside.pid); // the same pooled connection …
    expect(after).toMatchObject({ userId: null, linkId: null }); // … sees no actor
  });

  it('clears the actor after a rollback as well', async () => {
    let pid = 0;
    await expect(
      withRequestContext(prisma, { kind: 'member', userId: USER_A }, async (tx) => {
        pid = (await state(tx)).pid;
        throw new Error('handler failed');
      }),
    ).rejects.toThrow('handler failed');

    const after = await state(prisma);
    expect(after.pid).toBe(pid);
    expect(after.userId).toBeNull();
  });

  it('gives the next request on the same connection its own actor only', async () => {
    await withRequestContext(prisma, { kind: 'member', userId: USER_A }, (tx) => state(tx));
    const second = await withRequestContext(prisma, { kind: 'parent', parentLinkId: LINK }, (tx) =>
      state(tx),
    );
    expect(second).toMatchObject({ userId: null, linkId: LINK });
  });

  it('keeps concurrent requests apart', async () => {
    const pool = testPrisma(2);
    try {
      const [a, b] = await Promise.all([
        withRequestContext(pool, { kind: 'member', userId: USER_A }, (tx) => state(tx)),
        withRequestContext(pool, { kind: 'member', userId: USER_B }, (tx) => state(tx)),
      ]);
      expect(a.userId).toBe(USER_A);
      expect(b.userId).toBe(USER_B);
    } finally {
      await pool.$disconnect();
    }
  });

  it('rejects a malformed actor id before touching the database', async () => {
    await expect(
      withRequestContext(prisma, { kind: 'member', userId: "x', true); drop table auth.users; --" }, (tx) =>
        state(tx),
      ),
    ).rejects.toThrow();
    expect((await state(prisma)).userId).toBeNull();
  });
});
