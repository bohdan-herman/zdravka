import { useNavigation, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

/**
 * Leaving the composer (A4) or an editor (A9, 05 § 3): with unsaved changes
 * a confirmation asks first (back, swipe, Zrušit); after saving it closes at
 * once. By default the whole composer stack closes; an editor passes where to
 * go after a save.
 */
export function useComposerExit(dirty: boolean, scope: 'composer' | 'screen' = 'composer') {
  const navigation = useNavigation();
  // The composer is a stack inside the root stack: going back on the parent closes it whole.
  const leave = () => (scope === 'composer' ? navigation.getParent() : navigation)?.goBack();
  const [closing, setClosing] = useState(false);
  const after = useRef<(() => void) | null>(null);
  usePreventRemove(dirty && !closing, ({ data }) => {
    Alert.alert('Zahodit záznam?', 'Rozepsaný záznam se neuloží.', [
      { text: 'Psát dál', style: 'cancel' },
      { text: 'Zahodit', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
  useEffect(() => {
    if (!closing) return;
    if (after.current) after.current();
    else (scope === 'composer' ? navigation.getParent() : navigation)?.goBack();
  }, [closing, navigation, scope]);
  return {
    /** After a save: no confirmation; `then` navigates instead of closing the composer stack. */
    close: (then?: () => void) => {
      after.current = then ?? null;
      setClosing(true);
    },
    /** *Zrušit*: confirms when something was typed. */
    cancel: leave,
  };
}
