import { Redirect } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { DepartureScreen } from '../../../src/features/inbox/DepartureScreen';

export default function DepartureRoute() {
  return (
    <WithCamp
      render={(camp) =>
        camp.role === 'medic' ? <DepartureScreen camp={camp} /> : <Redirect href="/today" />
      }
    />
  );
}
