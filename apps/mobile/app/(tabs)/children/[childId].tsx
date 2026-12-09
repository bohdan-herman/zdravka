import { useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { ChildCardScreen } from '../../../src/features/children/ChildCardScreen';

export default function ChildRoute() {
  const { childId } = useLocalSearchParams<{ childId: string }>();
  return <WithCamp render={(camp) => <ChildCardScreen camp={camp} childId={childId} />} />;
}
