/** M6.3: documents kept on a medic device for offline viewing (per camp). */
export const PREFETCH_CAP_BYTES = 150 * 1024 * 1024;

export type RemoteDocument = {
  id: string;
  status: string;
  deletedAt: string | null;
  byteSize: number;
  createdAt: string;
};

/**
 * Which documents to download now: stored, not deleted, not yet on the
 * device, newest first, while the camp's total stays under the cap.
 */
export function prefetchPlan(
  documents: readonly RemoteDocument[],
  local: ReadonlyMap<string, number>,
  cap = PREFETCH_CAP_BYTES,
): string[] {
  let used = [...local.values()].reduce((sum, size) => sum + size, 0);
  const plan: string[] = [];
  const candidates = documents
    .filter((doc) => doc.status === 'stored' && doc.deletedAt === null && !local.has(doc.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const doc of candidates) {
    if (used + doc.byteSize > cap) continue;
    used += doc.byteSize;
    plan.push(doc.id);
  }
  return plan;
}

/** Automatic prefetch only on Wi-Fi; the medic can ask for it on mobile data. */
export function mayPrefetch(input: { role: string; wifi: boolean; requested: boolean }): boolean {
  return input.role === 'medic' && (input.wifi || input.requested);
}
