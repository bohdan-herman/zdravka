import { czPlural } from '../ui/format';

export type SyncPillInput = {
  online: boolean;
  syncing: boolean;
  pending: number;
  problems: number;
  sessionEnded: boolean;
  /** Last complete pull, or null before the first one. */
  lastSyncAt: string | null;
  lastAttemptFailed: boolean;
  now: number;
};

export type SyncPillState =
  | { kind: 'problem'; label: string }
  | { kind: 'session-ended'; label: string }
  | { kind: 'offline'; label: string }
  | { kind: 'sending'; label: string }
  | { kind: 'syncing'; label: string }
  | { kind: 'stale'; label: string }
  | { kind: 'synced'; label: string };

const STALE_AFTER_MS = 30 * 60_000;

function clock(instant: string): string {
  return new Intl.DateTimeFormat('cs-CZ', { hour: 'numeric', minute: '2-digit' }).format(new Date(instant));
}

/** The sync pill's state and label (03 § Sync pill), most important first. Never red. */
export function syncPillState(input: SyncPillInput): SyncPillState {
  if (input.problems > 0)
    return { kind: 'problem', label: czPlural(input.problems, 'problém', 'problémy', 'problémů') };
  if (input.sessionEnded) return { kind: 'session-ended', label: 'Znovu připojit' };
  if (!input.online) {
    return {
      kind: 'offline',
      label: input.pending > 0 ? `Offline · ${czPlural(input.pending, 'čeká', 'čekají', 'čeká')}` : 'Offline',
    };
  }
  if (input.syncing) {
    return input.pending > 0
      ? { kind: 'sending', label: `Odesílám ${input.pending}` }
      : { kind: 'syncing', label: 'Synchronizuji…' };
  }
  const stale =
    input.lastAttemptFailed &&
    (input.lastSyncAt === null || input.now - Date.parse(input.lastSyncAt) > STALE_AFTER_MS);
  if (stale && input.lastSyncAt) return { kind: 'stale', label: `Stav ze ${clock(input.lastSyncAt)}` };
  if (input.pending > 0) return { kind: 'sending', label: `Odesílám ${input.pending}` };
  return { kind: 'synced', label: 'Synchronizováno' };
}
