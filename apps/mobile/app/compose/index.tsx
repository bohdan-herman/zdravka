import { useLocalSearchParams } from 'expo-router';
import { KindChooser } from '../../src/features/diary/KindChooser';

/** `/compose?childId=…` — from a child card the child is preset. */
export default function ComposeRoute() {
  const { childId } = useLocalSearchParams<{ childId?: string }>();
  return <KindChooser childId={childId} />;
}
