import { describe, expect, it } from 'vitest';
import { CAMP_ACTIONS, can, type CampAction } from './policies.ts';

const actions = Object.keys(CAMP_ACTIONS) as CampAction[];
const MEDIC_ONLY: CampAction[] = [
  'camp.update',
  'members.manage',
  'invites.manage',
  'children.write',
  'plans.write',
  'submissions.review',
  'documents.read',
  'documents.write',
  'parentLinks.manage',
  'reports.publish',
  'audit.read',
];

describe('policies (docs/02-architecture.md § 6)', () => {
  it('denies everything to a caller without a membership', () => {
    for (const action of actions) expect(can(null, action), action).toBe(false);
  });

  it('allows a medic every camp action', () => {
    for (const action of actions) expect(can('medic', action), action).toBe(true);
  });

  it('keeps medic-only actions from leaders and allows the rest', () => {
    for (const action of actions) expect(can('leader', action), action).toBe(!MEDIC_ONLY.includes(action));
  });

  it('denies an action that is not in the matrix', () => {
    expect(can('medic', 'camp.delete' as CampAction)).toBe(false);
  });
});
