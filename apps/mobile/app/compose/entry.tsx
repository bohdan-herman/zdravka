import { Redirect, useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../src/features/camp/WithCamp';
import { EntryComposer } from '../../src/features/diary/EntryComposer';
import { parseComposerKind } from '../../src/features/diary/entry-form';

/** `/compose/entry?kind=…&childId=…[&supersedesId=…]` */
export default function ComposeEntryRoute() {
  const params = useLocalSearchParams<{ kind?: string; childId?: string; supersedesId?: string }>();
  const kind = parseComposerKind(params.kind);
  const { childId } = params;
  if (!kind || kind === 'tick' || !childId) return <Redirect href="/compose" />;
  return (
    <WithCamp
      render={(camp) => (
        <EntryComposer camp={camp} kind={kind} childId={childId} supersedesId={params.supersedesId} />
      )}
    />
  );
}
