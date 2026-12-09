import { useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { DoseSheet } from '../../../src/features/today/DoseSheet';

/** `/today/dose?planId=…&slotAt=…` */
export default function DoseRoute() {
  const { planId, slotAt } = useLocalSearchParams<{ planId: string; slotAt: string }>();
  return <WithCamp render={(camp) => <DoseSheet camp={camp} planId={planId} slotAt={slotAt} />} />;
}
