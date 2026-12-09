import { Redirect, useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { CaptureScreen } from '../../../src/features/documents/CaptureScreen';

/** `/children/capture?childId=…` — medic only. */
export default function CaptureRoute() {
  const { childId } = useLocalSearchParams<{ childId: string }>();
  return (
    <WithCamp
      render={(camp) =>
        camp.role === 'medic' ? (
          <CaptureScreen camp={camp} childId={childId} />
        ) : (
          <Redirect href="/children" />
        )
      }
    />
  );
}
