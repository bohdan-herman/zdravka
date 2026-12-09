import { describe, expect, it, jest } from '@jest/globals';
import { renderHook } from '@testing-library/react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import { stageReview } from './triage';
import { useTriage } from './useTriage';

const mockShow = jest.fn();
jest.mock('../../ui/Toast', () => ({ useToast: () => ({ show: mockShow }) }));
const mockDb = {};
jest.mock('../../local-db/database-context', () => ({ useDatabase: () => ({ database: { db: mockDb } }) }));
jest.mock('./triage', () => ({
  ...jest.requireActual<object>('./triage'),
  stageReview: jest.fn(() => ({ undo: () => true, hold: () => undefined })),
}));

const camp = { id: 'k1' } as LocalCamp;
const questionnaire = { id: 's1', kind: 'questionnaire' as const, childId: 'c1' };

describe('useTriage (04 § C)', () => {
  it('opens the editor for an accepted questionnaire and stages nothing (design N-3)', async () => {
    const { result } = await renderHook(() => useTriage(camp));
    expect(result.current(questionnaire, 'Adéla Šťastná', 'accepted')).toEqual({
      editor: { pathname: '/children/edit', params: { childId: 'c1', fromSubmission: 's1' } },
    });
    expect(stageReview).not.toHaveBeenCalled();
    expect(mockShow).not.toHaveBeenCalled();
  });

  it('stages other outcomes with the undo toast that can hold the write (design N-2)', async () => {
    const { result } = await renderHook(() => useTriage(camp));
    expect(result.current(questionnaire, 'Adéla Šťastná', 'flagged')).toEqual({ editor: null });
    expect(jest.mocked(stageReview).mock.calls[0]?.slice(1)).toEqual(['k1', 's1', 'flagged']);
    const [message, action] = mockShow.mock.calls[0] as [string, { label: string; onHold?: unknown }];
    expect(message).toBe('Označeno · Adéla Šťastná');
    expect(action.label).toBe('Zpět');
    expect(typeof action.onHold).toBe('function');
  });
});
