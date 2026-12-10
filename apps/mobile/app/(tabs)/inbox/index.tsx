import { Redirect } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { InboxScreen } from '../../../src/features/inbox/InboxScreen';

/** *Došlé* — medic only; leaders never see parents' submissions (RLS sends them none). */
export default function InboxRoute() {
  return (
    <WithCamp
      render={(camp) => (camp.role === 'medic' ? <InboxScreen camp={camp} /> : <Redirect href="/today" />)}
    />
  );
}
