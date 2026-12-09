import { Redirect, useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { PlanEditorScreen } from '../../../src/features/children/PlanEditorScreen';

/** `/children/plan?childId=…[&planId=…]`. Medic only. */
export default function PlanEditRoute() {
  const { childId, planId } = useLocalSearchParams<{ childId: string; planId?: string }>();
  return (
    <WithCamp
      render={(camp) =>
        camp.role === 'medic' ? (
          <PlanEditorScreen camp={camp} childId={childId} planId={planId ?? null} />
        ) : (
          <Redirect href="/children" />
        )
      }
    />
  );
}
