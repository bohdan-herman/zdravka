import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { setVibrationEnabled } from '../../ui/haptics';
import { vibrationFrom, VibrationSettingSync, VIBRATION_ENABLED } from './vibration-setting';

jest.mock('drizzle-orm/expo-sqlite', () => ({ useLiveQuery: jest.fn() }));
jest.mock('../../ui/haptics', () => ({ setVibrationEnabled: jest.fn() }));
jest.mock('../../local-db/database-context', () => {
  const query = { from: () => ({ where: () => ({}) }) };
  return { useDatabase: () => ({ database: { db: { select: () => query } } }) };
});

describe('Vibrace (05 § 4, design MJ-5)', () => {
  beforeEach(() => {
    jest.mocked(setVibrationEnabled).mockClear();
  });

  it('is on unless switched off', () => {
    expect(vibrationFrom([])).toBe(true);
    expect(vibrationFrom([{ key: VIBRATION_ENABLED, value: '1' }])).toBe(true);
    expect(vibrationFrom([{ key: VIBRATION_ENABLED, value: '0' }])).toBe(false);
  });

  it('feeds the stored value to the haptics gate', async () => {
    jest.mocked(useLiveQuery).mockReturnValue({
      data: [{ key: VIBRATION_ENABLED, value: '0' }],
      error: undefined,
      updatedAt: new Date(),
    });
    await render(<VibrationSettingSync />);
    expect(setVibrationEnabled).toHaveBeenCalledWith(false);
  });
});
