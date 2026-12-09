import { describe, expect, it, jest } from '@jest/globals';
import type { ChildInput } from '@zdravka/contracts';
import type { LocalDb } from '../../local-db/open-database';
import { enqueue, type Tx } from '../../sync/outbox';
import { saveChild } from './children-repo';

jest.mock('../../sync/outbox', () => ({ enqueue: jest.fn() }));
jest.mock('@zdravka/contracts', () => ({
  ...jest.requireActual<object>('@zdravka/contracts'),
  ChildInput: { parse: (input: unknown) => input },
}));
jest.mock('../../sync/rows', () => ({ childValues: (child: unknown) => child }));

describe('saveChild (US-03)', () => {
  it('writes the accept of the questionnaire in the same transaction as the child (design N-3)', () => {
    const run = jest.fn();
    const tx = {
      insert: () => ({ values: () => ({ onConflictDoUpdate: () => ({ run }) }) }),
    } as unknown as Tx;
    const transaction = jest.fn((write: (t: Tx) => void) => write(tx));
    const db = { transaction } as unknown as LocalDb;
    const accept = jest.fn();
    saveChild(db, { id: 'c1', campId: 'k1' } as ChildInput, null, accept);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledTimes(1);
    const [enqueuedTx, campId, mutation] = jest.mocked(enqueue).mock.calls[0] ?? [];
    expect(enqueuedTx).toBe(tx);
    expect(campId).toBe('k1');
    expect(mutation?.type).toBe('child.upsert');
    expect(accept).toHaveBeenCalledWith(tx);
  });
});
