import { Redirect, useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { PlanEditorScreen } from '../../../src/features/children/PlanEditorScreen';
import { usePlanPrefill } from '../../../src/features/inbox/useSubmissionPrefill';

/** `/children/plan?childId=…[&planId=…][&fromSubmission=…&medicine=…]`. Medic only. */
export default function PlanEditRoute() {
  const { childId, planId, fromSubmission, medicine } = useLocalSearchParams<{
    childId: string;
    planId?: string;
    fromSubmission?: string;
    medicine?: string;
  }>();
  const { loaded, prefill } = usePlanPrefill(fromSubmission, medicine);
  if (!loaded) return null;
  return (
    <WithCamp
      render={(camp) =>
        camp.role === 'medic' ? (
          <PlanEditorScreen camp={camp} childId={childId} planId={planId ?? null} prefill={prefill} />
        ) : (
          <Redirect href="/children" />
        )
      }
    />
  );
}
