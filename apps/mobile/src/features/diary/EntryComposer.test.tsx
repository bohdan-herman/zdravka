import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import { EntryComposer } from './EntryComposer';
import type * as EntryFormModule from './entry-form';

jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, router: { back: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../body/BodyPlacePicker', () => ({ BodyPlacePicker: () => null }));
jest.mock('../../ui/WhenField', () => ({ WhenField: () => null }));
jest.mock('../children/queries', () => ({
  useChild: () => ({
    loaded: true,
    child: { id: 'c1', firstName: 'Tomáš', lastName: 'Novák', groupName: 'Lišky' },
    plans: [
      { id: 'p1', drugName: 'Paralen', doseText: '250 mg', asNeeded: true, discontinuedAt: null },
      { id: 'p2', drugName: 'Nurofen', doseText: '100 mg', asNeeded: true, discontinuedAt: null },
    ],
  }),
}));
jest.mock('./useComposer', () => {
  const { emptyForm } = jest.requireActual<typeof EntryFormModule>('./entry-form');
  const form = emptyForm('prn_medication', 'c1', new Date('2026-07-15T10:00:00.000Z'));
  return {
    useComposer: () => ({
      form: { ...form, prnPlanId: 'p1', prnDose: '250 mg' },
      update: jest.fn(),
      errors: {},
      correcting: false,
      saveError: null,
      saveLabel: null,
      warning: null,
      save: jest.fn(),
      cancel: jest.fn(),
    }),
  };
});

const camp = { id: 'k1', timezone: 'Europe/Prague' } as LocalCamp;

describe('EntryComposer PRN medicine choice (MJ-12)', () => {
  it('exposes the medicines as radios with checked, not selected', async () => {
    await render(<EntryComposer camp={camp} kind="prn_medication" childId="c1" supersedesId={undefined} />);
    const radios = screen.getAllByRole('radio').filter((radio) => {
      const state = radio.props.accessibilityState as { checked?: boolean; selected?: boolean } | undefined;
      return state?.selected === undefined && state?.checked !== undefined;
    });
    expect(radios.length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('radio', { name: 'Paralen 250 mg' }).props.accessibilityState).toEqual({
      checked: true,
    });
    expect(screen.getByRole('radio', { name: 'Nurofen 100 mg' }).props.accessibilityState).toEqual({
      checked: false,
    });
  });
});
