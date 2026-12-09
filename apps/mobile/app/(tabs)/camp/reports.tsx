import { Redirect } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { PublishReportsScreen } from '../../../src/features/reports/PublishReportsScreen';

export default function ReportsRoute() {
  return (
    <WithCamp
      render={(camp) =>
        camp.role === 'medic' ? <PublishReportsScreen camp={camp} /> : <Redirect href="/camp" />
      }
    />
  );
}
