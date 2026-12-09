/** A14 counts: *46 zpráv · 12 s klíštětem · 3 s kontrolou po táboře*. */
export function reportCounts(
  children: readonly { id: string }[],
  entries: readonly { childId: string; kind: string; parentVisible: boolean }[],
): { reports: number; withTick: number; withFollowUp: number } {
  const visible = entries.filter((entry) => entry.parentVisible);
  const withKind = (kind: string) =>
    new Set(visible.filter((e) => e.kind === kind).map((e) => e.childId)).size;
  return { reports: children.length, withTick: withKind('tick'), withFollowUp: withKind('follow_up') };
}
