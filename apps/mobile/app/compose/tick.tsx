import { Redirect, useLocalSearchParams } from 'expo-router';
import { WithCamp } from '../../src/features/camp/WithCamp';
import { TickComposer } from '../../src/features/diary/TickComposer';

/** `/compose/tick?childId=…[&supersedesId=…][&occurredAt=…]` */
export default function ComposeTickRoute() {
  const params = useLocalSearchParams<{ childId?: string; supersedesId?: string; occurredAt?: string }>();
  const { childId } = params;
  if (!childId) return <Redirect href="/compose" />;
  const occurredAt =
    params.occurredAt && !Number.isNaN(Date.parse(params.occurredAt)) ? params.occurredAt : undefined;
  return (
    <WithCamp
      render={(camp) => (
        <TickComposer
          camp={camp}
          childId={childId}
          supersedesId={params.supersedesId}
          occurredAt={occurredAt}
        />
      )}
    />
  );
}
