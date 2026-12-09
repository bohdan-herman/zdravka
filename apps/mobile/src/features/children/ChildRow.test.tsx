import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ChildRowItem } from './child-list';
import { ChildRow } from './ChildrenScreen';
import { showRowActions } from './row-actions';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, Stack: { Screen: () => null } }));
jest.mock('@shopify/flash-list', () => ({ FlashList: () => null }));
jest.mock('../../sync/SyncPill', () => ({ SyncPill: () => null }));
jest.mock('../../sync/SyncProvider', () => ({ useSync: () => ({}) }));
jest.mock('./queries', () => ({ useCampChildren: () => ({}) }));
jest.mock('./row-actions', () => ({
  ...jest.requireActual<object>('./row-actions'),
  showRowActions: jest.fn(),
}));

const item: ChildRowItem = {
  type: 'child',
  id: 'c1',
  name: 'Adéla Šťastná',
  allergies: 'arašídy',
  age: 10,
  medicinesToday: false,
  departed: false,
  departedAt: null,
  phone: null,
};

describe('ChildRow long press (03 § Lists, design mi-M23)', () => {
  it('opens the sheet on long press and offers its enabled actions to screen readers', async () => {
    const onAction = jest.fn();
    await render(
      <ChildRow
        item={item}
        pending={false}
        highlighted={false}
        timeZone="Europe/Prague"
        isMedic={false}
        onPress={jest.fn()}
        onAction={onAction}
      />,
    );
    const row = screen.getByRole('button');
    expect(row.props.accessibilityActions).toEqual([{ name: 'compose', label: 'Zapsat' }]);
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'compose' } });
    expect(onAction).toHaveBeenCalledWith('compose');
    await fireEvent(row, 'longPress');
    expect(showRowActions).toHaveBeenCalledWith(
      'Adéla Šťastná',
      [
        { key: 'compose', label: 'Zapsat', disabled: false },
        { key: 'call', label: 'Volat zástupci', disabled: true },
      ],
      onAction,
    );
  });
});
