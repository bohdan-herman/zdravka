import { describe, expect, it, jest } from '@jest/globals';
import type { LocalCamp } from '../local-db/camps-repo';
import type { LocalDb } from '../local-db/open-database';
import { backgroundRefresh, type RefreshDeps } from './background';

jest.mock('expo', () => ({
  ...jest.requireActual<object>('expo'),
  isRunningInExpoGo: () => true,
}));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('./expo-api', () => ({ expoNotificationApi: {} }));
jest.mock('../local-db/open-database', () => ({ openLocalDatabase: jest.fn() }));
jest.mock('../sync/transport', () => ({ apiTransport: {} }));

const db = {} as LocalDb;
const camp = { id: 'camp-1' } as LocalCamp;

function deps(overrides: Partial<RefreshDeps> = {}) {
  const calls: string[] = [];
  const base: RefreshDeps = {
    open: () => Promise.resolve({ db, close: () => Promise.resolve(void calls.push('close')) }),
    currentCamp: () => Promise.resolve(camp),
    sync: () => Promise.resolve(void calls.push('sync')),
    reschedule: () => Promise.resolve(void calls.push('reschedule')),
    ...overrides,
  };
  return { deps: base, calls };
}

describe('backgroundRefresh (M3.5)', () => {
  it('syncs once, extends the reminder window and closes the database', async () => {
    const { deps: d, calls } = deps();
    expect(await backgroundRefresh(d)).toBe('refreshed');
    expect(calls).toEqual(['sync', 'reschedule', 'close']);
  });

  it('still reschedules without signal, and is idempotent', async () => {
    const { deps: d, calls } = deps({ sync: () => Promise.reject(new Error('offline')) });
    expect(await backgroundRefresh(d)).toBe('synced-offline');
    expect(await backgroundRefresh(d)).toBe('synced-offline');
    expect(calls).toEqual(['reschedule', 'close', 'reschedule', 'close']);
  });

  it('does nothing without a camp or a database', async () => {
    expect(await backgroundRefresh(deps({ currentCamp: () => Promise.resolve(null) }).deps)).toBe('no-camp');
    expect(await backgroundRefresh(deps({ open: () => Promise.resolve(null) }).deps)).toBe('no-database');
  });
});
