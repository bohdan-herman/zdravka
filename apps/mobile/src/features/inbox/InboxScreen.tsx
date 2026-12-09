import type { ReviewOutcome } from '@zdravka/contracts';
import { declarationOpen } from '@zdravka/domain';
import { FlashList } from '@shopify/flash-list';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { theme } from '@zdravka/tokens/native';
import { View } from 'react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import { SyncPill } from '../../sync/SyncPill';
import { useSync } from '../../sync/SyncProvider';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { SkeletonRows } from '../../ui/Skeleton';
import { DemoNotice } from '../camp/DemoNotice';
import { BoardSummary, boardCounts } from './BoardSummary';
import { InboxEmpty } from './InboxEmpty';
import type { InboxFilter, InboxItem } from './inbox';
import { InboxRow } from './InboxRow';
import { flushStagedReviews, useStagedReviews, visibleItems, withStaged } from './triage';
import { useInbox } from './useInbox';
import { useTriage } from './useTriage';

/** 04 § A11 — *Došlé* (US-16), medic only: triage works offline; reviews queue in the outbox. */
export function InboxScreen({ camp }: { camp: LocalCamp }) {
  const { requestSync } = useSync();
  const triage = useTriage(camp);
  const inbox = useInbox(camp);
  const [filter, setFilter] = useState<InboxFilter>('unread');
  const staged = useStagedReviews();
  const items = withStaged(inbox.items, staged);
  const unread = items.filter((item) => item.state === 'unread').length;
  const flagged = items.filter((item) => item.state === 'flagged').length;
  const visible = visibleItems(items, filter, staged);
  const inWindow = declarationOpen(inbox.today, camp.startsOn);
  const failed = [...staged.values()].filter((review) => review.failed).length;

  function review(item: InboxItem, outcome: ReviewOutcome) {
    const { editor } = triage(item, item.childName, outcome);
    if (editor) router.push(editor);
  }

  const header = (
    <View>
      {failed > 0 ? <TriageFailed onRetry={() => void flushStagedReviews()} /> : null}
      {inWindow ? (
        <BoardSummary counts={boardCounts(inbox.board)} onPress={() => router.push('/inbox/departure')} />
      ) : null}
      <View style={{ paddingHorizontal: theme.screenMargin, paddingBottom: theme.space[2] }}>
        <ChoiceGroup<InboxFilter>
          label="Filtr"
          labelHidden
          layout="segmented"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'unread', label: `Nepřečtené · ${unread}` },
            { value: 'all', label: 'Vše' },
            { value: 'flagged', label: `Označené · ${flagged}` },
          ]}
        />
      </View>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: 'Došlé', headerLargeTitle: true, headerRight: () => <SyncPill /> }} />
      {inbox.loaded ? (
        <FlashList<InboxItem>
          data={visible}
          keyExtractor={(item) => item.id}
          contentInsetAdjustmentBehavior="automatic"
          ListHeaderComponent={header}
          ListEmptyComponent={<InboxEmpty items={items} filter={filter} timeZone={camp.timezone} />}
          ListFooterComponent={<DemoNotice camp={camp} />}
          refreshing={false}
          onRefresh={() => requestSync()}
          renderItem={({ item }) => (
            <InboxRow
              item={item}
              timeZone={camp.timezone}
              onReview={(outcome) => review(item, outcome)}
              onOpen={() =>
                router.push({ pathname: '/inbox/[submissionId]', params: { submissionId: item.id } })
              }
            />
          )}
        />
      ) : (
        <View style={{ paddingHorizontal: theme.screenMargin }}>
          <SkeletonRows count={4} />
        </View>
      )}
    </>
  );
}

/** A triage the phone could not write stays staged; the medic can retry (design N-6). */
export function TriageFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={{ paddingHorizontal: theme.screenMargin, paddingTop: theme.space[3] }}>
      <Callout
        variant="danger"
        title={TRIAGE_FAILED}
        action={<Button label="Zkusit znovu" variant="secondary" onPress={onRetry} />}
      >
        <AppText variant="footnote">
          Rozhodnutí zůstalo v telefonu. Zkuste to znovu, nebo aplikaci restartujte.
        </AppText>
      </Callout>
    </View>
  );
}

export const TRIAGE_FAILED = 'Třídění se nepodařilo uložit';
