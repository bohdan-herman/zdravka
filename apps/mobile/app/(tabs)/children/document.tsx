import { Redirect, useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../../src/features/camp/WithCamp';
import { DocumentViewer } from '../../../src/features/documents/DocumentViewer';

/** `/children/document?documentId=…` — medic only (leaders never hold documents). */
export default function DocumentRoute() {
  const { documentId } = useLocalSearchParams<{ documentId: string }>();
  return (
    <WithCamp
      render={(camp) =>
        camp.role === 'medic' ? (
          <DocumentViewer camp={camp} documentId={documentId} />
        ) : (
          <Redirect href="/children" />
        )
      }
    />
  );
}
