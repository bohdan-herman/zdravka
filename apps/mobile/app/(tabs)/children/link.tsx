import { Redirect, useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { ParentLinkSheet } from '../../../src/features/parents/ParentLinkSheet';

/** `/children/link?childId=…` — medic only. */
export default function ParentLinkRoute() {
  const { childId } = useLocalSearchParams<{ childId: string }>();
  return (
    <WithCamp
      render={(camp) =>
        camp.role === 'medic' ? (
          <ParentLinkSheet camp={camp} childId={childId} />
        ) : (
          <Redirect href="/children" />
        )
      }
    />
  );
}
