import { describe, expect, it } from '@jest/globals';
import { syncPillState, type SyncPillInput } from './pill';

const base: SyncPillInput = {
  online: true,
  syncing: false,
  pending: 0,
  problems: 0,
  sessionEnded: false,
  lastSyncAt: '2026-07-15T05:20:00.000Z',
  lastAttemptFailed: false,
  now: Date.parse('2026-07-15T05:21:00.000Z'),
};

describe('syncPillState (03 § Sync pill)', () => {
  it('puts problems first, with Czech plurals', () => {
    expect(syncPillState({ ...base, problems: 1, online: false })).toEqual({
      kind: 'problem',
      label: '1 problém',
    });
    expect(syncPillState({ ...base, problems: 3 }).label).toBe('3 problémy');
    expect(syncPillState({ ...base, problems: 5 }).label).toBe('5 problémů');
  });

  it('shows what waits while offline', () => {
    expect(syncPillState({ ...base, online: false }).label).toBe('Offline');
    expect(syncPillState({ ...base, online: false, pending: 2 }).label).toBe('Offline · 2 čekají');
    expect(syncPillState({ ...base, online: false, pending: 7 }).label).toBe('Offline · 7 čeká');
  });

  it('distinguishes sending from syncing', () => {
    expect(syncPillState({ ...base, syncing: true, pending: 2 }).label).toBe('Odesílám 2');
    expect(syncPillState({ ...base, syncing: true }).label).toBe('Synchronizuji…');
  });

  it('goes stale after 30 minutes of failed attempts', () => {
    const stale = syncPillState({
      ...base,
      lastAttemptFailed: true,
      now: Date.parse('2026-07-15T06:00:00.000Z'),
    });
    expect(stale.kind).toBe('stale');
    expect(syncPillState({ ...base, lastAttemptFailed: true }).kind).toBe('synced');
  });

  it('asks to re-join when the session ended', () => {
    expect(syncPillState({ ...base, sessionEnded: true })).toEqual({
      kind: 'session-ended',
      label: 'Znovu připojit',
    });
  });
});
