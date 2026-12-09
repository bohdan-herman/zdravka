import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { ActionSheetIOS, Alert, Platform } from 'react-native';
import { childRowActions, PHONE_MISSING, showRowActions } from './row-actions';

type SheetOptions = Parameters<typeof ActionSheetIOS.showActionSheetWithOptions>[0];
type AlertButtons = NonNullable<Parameters<typeof Alert.alert>[2]>;

describe('Děti row long-press sheet (03 § Lists, design mi-M23)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('offers the medic all three actions', () => {
    expect(childRowActions('+420 601 234 567', true).map((a) => a.label)).toEqual([
      'Zapsat',
      'Odkaz pro rodiče',
      'Volat zástupci',
    ]);
  });

  it('leaves Odkaz pro rodiče out for leaders', () => {
    expect(childRowActions('+420 601 234 567', false).map((a) => a.key)).toEqual(['compose', 'call']);
  });

  it('disables Volat zástupci without a phone', () => {
    expect(childRowActions(null, true).find((a) => a.key === 'call')?.disabled).toBe(true);
  });

  it('shows a native action sheet on iOS with the call greyed and Telefon chybí', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const sheet = jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation(() => undefined);
    const onSelect = jest.fn();
    showRowActions('Adéla Šťastná', childRowActions(null, true), onSelect);
    const [options, callback] = sheet.mock.calls[0] as [SheetOptions, (index: number) => void];
    expect(options.options).toEqual(['Zapsat', 'Odkaz pro rodiče', 'Volat zástupci', 'Zrušit']);
    expect(options.cancelButtonIndex).toBe(3);
    expect(options.disabledButtonIndices).toEqual([2]);
    expect(options.message).toBe(PHONE_MISSING);
    callback(2);
    expect(onSelect).not.toHaveBeenCalled();
    callback(1);
    expect(onSelect).toHaveBeenCalledWith('link');
  });

  it('falls back to an Alert on Android that leaves the missing call out and says why', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const onSelect = jest.fn();
    showRowActions('Adéla Šťastná', childRowActions(null, false), onSelect);
    const [title, message, buttons] = alert.mock.calls[0] as [string, string, AlertButtons];
    expect(title).toBe('Adéla Šťastná');
    expect(message).toBe(PHONE_MISSING);
    expect(buttons.map((b) => b.text)).toEqual(['Zapsat']);
    buttons[0]?.onPress?.();
    expect(onSelect).toHaveBeenCalledWith('compose');
  });
});
