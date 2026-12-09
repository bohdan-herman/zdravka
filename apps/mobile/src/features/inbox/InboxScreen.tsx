import type { ReviewOutcome } from '@zdravka/contracts';
import { declarationOpen } from '@zdravka/domain';
import { FlashList } from '@shopify/flash-list';
import { isRunningInExpoGo } from 'expo';
import { router, Stack } from 'expo-router';
import { Inbox } from 'lucide-react-native';
import { useState } from 'react';
import { theme } from '@zdravka/tokens/native';
import { Platform, View } from 'react-native';
import { useDatabase } from '../../local-db/database-context';
import type { LocalCamp } from '../../local-db/camps-repo';
import { SyncPill } from '../../sync/SyncPill';
import { useSync } from '../../sync/SyncProvider';
import { AppText } from '../../ui/AppText';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { EmptyState } from '../../ui/EmptyState';
import { formatInstant } from '../../ui/format';
import { SkeletonRows } from '../../ui/Skeleton';
import { haptic } from '../../ui/haptics';
import { useToast } from '../../ui/Toast';
import { DemoNotice } from '../camp/DemoNotice';
import { BoardSummary, boardCounts } from './BoardSummary';
import type { InboxFilter, InboxItem } from './inbox';
import { InboxRow } from './InboxRow';
import { stageReview, triageToast, useStagedReviews, visibleItems, withStaged } from './triage';
import { useInbox } from './useInbox';

/** Where *Převzít* leads: a questionnaire opens the child editor prefilled (A11 success). */
export function acceptTarget(item: Pick<InboxItem, 'id' | 'kind' | 'childId'>) {
  return item.kind === 'declaration'
    ? null
    : ({ pathname: '/children/edit', params: { childId: item.childId, fromSubmission: item.id } } as const);
}

/** 04 § A11 — *Došlé* (US-16), medic only: triage works offline; reviews queue in the outbox. */
export function InboxScreen({ camp }: { camp: LocalCamp }) {
  const { database } = useDatabase();
  const { requestSync } = useSync();
  const toast = useToast();
  const inbox = useInbox(camp);
  const [filter, setFilter] = useState<InboxFilter>('unread');
  const staged = useStagedReviews();
  const items = withStaged(inbox.items, staged);
  const unread = items.filter((item) => item.state === 'unread').length;
  const flagged = items.filter((item) => item.state === 'flagged').length;
  const visible = visibleItems(items, filter, staged);
  const inWindow = declarationOpen(inbox.today, camp.startsOn);

  function review(item: InboxItem, outcome: ReviewOutcome) {
    const undo = stageReview(database.db, camp.id, item.id, outcome);
    toast.show(triageToast(outcome, item.childName), {
      label: 'Zpět',
      onPress: () => {
        haptic('undo');
        undo();
      },
    });
    const target = outcome === 'accepted' ? acceptTarget(item) : null;
    if (target) router.push(target);
  }

  const header = (
    <View>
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
