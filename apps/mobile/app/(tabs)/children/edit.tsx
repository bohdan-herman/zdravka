import { Redirect, useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { ChildEditorScreen } from '../../../src/features/children/ChildEditorScreen';

/** `/children/edit` adds a child, `/children/edit?childId=…` edits one. Medic only. */
export default function ChildEditRoute() {
  const { childId } = useLocalSearchParams<{ childId?: string }>();
  return (
    <WithCamp
      render={(camp) =>
        camp.role === 'medic' ? (
          <ChildEditorScreen camp={camp} childId={childId ?? null} />
        ) : (
          <Redirect href="/children" />
        )
      }
    />
  );
}
