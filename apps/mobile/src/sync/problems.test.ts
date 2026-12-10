import { describe, expect, it } from '@jest/globals';
import { describeProblem } from './problems';

const child = {
  id: '01938a3b-7c00-7000-8000-000000000001',
  campId: '01938a3b-7c00-7000-8000-000000000002',
  firstName: 'Tomáš',
  lastName: 'Novák',
  birthDate: '2016-05-03',
  groupName: null,
  guardianName: null,
  guardianPhone: null,
  insurerCode: null,
  allergies: '',
  chronicConditions: '',
  notes: '',
  departedAt: null,
};
const payload = JSON.stringify({
  type: 'child.upsert',
  mutationId: '01938a3b-7c00-7000-8000-000000000009',
  baseVersion: 1,
  child,
});

describe('describeProblem', () => {
  it('offers to re-apply a conflicting edit', () => {
    expect(describeProblem({ status: 'conflict', code: null, payload })).toEqual({
      title: 'Úprava dítěte',
      text: expect.stringContaining('použít znovu'),
      canRetry: true,
    });
  });

  it('explains a rejection without a retry', () => {
    expect(describeProblem({ status: 'rejected', code: 'forbidden', payload })).toEqual({
      title: 'Úprava dítěte',
      text: 'Na tuto změnu nemáte v táboře oprávnění.',
      canRetry: false,
    });
  });
});
