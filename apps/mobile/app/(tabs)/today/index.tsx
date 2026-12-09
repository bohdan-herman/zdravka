import { WithCamp } from '../../../src/features/camp/WithCamp';
import { TodayScreen } from '../../../src/features/today/TodayScreen';

export default function TodayRoute() {
  return <WithCamp render={(camp) => <TodayScreen camp={camp} />} />;
}
