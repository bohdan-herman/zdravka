import { slotKey } from './slots.ts';

/** A dose event as slot state needs it (a local row or a `DoseEventRow` fits). */
export type SlotEvent = {
  id: string;
  status: 'given' | 'refused' | 'absent' | 'skipped' | 'undone';
  recordedAt: string;
  recordedByName: string;
  deviceId: string;
};

export type SlotStatus = 'open' | 'given' | 'refused' | 'absent' | 'skipped';

export type SlotState = {
  status: SlotStatus;
  /** The event that decides the status, or null for an open slot. */
  latest: SlotEvent | null;
  /** `given` as the latest word of two or more devices (US-08), unless a person resolved it. */
  possibleDoubleDose: boolean;
  /** The `given` events behind a possible double dose, oldest first. */
  givenEvents: SlotEvent[];
  /** Every event of the slot, oldest first (the dose sheet's history). */
  history: SlotEvent[];
};

const byRecordedAt = (a: SlotEvent, b: SlotEvent) =>
  a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id);

type StandingEvent = SlotEvent & { status: Exclude<SlotEvent['status'], 'undone'> };
const isRecord = (event: SlotEvent): event is StandingEvent => event.status !== 'undone';

/**
 * The records that still stand: an `undone` cancels the latest standing
 * record of its own device (the *Zpět* of that phone), and is not a record
 * itself. Another phone's records are never cancelled by it.
 */
function standingEvents(history: readonly SlotEvent[]): StandingEvent[] {
  const standing: StandingEvent[] = [];
  for (const event of history) {
    if (isRecord(event)) {
      standing.push(event);
      continue;
    }
    const index = standing.findLastIndex((earlier) => earlier.deviceId === event.deviceId);
    if (index >= 0) standing.splice(index, 1);
  }
  return standing;
}

/**
 * The state of one slot from its append-only events (ADR-0008 § Slot state).
 * The latest standing record wins: a correction is simply a newer event, and
 * an undo cancels its own phone's last record — the slot returns to what it
 * was before, or to open (QA-MOB-2). Two devices that each still say `given`
 * mean a possible double dose; `resolvedEventIds` holds events a
 * `dose_review` entry already settled.
 */
export function slotState(
  events: readonly SlotEvent[],
  resolvedEventIds: ReadonlySet<string> = new Set(),
): SlotState {
  const history = [...events].sort(byRecordedAt);
  const standing = standingEvents(history);
  const last = standing.at(-1) ?? null;
  const latestPerDevice = new Map<string, SlotEvent>();
  for (const event of standing) latestPerDevice.set(event.deviceId, event);
  const givenEvents = [...latestPerDevice.values()]
    .filter((event) => event.status === 'given')
    .sort(byRecordedAt);
  const resolved = givenEvents.some((event) => resolvedEventIds.has(event.id));
  return {
    status: last === null ? 'open' : last.status,
    latest: last,
    possibleDoubleDose: givenEvents.length >= 2 && !resolved,
    givenEvents: givenEvents.length >= 2 ? givenEvents : [],
    history,
  };
}

/** Slots the round still waits for: open, or "not here" (absent is not final). */
export function isOutstanding(status: SlotStatus): boolean {
  return status === 'open' || status === 'absent';
}

/** Slot states for every slot that has events (scheduled doses only; as-needed doses have no slot). */
export function slotStates(
  events: readonly (SlotEvent & { planId: string; slotAt: string | null })[],
  resolvedEventIds: ReadonlySet<string> = new Set(),
): Map<string, SlotState> {
  const bySlot = new Map<string, SlotEvent[]>();
  for (const event of events) {
    if (event.slotAt === null) continue;
    const key = slotKey({ planId: event.planId, slotAt: event.slotAt });
    bySlot.set(key, [...(bySlot.get(key) ?? []), event]);
  }
  return new Map([...bySlot].map(([key, slotEvents]) => [key, slotState(slotEvents, resolvedEventIds)]));
}
