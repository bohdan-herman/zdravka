import { Redirect, useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { ChildEditorScreen } from '../../../src/features/children/ChildEditorScreen';
import { useChildPrefill } from '../../../src/features/inbox/useSubmissionPrefill';

/**
 * `/children/edit` adds a child, `/children/edit?childId=…` edits one,
 * `&fromSubmission=…` merges a parent's questionnaire in. Medic only.
 */
export default function ChildEditRoute() {
  const { childId, fromSubmission } = useLocalSearchParams<{ childId?: string; fromSubmission?: string }>();
  const { loaded, prefill, source } = useChildPrefill(fromSubmission);
  if (!loaded) return null;
  return (
    <WithCamp
      render={(camp) =>
        camp.role === 'medic' ? (
          <ChildEditorScreen camp={camp} childId={childId ?? null} prefill={prefill} prefillSource={source} />
        ) : (
          <Redirect href="/children" />
        )
      }
    />
  );
}
