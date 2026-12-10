import { WithCamp } from '../src/features/camp/WithCamp';
import { SyncScreen } from '../src/features/sync/SyncScreen';

export default function SyncRoute() {
  return <WithCamp render={(camp) => <SyncScreen camp={camp} />} />;
}
