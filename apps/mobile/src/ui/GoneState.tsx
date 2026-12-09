import { router } from 'expo-router';
import { SearchX } from 'lucide-react-native';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Screen } from './Screen';

/**
 * A sheet whose record disappeared (removed on another phone, wiped by the
 * retention purge): the cause, the next step and a way out (03 § Error
 * states, mi-M10), never bare text.
 */
export function GoneState({ title, text }: { title: string; text: string }) {
  return (
    <Screen>
      <EmptyState
        icon={SearchX}
        title={title}
        text={text}
        action={<Button label="Zavřít" variant="secondary" size="lg" onPress={() => router.back()} />}
      />
    </Screen>
  );
}
