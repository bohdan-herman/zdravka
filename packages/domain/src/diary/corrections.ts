/** What correction logic needs from a diary entry (a local row or a `DiaryEntryRow` fits). */
export type ChainEntry = { id: string; supersedesId: string | null; recordedAt: string };

/**
 * Corrections (US-11): an entry is corrected by a newer one that names it in
 * `supersedesId`; the original stays. Returns, for each entry, the id of
 * the correction that replaced it (if any) and the chain's latest version.
 */
export function correctionIndex<T extends ChainEntry>(
  entries: readonly T[],
): { correctedBy: Map<string, T>; latest: (id: string) => T | undefined; current: T[] } {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const correctedBy = new Map<string, T>();
  for (const entry of [...entries].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))) {
    if (entry.supersedesId && byId.has(entry.supersedesId)) correctedBy.set(entry.supersedesId, entry);
  }
  const latest = (id: string): T | undefined => {
    let entry = byId.get(id);
    const seen = new Set<string>();
    while (entry && correctedBy.has(entry.id) && !seen.has(entry.id)) {
      seen.add(entry.id);
      entry = correctedBy.get(entry.id);
    }
    return entry;
  };
  return { correctedBy, latest, current: entries.filter((entry) => !correctedBy.has(entry.id)) };
}

/** The first entry of a correction chain (follow-ups point at it). */
export function chainRoot<T extends ChainEntry>(entries: ReadonlyMap<string, T>, id: string): string {
  let current = entries.get(id);
  const seen = new Set<string>();
  while (current?.supersedesId && entries.has(current.supersedesId) && !seen.has(current.id)) {
    seen.add(current.id);
    current = entries.get(current.supersedesId);
  }
  return current?.id ?? id;
}
