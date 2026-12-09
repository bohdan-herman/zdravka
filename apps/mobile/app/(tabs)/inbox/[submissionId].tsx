import { Redirect, useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { SubmissionDetailScreen } from '../../../src/features/inbox/SubmissionDetailScreen';

export default function SubmissionRoute() {
  const { submissionId } = useLocalSearchParams<{ submissionId: string }>();
  return (
    <WithCamp
      render={(camp) =>
        camp.role === 'medic' ? (
          <SubmissionDetailScreen camp={camp} submissionId={submissionId} />
        ) : (
          <Redirect href="/today" />
        )
      }
    />
  );
}
