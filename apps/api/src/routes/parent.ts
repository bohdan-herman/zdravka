import { ParentDocumentRequest, ParentReportRequest, ParentSubmissionRequest } from '@zdravka/contracts';
import { Hono } from 'hono';
import { asParent, requireParentLink } from '../http/parent-auth.ts';
import { parseJson } from '../http/parse.ts';
import type { AppEnv } from '../http/types.ts';
import { withPrisma, createPrismaClient } from '../server/db/client.ts';
import { withParentLink } from '../server/db/request-context.ts';
import { announceDocument, createSubmission, parentContext } from '../server/parents/parent.ts';
import { inboxMessage, sendExpoPush } from '../server/push/expo.ts';
import { parentReport } from '../server/reports/reports.ts';

/** M5.4 — the parent form's API: link auth, `RL_PARENT`, idempotent writes, uniform errors. */
export const parentRoutes = new Hono<AppEnv>()
  .use(withPrisma, requireParentLink)
  .get('/context', async (c) => c.json(await asParent(c, (tx, scope) => parentContext(tx, scope))))
  .post('/report', async (c) => {
    const input = await parseJson(c, ParentReportRequest);
    // A refusal is thrown only after the transaction committed its failure count (H-2).
    const result = await asParent(c, (tx, scope) => parentReport(tx, scope, input));
    if (!result.ok) throw result.error;
    return c.json(result.report);
  })
  .post('/documents', async (c) => {
    const input = await parseJson(c, ParentDocumentRequest);
    return c.json(await asParent(c, (tx, scope) => announceDocument(tx, scope, input)), 201);
  })
  .post('/submissions', async (c) => {
    const input = await parseJson(c, ParentSubmissionRequest);
    const result = await asParent(c, async (tx, scope) => {
      const outcome = await createSubmission(tx, scope, input);
      const tokens = outcome.created
        ? await tx.$queryRaw<{ push_token: string }[]>`
            select push_token from app.camp_medic_push_tokens(${scope.campId}::uuid)`
        : [];
      return { ...outcome, campId: scope.campId, tokens: tokens.map((row) => row.push_token) };
    });
    const accessToken = c.get('config').EXPO_ACCESS_TOKEN;
    if (accessToken && result.tokens.length > 0) {
      // After COMMIT: push is a hint (ADR-0009) and never delays or fails the parent's answer.
      const hash = c.get('parentTokenHash');
      const connection = c.env.HYPERDRIVE.connectionString;
      c.executionCtx.waitUntil(
        sendExpoPush(result.tokens, inboxMessage(result.campId), accessToken).then(async ({ deadTokens }) => {
          if (deadTokens.length === 0) return;
          const prisma = createPrismaClient(connection);
          try {
            await withParentLink(
              prisma,
              hash,
              async (tx) => {
                for (const token of deadTokens) await tx.$executeRaw`select app.clear_push_token(${token})`;
              },
              () => new Error('link gone'),
            );
          } finally {
            await prisma.$disconnect();
          }
        }),
      );
    }
    return c.json(result.submission, result.created ? 201 : 200);
  });
