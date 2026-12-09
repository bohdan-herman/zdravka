import { Redirect, useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { ChildEditorScreen } from '../../../src/features/children/ChildEditorScreen';
import { useChildPrefill } from '../../../src/features/inbox/useSubmissionPrefill';

/**
 * `/children/edit` adds a child, `/children/edit?childId=…` edits one,
 * `&fromSubmission=…` merges a parent's questionnaire in and accepts it with
 * the save (*Převzít*, design N-3). Medic only.
 */
export default function ChildEditRoute() {
  const { childId, fromSubmission } = useLocalSearchParams<{ childId?: string; fromSubmission?: string }>();
  const { loaded, prefill, source } = useChildPrefill(fromSubmission);
  if (!loaded) return null;
  return (
    <WithCamp
      render={(camp) =>
        camp.role === 'medic' ? (
          <ChildEditorScreen
            camp={camp}
            childId={childId ?? null}
            prefill={prefill}
            prefillSource={source}
            acceptSubmissionId={source ? fromSubmission : undefined}
          />
        ) : (
          <Redirect href="/children" />
        )
      }
    />
  );
}
