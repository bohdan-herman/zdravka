import { Redirect, useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../src/features/camp/WithCamp';
import { ChildPicker } from '../../src/features/diary/ChildPicker';
import { parseComposerKind } from '../../src/features/diary/entry-form';

/** `/compose/child?kind=…` */
export default function ComposeChildRoute() {
  const kind = parseComposerKind(useLocalSearchParams<{ kind?: string }>().kind);
  if (!kind) return <Redirect href="/compose" />;
  return <WithCamp render={(camp) => <ChildPicker camp={camp} kind={kind} />} />;
}
