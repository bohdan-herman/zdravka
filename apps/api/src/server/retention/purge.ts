import { log } from '../../http/logger.ts';
import type { AppPrismaClient } from '../db/client.ts';

/** Camps purged per cron run; the rest wait for the next day (Workers CPU and subrequest limits). */
export const PURGE_BATCH = 10;
/** R2 `delete` takes at most 1,000 keys. */
const DELETE_BATCH = 1000;

/** The R2 prefix of a camp (`objectKey` in `server/parents/parent.ts`). */
export const campPrefix = (campId: string) => `camps/${campId}/`;

/** Deletes every object under the prefix; safe to repeat. Returns how many were deleted. */
export async function deletePrefix(
  bucket: Pick<R2Bucket, 'list' | 'delete'>,
  prefix: string,
): Promise<number> {
  // Each page is deleted before the next list, so every list starts from the
  // beginning of the prefix: a cursor taken before a delete may skip keys.
  let deleted = 0;
  let truncated: boolean;
  do {
    const page = await bucket.list({ prefix, limit: DELETE_BATCH });
    const keys = page.objects.map((object) => object.key);
    if (keys.length > 0) await bucket.delete(keys);
    deleted += keys.length;
    truncated = page.truncated && keys.length > 0;
  } while (truncated);
  return deleted;
}

export type PurgeReport = { purged: number; failed: number; housekeeping: unknown };

/**
 * The daily retention job (M6.5, US-21, T-35): camps 6 months after their
 * end and expired demos. Files first, then the rows (`app.purge_camp`
 * refuses a camp that is not due), then housekeeping. One camp failing does
 * not stop the others; nothing about a camp's content is logged.
 */
export async function runRetention(prisma: AppPrismaClient, bucket: R2Bucket): Promise<PurgeReport> {
  const due = await prisma.$queryRaw<{ id: string }[]>`
    select id::text from app.camps_due_for_purge(${PURGE_BATCH}::int) as id`;
  let purged = 0;
  let failed = 0;
  for (const { id } of due) {
    try {
      const objects = await deletePrefix(bucket, campPrefix(id));
      await prisma.$queryRaw`select app.purge_camp(${id}::uuid, ${objects}::int)`;
      purged += 1;
    } catch (error) {
      failed += 1;
      log('error', {
        event: 'retention.camp_failed',
        errorName: error instanceof Error ? error.name : 'unknown',
      });
    }
  }
  const housekeeping = await prisma.$queryRaw<{ result: unknown }[]>`select app.housekeeping() as result`;
  const report = { purged, failed, housekeeping: housekeeping[0]?.result ?? null };
  log('info', {
    event: 'retention.done',
    count: purged,
    errorCode: failed > 0 ? `failed:${failed}` : undefined,
  });
  return report;
}
