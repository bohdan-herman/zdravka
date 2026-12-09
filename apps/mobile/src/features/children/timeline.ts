import { correctionIndex, slotState, toLocal } from '@zdravka/domain';
import type { doseEvents } from '../../local-db/schema';
import { formatClock } from '../../ui/format';
import { KIND_LABEL, type ComposerKind } from '../diary/entry-form';
import type { DiaryRow } from '../diary/entry-rows';
import { checksLine } from '../diary/tick-format';

export type DoseRow = typeof doseEvents.$inferSelect;
type PlanName = { id: string; drugName: string; doseText: string };

/** Keyset pages of 50 (03 § Pagination). */
export const TIMELINE_PAGE = 50;

export type TimelineEntry = {
  type: 'entry';
  id: string;
  time: string;
  title: string;
  lines: string[];
  pending: boolean;
  /** Struck through, tagged *opraveno*, with the time of its correction. */
  correctedAt: string | null;
  /** Set when the entry can be corrected through the composer. */
  correctAs: ComposerKind | null;
};
export type TimelineItem = { type: 'day'; id: string; title: string } | TimelineEntry;

const DOSE_LABEL = { given: 'Podáno', refused: 'Odmítnuto', skipped: 'Nepodáno' } as const;

const dayTitle = (date: string, today: string) => {
  if (date === today) return 'Dnes';
  const text = new Intl.DateTimeFormat('cs-CZ', {
    weekday: 'long',
    day: 'numeric',
    month: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const COMPOSER_KINDS = new Set<string>([
  'injury',
  'illness',
  'tick',
  'prn_medication',
  'observation',
  'parent_contact',
]);

/**
 * The child's *Deník* (A8): diary entries and the latest dose record of
 * each slot, newest first, in camp-day sections. Corrected entries stay,
 * marked; the correction links back by time (US-11).
 */
export function timelineItems(input: {
  entries: readonly DiaryRow[];
  doses: readonly DoseRow[];
  plans: readonly PlanName[];
  pendingIds: ReadonlySet<string>;
  camp: { timezone: string; endsOn: string };
  today: string;
}): TimelineItem[] {
  const { camp } = input;
  const { correctedBy } = correctionIndex(input.entries);
  const plans = new Map(input.plans.map((plan) => [plan.id, plan]));

  const doseSlots = new Map<string, DoseRow[]>();
  for (const dose of input.doses) {
    const key = dose.slotAt ? `${dose.planId}@${dose.slotAt}` : dose.id;
    doseSlots.set(key, [...(doseSlots.get(key) ?? []), dose]);
  }
  // The record that stands for each slot, by the same rule as *Dnes*: an undo
  // cancels its own phone's record (QA-MOB-2).
  const doseById = new Map(input.doses.map((dose) => [dose.id, dose]));
  const latestDoses = [...doseSlots.values()].flatMap((events) => {
    const latest = slotState(events).latest;
    const row = latest ? doseById.get(latest.id) : undefined;
    return row ? [row] : [];
  });

  type Dated = { at: string; entry: TimelineEntry };
  const dated: Dated[] = [
    ...input.entries.map((row): Dated => {
      const correction = correctedBy.get(row.id);
      const kindLabel = KIND_LABEL[row.kind as keyof typeof KIND_LABEL] ?? row.kind;
      const title =
        row.kind === 'tick' || row.kind === 'follow_up' ? row.summary : `${kindLabel} · ${row.summary}`;
      const lines = [
        ...(row.details ? [row.details] : []),
        ...(row.kind === 'tick' && !correction
          ? [checksLine(row.occurredAt, camp.timezone, camp.endsOn)]
          : []),
        `${row.recordedByName}${input.pendingIds.has(row.id) ? ' · čeká na odeslání' : ''}`,
      ];
      return {
        at: row.occurredAt,
        entry: {
          type: 'entry',
          id: row.id,
          time: formatClock(row.occurredAt, camp.timezone),
          title,
          lines,
          pending: input.pendingIds.has(row.id),
          correctedAt: correction ? formatClock(correction.recordedAt, camp.timezone) : null,
          correctAs: !correction && COMPOSER_KINDS.has(row.kind) ? (row.kind as ComposerKind) : null,
        },
      };
    }),
    ...latestDoses.flatMap((dose): Dated[] => {
      if (dose.status === 'undone' || dose.status === 'absent') return [];
      const plan = plans.get(dose.planId);
      const medicine = plan ? `${plan.drugName} ${plan.doseText}` : 'lék';
      return [
        {
          at: dose.recordedAt,
          entry: {
            type: 'entry',
            id: dose.id,
            time: formatClock(dose.recordedAt, camp.timezone),
            title: `${DOSE_LABEL[dose.status]} · ${medicine}`,
            lines: [
              ...(dose.note ? [dose.note] : []),
              `${dose.recordedByName}${input.pendingIds.has(dose.id) ? ' · čeká na odeslání' : ''}`,
            ],
            pending: input.pendingIds.has(dose.id),
            correctedAt: null,
            correctAs: null,
          },
        },
      ];
    }),
  ].sort((a, b) => b.at.localeCompare(a.at) || b.entry.id.localeCompare(a.entry.id));

  const items: TimelineItem[] = [];
  let day: string | null = null;
  for (const { at, entry } of dated) {
    const date = toLocal(new Date(at), camp.timezone).date;
    if (date !== day) {
      day = date;
      items.push({ type: 'day', id: `day:${date}`, title: dayTitle(date, input.today) });
    }
    items.push(entry);
  }
  return items;
}
