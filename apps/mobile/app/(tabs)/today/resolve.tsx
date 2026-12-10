import { useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { ResolveScreen } from '../../../src/features/today/ResolveScreen';

/** `/today/resolve?planId=…&slotAt=…` */
export default function ResolveRoute() {
  const { planId, slotAt } = useLocalSearchParams<{ planId: string; slotAt: string }>();
  return <WithCamp render={(camp) => <ResolveScreen camp={camp} planId={planId} slotAt={slotAt} />} />;
}
