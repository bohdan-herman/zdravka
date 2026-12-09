import { useNavigation, usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

/**
 * Leaving the composer (A4): with unsaved changes a confirmation asks first;
 * after saving the whole composer closes at once.
 */
export function useComposerExit(dirty: boolean) {
  const navigation = useNavigation();
  const [closing, setClosing] = useState(false);
  usePreventRemove(dirty && !closing, ({ data }) => {
    Alert.alert('Zahodit záznam?', 'Rozepsaný záznam se neuloží.', [
      { text: 'Psát dál', style: 'cancel' },
      { text: 'Zahodit', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
  useEffect(() => {
    // The composer is a stack inside the root stack: going back on the parent closes it whole.
    if (closing) navigation.getParent()?.goBack();
  }, [closing, navigation]);
  return {
    /** After a save: no confirmation. */
    close: () => setClosing(true),
    /** *Zrušit*: confirms when something was typed. */
    cancel: () => navigation.getParent()?.goBack(),
  };
}
