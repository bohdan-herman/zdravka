import { ActionSheetIOS, Alert, Platform } from 'react-native';

/** 03 § Lists: the long-press sheet of a *Děti* row (design mi-M23). */
export type RowActionKey = 'compose' | 'link' | 'call';
export type RowAction = { key: RowActionKey; label: string; disabled: boolean };

export const PHONE_MISSING = 'Telefon chybí';

/** *Zapsat*, *Odkaz pro rodiče* (medic only) and *Volat zástupci* (disabled without a phone). */
export function childRowActions(phone: string | null, isMedic: boolean): RowAction[] {
  return [
    { key: 'compose', label: 'Zapsat', disabled: false },
    ...(isMedic ? [{ key: 'link' as const, label: 'Odkaz pro rodiče', disabled: false }] : []),
    { key: 'call', label: 'Volat zástupci', disabled: phone === null },
  ];
}

/**
 * The native sheet: ActionSheetIOS on iOS, where a disabled action stays in
 * place, greyed, with *Telefon chybí* as the message. Android has no sheet in
 * React Native, so the fallback is an Alert, which holds at most three
 * buttons and cannot grey one: a disabled action is left out and named in the
 * message, and tapping outside cancels.
 */
export function showRowActions(
  title: string,
  actions: readonly RowAction[],
  onSelect: (key: RowActionKey) => void,
): void {
  const message = actions.some((action) => action.disabled && action.key === 'call')
    ? PHONE_MISSING
    : undefined;
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        ...(message ? { message } : {}),
        options: [...actions.map((action) => action.label), 'Zrušit'],
        cancelButtonIndex: actions.length,
        disabledButtonIndices: actions.flatMap((action, index) => (action.disabled ? [index] : [])),
      },
      (index) => {
        const action = actions[index];
        if (action && !action.disabled) onSelect(action.key);
      },
    );
    return;
  }
  Alert.alert(
    title,
    message,
    actions
      .filter((action) => !action.disabled)
      .map((action) => ({ text: action.label, onPress: () => onSelect(action.key) })),
    { cancelable: true },
  );
}
