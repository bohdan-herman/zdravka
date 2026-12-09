import type { ReviewOutcome } from '@zdravka/contracts';
import { declarationOpen } from '@zdravka/domain';
import { FlashList } from '@shopify/flash-list';
import { isRunningInExpoGo } from 'expo';
import { router, Stack } from 'expo-router';
import { Inbox } from 'lucide-react-native';
import { useState } from 'react';
import { theme } from '@zdravka/tokens/native';
import { Platform, View } from 'react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import { SyncPill } from '../../sync/SyncPill';
import { useSync } from '../../sync/SyncProvider';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { EmptyState } from '../../ui/EmptyState';
import { formatInstant } from '../../ui/format';
import { SkeletonRows } from '../../ui/Skeleton';
import { DemoNotice } from '../camp/DemoNotice';
import { BoardSummary, boardCounts } from './BoardSummary';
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

  const empty =
    items.length === 0 ? (
      <EmptyState
        icon={Inbox}
        title="Zatím nic nedošlo."
        text={`Pošlete rodičům odkaz z karty dítěte — dotazníky a prohlášení se objeví tady.${
          Platform.OS === 'ios' && isRunningInExpoGo()
            ? ' Na iPhonu se nové položky ukážou po otevření aplikace.'
            : ''
        }`}
      />
    ) : filter === 'flagged' ? (
      <View style={{ padding: theme.screenMargin }}>
        <AppText tone="secondary">Nic označeného.</AppText>
      </View>
    ) : filter === 'unread' ? (
      <View style={{ padding: theme.screenMargin, gap: theme.space[1] }}>
        <AppText weight="semibold">Všechno vyřízeno.</AppText>
        {items[0] ? (
          <AppText tone="secondary">{`Poslední položka ${formatInstant(items[0].submittedAt, camp.timezone)}`}</AppText>
        ) : null}
      </View>
    ) : null;

  return (
    <>
      <Stack.Screen options={{ title: 'Došlé', headerLargeTitle: true, headerRight: () => <SyncPill /> }} />
      {inbox.loaded ? (
        <FlashList<InboxItem>
          data={visible}
          keyExtractor={(item) => item.id}
          contentInsetAdjustmentBehavior="automatic"
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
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
        <SkeletonRows count={4} />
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
