import { useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { CheckSheet } from '../../../src/features/today/CheckSheet';

/** `/today/check?tickId=…&check=day3|day14` */
export default function CheckRoute() {
  const { tickId, check } = useLocalSearchParams<{ tickId?: string; check?: string }>();
  if (!tickId || (check !== 'day3' && check !== 'day14')) return null;
  return <WithCamp render={(camp) => <CheckSheet camp={camp} tickId={tickId} check={check} />} />;
}
