import { Hono } from 'hono';
import { z } from 'zod';
import { ApiError } from '../http/errors.ts';
import type { AppEnv } from '../http/types.ts';
import { createAuth } from '../server/auth/auth.ts';
import { getMemberActor } from '../server/auth/session.ts';
import { withPrisma } from '../server/db/client.ts';
import { withRequestContext, type Tx } from '../server/db/request-context.ts';
import type { PrismaClient } from '../generated/prisma/client.ts';

/**
 * M0.5 spike A — the data path on the deployed preview (roadmap M0.5,
 * ADR-0004). Not in production. Removed once the measurement is recorded in
 * ADR-0004 (part of M0.5).
 *
 * POST /api/v1/spike/data-path with a staff bearer token:
 *   1. reads the actor setting on a pooled connection before any transaction;
 *   2. opens the request transaction (set_config(…, true)), reads the setting,
 *      inserts 50 rows through Prisma and rolls everything back;
 *   3. reads the setting again after the transaction.
 * Expected: the actor is visible only inside the transaction. Worker CPU time
 * of the request is read from Workers Logs (invocation log, `cpuTime`).
 */
const SPIKE_ROWS = 50;

const ConnectionState = z.object({ actor: z.uuid().nullable(), pid: z.number().int() });
type ConnectionState = z.infer<typeof ConnectionState>;

class Rollback extends Error {
  override readonly name = 'Rollback';
}

async function connectionState(db: Pick<PrismaClient, '$queryRaw'> | Tx): Promise<ConnectionState> {
  const rows = await db.$queryRaw<unknown[]>`
    select nullif(current_setting('app.user_id', true), '') as actor, pg_backend_pid() as pid`;
  return ConnectionState.parse(rows[0]);
}

export const spikeRoutes = new Hono<AppEnv>().post('/data-path', withPrisma, async (c) => {
  if (c.get('config').APP_ENV === 'production') throw new ApiError(404, 'not_found', 'Not found');
  const prisma = c.get('prisma');
  const actor = await getMemberActor(createAuth(prisma, c.get('config')), c.req.raw.headers);
  if (!actor) throw new ApiError(401, 'unauthorized', 'Sign in first');

  const before = await connectionState(prisma);
  let inside: ConnectionState | undefined;
  const started = Date.now();
  try {
    await withRequestContext(prisma, actor, async (tx) => {
      inside = await connectionState(tx);
      for (let i = 0; i < SPIKE_ROWS; i++) {
        await tx.verification.create({
          data: { identifier: `spike:${crypto.randomUUID()}`, value: 'spike', expiresAt: new Date() },
        });
      }
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
  const transactionMs = Date.now() - started;
  const after = await connectionState(prisma);

  return c.json({
    before,
    inside: { actorIsCaller: inside?.actor === actor.userId, pid: inside?.pid ?? null },
    after,
    rowsInsertedThenRolledBack: SPIKE_ROWS,
    transactionMs,
  });
});
