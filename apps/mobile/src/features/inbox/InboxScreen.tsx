import type { ReviewOutcome } from '@zdravka/contracts';
import { declarationOpen } from '@zdravka/domain';
import { FlashList } from '@shopify/flash-list';
import { isRunningInExpoGo } from 'expo';
import { router, Stack } from 'expo-router';
import { Inbox } from 'lucide-react-native';
import { useState } from 'react';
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
import { useToast } from '../../ui/Toast';
import { BoardSummary, boardCounts } from './BoardSummary';
import { filterItems, type InboxFilter, type InboxItem } from './inbox';
import { appendReview } from './inbox-repo';
import { InboxRow } from './InboxRow';
import { useInbox } from './useInbox';

const TOAST: Record<ReviewOutcome, string> = {
  accepted: 'Převzato',
  dismissed: 'Bez změn',
  flagged: 'Označeno',
};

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
  const unread = inbox.items.filter((item) => item.state === 'unread').length;
  const flagged = inbox.items.filter((item) => item.state === 'flagged').length;
  const visible = filterItems(inbox.items, filter);
  const inWindow = declarationOpen(inbox.today, camp.startsOn);

  function review(item: InboxItem, outcome: ReviewOutcome) {
    appendReview(database.db, camp.id, item.id, outcome);
    toast.show(TOAST[outcome]);
    const target = outcome === 'accepted' ? acceptTarget(item) : null;
    if (target) router.push(target);
  }

  const header = (
    <View>
      {inWindow ? (
        <BoardSummary counts={boardCounts(inbox.board)} onPress={() => router.push('/inbox/departure')} />
      ) : null}
      <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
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
    inbox.items.length === 0 ? (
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
      <View style={{ padding: 16 }}>
        <AppText tone="secondary">Nic označeného.</AppText>
      </View>
    ) : filter === 'unread' ? (
      <View style={{ padding: 16, gap: 4 }}>
        <AppText weight="semibold">Všechno vyřízeno.</AppText>
        {inbox.items[0] ? (
          <AppText tone="secondary">{`Poslední položka ${formatInstant(inbox.items[0].submittedAt, camp.timezone)}`}</AppText>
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
