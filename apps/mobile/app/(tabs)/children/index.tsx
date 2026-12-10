import { WithCamp } from '../../../src/features/camp/WithCamp';
import { ChildrenScreen } from '../../../src/features/children/ChildrenScreen';

export default function ChildrenRoute() {
  return <WithCamp render={(camp) => <ChildrenScreen camp={camp} />} />;
}
