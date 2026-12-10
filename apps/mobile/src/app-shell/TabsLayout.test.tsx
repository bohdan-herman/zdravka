import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import type * as ReactNative from 'react-native';
import TabsLayout from '../../app/(tabs)/_layout';
import { useCurrentCamp } from '../features/camp/useCurrentCamp';
import { useInbox } from '../features/inbox/useInbox';

type TriggerProps = { name: string; hidden?: boolean; children?: ReactNode };

jest.mock('expo-router', () => ({ Redirect: () => null }));
jest.mock('expo-router/native-tabs', () => {
  const { Text: RNText, View } = jest.requireActual<typeof ReactNative>('react-native');
  function NativeTabs({ children }: { children?: ReactNode }) {
    return <View testID="tabs">{children}</View>;
  }
  function Trigger({ name, hidden, children }: TriggerProps) {
    return <View testID={`tab-${name}${hidden ? '-hidden' : ''}`}>{children}</View>;
  }
  function Label({ children }: { children?: ReactNode }) {
    return <RNText>{children}</RNText>;
  }
  function Badge({ children }: { children?: ReactNode }) {
    return <RNText testID="badge">{children}</RNText>;
  }
  function Icon() {
    return null;
  }
  Trigger.Label = Label;
  Trigger.Icon = Icon;
  Trigger.Badge = Badge;
  NativeTabs.Trigger = Trigger;
  return { NativeTabs };
});
jest.mock('../features/camp/useCurrentCamp', () => ({ useCurrentCamp: jest.fn() }));
jest.mock('../features/inbox/useInbox', () => ({ useInbox: jest.fn() }));
jest.mock('../notifications/usePushRegistration', () => ({ usePushRegistration: () => undefined }));
jest.mock('../sync/SyncProvider', () => ({ useSync: () => ({ removed: false, online: true }) }));

const medicCamp = { id: 'c1', role: 'medic', startsOn: '2026-07-11', timezone: 'Europe/Prague' };

function setInbox(count: number) {
  jest.mocked(useInbox).mockReturnValue({
    badge: { count, label: `Došlé, ${count} nepřečtené` },
  } as unknown as ReturnType<typeof useInbox>);
}

describe('tabs layout', () => {
  beforeEach(() => setInbox(0));

  it('renders no tabs until the camp is read, so Došlé never appears later', async () => {
    jest.mocked(useCurrentCamp).mockReturnValue({ camp: null, loaded: false });
    await render(<TabsLayout />);
    expect(screen.queryByTestId('tabs')).toBeNull();
  });

  it('shows Došlé to a medic from the first render, without a badge at zero', async () => {
    jest
      .mocked(useCurrentCamp)
      .mockReturnValue({ camp: medicCamp, loaded: true } as unknown as ReturnType<typeof useCurrentCamp>);
    await render(<TabsLayout />);
    expect(screen.getByTestId('tab-inbox')).toBeOnTheScreen();
    expect(screen.queryByTestId('badge')).toBeNull();
  });

  it('shows the unread count as the badge', async () => {
    setInbox(3);
    jest
      .mocked(useCurrentCamp)
      .mockReturnValue({ camp: medicCamp, loaded: true } as unknown as ReturnType<typeof useCurrentCamp>);
    await render(<TabsLayout />);
    expect(screen.getByTestId('badge')).toHaveTextContent('3');
  });

  it('hides Došlé from a leader', async () => {
    jest.mocked(useCurrentCamp).mockReturnValue({
      camp: { ...medicCamp, role: 'leader' },
      loaded: true,
    } as unknown as ReturnType<typeof useCurrentCamp>);
    await render(<TabsLayout />);
    expect(screen.getByTestId('tab-inbox-hidden')).toBeOnTheScreen();
    expect(screen.getByText('Dnes')).toBeOnTheScreen();
  });
});
