import { childCount, slotKey, stateOf, type RoundProgress, type Slot } from '@zdravka/domain';
import { theme } from '@zdravka/tokens/native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { ChevronRight, SearchCheck, Sun } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { settings } from '../../local-db/schema';
import {
  NOTIFICATION_PRIMER_SEEN,
  REMINDER_SETTING_KEYS,
  reminderSettingsFrom,
  SWIPE_HINT_COUNT,
  writeSetting,
} from '../../notifications/reminder-settings';
import { useReminders } from '../../notifications/ReminderProvider';
import { SyncPill } from '../../sync/SyncPill';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { EmptyState } from '../../ui/EmptyState';
import { Fab } from '../../ui/Fab';
import { formatClock, formatInstant } from '../../ui/format';
import { ProgressRing } from '../../ui/ProgressRing';
import { SkeletonRows } from '../../ui/Skeleton';
import { useColors } from '../../ui/theme';
import { haptic } from '../../ui/haptics';
import { useToast } from '../../ui/Toast';
import { DemoNotice } from '../camp/DemoNotice';
import {
  advanceHold,
  animatesLayout,
  COMPLETED_HOLD_MS,
  EMPTY_HOLD,
  releaseHold,
  settleCollapse,
  shownPhase,
} from './completed-hold';
import { recordDose } from './dose-repo';
import { DoseRow } from './DoseRow';
import type { SwipeOutcome } from './swipe';
import { recordedToast, todaySubtitle } from './today-format';
import { checkLabel } from '../diary/follow-up-form';
import { useDueChecks, type CheckItem } from './useDueChecks';
import { useTodayData, type DoubleDoseAlert, type TodayData } from './useTodayData';

/** The hint line shows until three swipes were committed (03 § Dose row). */
const HINT_SWIPES = 3;
/** …and not at text sizes above 150 %. */
const HINT_MAX_FONT_SCALE = 1.5;
/** A round opened from a notification is highlighted this long (A1). */
const HIGHLIGHT_MS = 1_000;
/** At most two callouts stack; more collapse (03 § Callout). */
const MAX_CALLOUTS = 2;
const NO_LAYOUT = {};
/** iOS native tabs draw over the content; the FAB and the last row clear the bar. */
const IOS_TAB_BAR = 64;

/**
 * The round header (03 § Round header). The heading role sits on the element
 * that takes the press, so VoiceOver keeps the heading (mi-M8); the text
 * column takes the remaining width and wraps at large text (MJ-7).
 */
function RoundHeader({
  progress,
  highlighted,
  onCollapse,
}: {
  progress: RoundProgress;
  highlighted: boolean;
  onCollapse?: (() => void) | undefined;
}) {
  const colors = useColors();
  const { round, phase, done, total } = progress;
  const finished = phase === 'done';
  const tag = phase === 'current' ? 'PRÁVĚ TEĎ' : phase === 'overdue' ? 'PO ČASE' : null;
  const label = [tag?.toLowerCase(), `${round.time} ${round.name}`, `podáno ${done} ze ${total}`]
    .filter(Boolean)
    .join(', ');
  const content = (
    <>
      <ProgressRing done={done} total={total} />
      <View style={{ flex: 1 }}>
        {tag ? (
          <AppText variant="caption" weight="bold" tone={phase === 'overdue' ? 'warning' : 'accent'}>
            {tag}
          </AppText>
        ) : null}
        <AppText variant="title2" weight="bold" tabular tone={finished ? 'secondary' : 'primary'}>
          {`${round.time} ${round.name}`}
        </AppText>
      </View>
    </>
  );
  const style = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: theme.space[3],
    paddingHorizontal: theme.screenMargin,
    paddingVertical: theme.space[3],
    backgroundColor: highlighted ? colors.accentSubtle : 'transparent',
  };
  if (!onCollapse) {
    return (
      <View accessible accessibilityRole="header" accessibilityLabel={label} style={style}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="header"
      accessibilityLabel={label}
      accessibilityState={{ expanded: true }}
      accessibilityHint="Sbalí kolo"
      onPress={onCollapse}
      style={style}
    >
      {content}
    </Pressable>
  );
}

type RecordArgs = { slot: Slot; outcome: SwipeOutcome };

function RoundRows({
  progress,
  data,
  camp,
  againMinutes,
  onRecord,
}: {
  progress: RoundProgress;
  data: TodayData;
  camp: LocalCamp;
  againMinutes: number;
  onRecord: (args: RecordArgs) => void;
}) {
  const colors = useColors();
  return (
    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSubtle }}>
      {progress.round.slots.map((slot) => {
        const child = data.children.get(slot.childId);
        const plan = data.plans.get(slot.planId);
        if (!child || !plan) return null;
        const state = stateOf(data.states, slot);
        const latest = state.latest;
        const params = { planId: slot.planId, slotAt: slot.slotAt };
        return (
          <DoseRow
            key={slotKey(slot)}
            childName={`${child.firstName} ${child.lastName}`}
            allergies={child.allergies.trim() === '' ? null : child.allergies.trim()}
            medicine={plan.drugName}
            doseLine={[plan.doseText, plan.instructions].filter(Boolean).join(', ')}
            state={state}
            pending={latest !== null && data.pendingDoseIds.has(latest.id)}
            past={progress.phase === 'overdue'}
            againAt={
              latest?.status === 'absent'
                ? formatClock(
                    new Date(Date.parse(latest.recordedAt) + againMinutes * 60_000).toISOString(),
                    camp.timezone,
                  )
                : null
            }
            againMinutes={againMinutes}
            outcomeLine={
              latest && latest.status !== 'absent'
                ? `${formatClock(latest.recordedAt, camp.timezone)} · ${latest.recordedByName}`
                : null
            }
            onRecord={(outcome) => onRecord({ slot, outcome })}
            onOpen={() => router.push({ pathname: '/today/dose', params })}
            onResolve={() => router.push({ pathname: '/today/resolve', params })}
          />
        );
      })}
    </View>
  );
}

function DoubleDoseCard({ alert, data, camp }: { alert: DoubleDoseAlert; data: TodayData; camp: LocalCamp }) {
  const child = data.children.get(alert.slot.childId);
  const plan = data.plans.get(alert.slot.planId);
  if (!child || !plan) return null;
  const who = alert.state.givenEvents
    .map((event) => `${event.recordedByName} ${formatClock(event.recordedAt, camp.timezone)}`)
    .join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Možná dvojitá dávka. ${child.firstName} ${child.lastName}, ${plan.drugName}, ${formatInstant(alert.slot.slotAt, camp.timezone, data.now)}. ${who}. Vyřešit`}
      onPress={() =>
        router.push({
          pathname: '/today/resolve',
          params: { planId: alert.slot.planId, slotAt: alert.slot.slotAt },
        })
      }
    >
      <Callout variant="danger" title="Možná dvojitá dávka · Vyřešit ›">
        {`${child.firstName} ${child.lastName} · ${plan.drugName}, ${formatInstant(alert.slot.slotAt, camp.timezone, data.now)}\n${who}`}
      </Callout>
    </Pressable>
  );
}

function useHighlightedRound(): string | null {
  const { round } = useLocalSearchParams<{ round?: string }>();
  const [faded, setFaded] = useState<string | null>(null);
  useEffect(() => {
    if (!round) return;
    const timer = setTimeout(() => setFaded(round), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [round]);
  return round && round !== faded ? round : null;
}

/** 04 § A1 — *Dnes*: the right dose to the right child now, recorded with one swipe, offline. */
export function TodayScreen({ camp }: { camp: LocalCamp }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const { database } = useDatabase();
  const toast = useToast();
  const reminders = useReminders();
  const data = useTodayData(camp);
  const { checks } = useDueChecks(camp, data.today);
  const highlighted = useHighlightedRound();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const prefRows = useLiveQuery(database.db.select().from(settings));
  const prefs = reminderSettingsFrom(
    prefRows.data.filter((row) => REMINDER_SETTING_KEYS.includes(row.key)),
    camp.role,
  );
  const swipes = Number(prefRows.data.find((row) => row.key === SWIPE_HINT_COUNT)?.value ?? 0);
  const primerSeen = prefRows.data.some((row) => row.key === NOTIFICATION_PRIMER_SEEN);
  const askFirst =
    prefRows.updatedAt !== undefined &&
    prefs.enabled &&
    !primerSeen &&
    reminders.permissions?.notifications === 'undetermined';
  useEffect(() => {
    if (askFirst) router.push('/reminders-primer');
  }, [askFirst]);
  const isMedic = camp.role === 'medic';
  const reducedMotion = useReducedMotion();
  // A round finished under the finger stays where it is for 2 s (MJ-6). The hold
  // is derived during render, so the round never collapses for a frame.
  const [storedHold, setHold] = useState(EMPTY_HOLD);
  const hold = advanceHold(storedHold, data.rounds);
  if (hold !== storedHold) setHold(hold);
  const heldKey = [...hold.held.keys()].join('|');
  const holdStarted = useRef(new Map<string, number>());
  useEffect(() => {
    const now = Date.now();
    const started = holdStarted.current;
    const keys = heldKey === '' ? [] : heldKey.split('|');
    for (const key of started.keys()) if (!keys.includes(key)) started.delete(key);
    const timers = keys.map((key) => {
      const at = started.get(key) ?? now;
      started.set(key, at);
      return setTimeout(
        () => setHold((current) => releaseHold(current, key)),
        Math.max(0, at + COMPLETED_HOLD_MS - now),
      );
    });
    return () => timers.forEach(clearTimeout);
  }, [heldKey]);
  const collapsingKey = [...hold.collapsing].join('|');
  useEffect(() => {
    const keys = collapsingKey === '' ? [] : collapsingKey.split('|');
    const timers = keys.map((key) =>
      setTimeout(() => setHold((current) => settleCollapse(current, key)), theme.duration.base),
    );
    return () => timers.forEach(clearTimeout);
  }, [collapsingKey]);

  function record({ slot, outcome }: RecordArgs) {
    const child = data.children.get(slot.childId);
    if (!child) return;
    const previous = stateOf(data.states, slot).status;
    const base = {
      campId: camp.id,
      childId: slot.childId,
      planId: slot.planId,
      slotAt: slot.slotAt,
      note: null,
    };
    try {
      recordDose(database.db, { ...base, status: outcome });
    } catch {
      toast.show('Záznam se nepodařilo uložit — v telefonu není místo. Uvolněte místo a zkuste to znovu.');
      return;
    }
    if (swipes < HINT_SWIPES) writeSetting(database.db, SWIPE_HINT_COUNT, String(swipes + 1));
    // Undo appends a correction: back to what the slot said before, or open (latest record wins).
    toast.show(recordedToast(outcome, `${child.firstName} ${child.lastName}`), {
      label: 'Zpět',
      onPress: () => {
        haptic('undo');
        recordDose(database.db, { ...base, status: previous === 'open' ? 'undone' : previous });
      },
    });
  }

  const header = (
    <Stack.Screen options={{ title: 'Dnes', headerLargeTitle: true, headerRight: () => <SyncPill /> }} />
  );
  if (!data.loaded) return header;

  const callouts = [
    ...data.alerts.map((alert) => (
      <DoubleDoseCard key={slotKey(alert.slot)} alert={alert} data={data} camp={camp} />
    )),
    ...(prefs.enabled && reminders.permissions?.notifications === 'denied'
      ? [
          <Callout
            key="denied"
            variant="info"
            title="Připomínky jsou na tomto telefonu vypnuté."
            action={
              <Button
                label="Otevřít nastavení"
                variant="secondary"
                size="md"
                onPress={reminders.openSettings}
              />
            }
          >
            Kola uvidíte tady, ale telefon nezazvoní.
          </Callout>,
        ]
      : []),
    ...(prefs.enabled &&
    reminders.permissions?.exactAlarm === 'denied' &&
    reminders.permissions.notifications === 'granted'
      ? [
          <Callout
            key="exact"
            variant="warning"
            title="Připomínky mohou přijít pozdě"
            action={
              <Button
                label="Povolit"
                variant="secondary"
                size="md"
                onPress={() => void reminders.askForExactAlarms()}
              />
            }
          >
            Telefon bez povolení přesných budíků připomínky odkládá.
          </Callout>,
        ]
      : []),
  ];

  // Held rounds keep their place; in time order, which is also the overdue → current order.
  const bySlot = (a: RoundProgress, b: RoundProgress) => a.round.slotAt.localeCompare(b.round.slotAt);
  const shown = (p: RoundProgress) => shownPhase(hold, p);
  const active = data.rounds.filter((r) => shown(r) === 'overdue' || shown(r) === 'current').sort(bySlot);
  const later = data.rounds.filter((r) => shown(r) === 'upcoming').sort(bySlot);
  const finished = data.rounds.filter((r) => shown(r) === 'done');
  // The 200 ms height change when a held round collapses, and only then (design N-7);
  // none with reduced motion (03 § Round header).
  const layout =
    reducedMotion || !animatesLayout(hold)
      ? NO_LAYOUT
      : { layout: LinearTransition.duration(theme.duration.base) };
  const firstExpanded = active[0]?.round.slotAt ?? null;
  const showHint = swipes < HINT_SWIPES && fontScale <= HINT_MAX_FONT_SCALE && firstExpanded !== null;
  const toggle = (slotAt: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(slotAt)) next.delete(slotAt);
      else next.add(slotAt);
      return next;
    });

  const renderRound = (progress: RoundProgress, alwaysOpen: boolean) => {
    const open = alwaysOpen || expanded.has(progress.round.slotAt) || highlighted === progress.round.slotAt;
    if (!open) {
      const outstanding = progress.total - progress.done;
      return (
        <Pressable
          key={progress.round.slotAt}
          accessibilityRole="button"
          accessibilityState={{ expanded: false }}
          accessibilityLabel={`${progress.round.time} ${progress.round.name}, ${
            progress.phase === 'done'
              ? `hotovo ${progress.done} ze ${progress.total}`
              : childCount(outstanding)
          }`}
          onPress={() => toggle(progress.round.slotAt)}
          style={({ pressed }) => ({
            minHeight: theme.size.rowSingle,
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: theme.screenMargin,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.borderSubtle,
            backgroundColor: pressed ? colors.bgControl : 'transparent',
          })}
        >
          <View style={{ flex: 1 }}>
            <AppText tabular tone={progress.phase === 'done' ? 'secondary' : 'primary'} weight="semibold">
              {`${progress.round.time} ${progress.round.name}`}
            </AppText>
          </View>
          <AppText variant="footnote" tone="secondary">
            {progress.phase === 'done'
              ? `hotovo ${progress.done}/${progress.total}`
              : childCount(outstanding)}
          </AppText>
          <ChevronRight size={theme.size.iconMd} color={colors.textTertiary} strokeWidth={theme.iconStroke} />
        </Pressable>
      );
    }
    return (
      <View key={progress.round.slotAt}>
        <RoundHeader
          progress={progress}
          highlighted={highlighted === progress.round.slotAt}
          onCollapse={alwaysOpen ? undefined : () => toggle(progress.round.slotAt)}
        />
        <RoundRows
          progress={progress}
          data={data}
          camp={camp}
          againMinutes={prefs.intervalMin}
          onRecord={record}
        />
        {showHint && progress.round.slotAt === firstExpanded ? (
          <View style={{ paddingHorizontal: theme.screenMargin, paddingTop: theme.space[2] }}>
            <AppText variant="footnote" tone="secondary">
              → podáno · ← odmítnuto · ⇇ dlouze: není tu
            </AppText>
          </View>
        ) : null}
      </View>
    );
  };

  let body: React.ReactNode;
  if (!data.hasPlans && data.rounds.length === 0 && checks.length === 0) {
    body =
      camp.lastSyncAt === null ? (
        <View
          accessible
          accessibilityLabel="Stahuji data tábora…"
          style={{ paddingHorizontal: theme.screenMargin }}
        >
          <SkeletonRows count={3} />
        </View>
      ) : (
        <View style={{ paddingHorizontal: theme.screenMargin }}>
          <EmptyState
            icon={Sun}
            title="Dnes žádné léky ani kontroly."
            text="Až přidáte dítěti lék s časem podání, objeví se tady jako kolo s připomínkou. Úraz nebo klíště zapíšete tlačítkem Zapsat."
            action={
              isMedic ? <Button label="Přidat lék" onPress={() => router.navigate('/children')} /> : undefined
            }
          />
        </View>
      );
  } else {
    body = (
      <View style={{ gap: theme.space[4] }}>
        <Animated.View {...layout}>{active.map((progress) => renderRound(progress, true))}</Animated.View>
        {checks.length > 0 ? (
          <Animated.View {...layout}>
            <SectionTitle title="Kontroly" />
            {checks.map((item) => (
              <CheckRow key={`${item.tickId}:${item.check}`} item={item} data={data} />
            ))}
          </Animated.View>
        ) : null}
        {later.length > 0 ? (
          <Animated.View {...layout}>
            <SectionTitle title="Další kola" />
            {later.map((progress) => renderRound(progress, false))}
          </Animated.View>
        ) : null}
        {finished.length > 0 ? (
          <Animated.View {...layout}>
            {finished.map((progress) => renderRound(progress, false))}
          </Animated.View>
        ) : null}
        {active.length === 0 && later.length === 0 && data.nextRound ? (
          <View style={{ paddingHorizontal: theme.screenMargin }}>
            <AppText tone="secondary">
              {`Zítra ${data.nextRound.time} · ${data.nextRound.name} · ${childCount(data.nextRound.slots.length)}`}
            </AppText>
          </View>
        ) : null}
      </View>
    );
  }

  const tabBar = Platform.OS === 'ios' ? insets.bottom + IOS_TAB_BAR : 0;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.bgCanvas }}
        contentContainerStyle={{
          paddingTop: theme.space[2],
          // Room for the *Zapsat* button over the last row (A1: 120 pt).
          paddingBottom: theme.space[24] + theme.space[6] + (Platform.OS === 'android' ? insets.bottom : 0),
          gap: theme.space[4],
        }}
      >
        {header}
        <View style={{ paddingHorizontal: theme.screenMargin }}>
          <AppText tone="secondary">{todaySubtitle(data.today, camp)}</AppText>
        </View>
        {callouts.length > 0 ? (
          <View style={{ paddingHorizontal: theme.screenMargin, gap: theme.space[2] }}>
            {callouts.slice(0, MAX_CALLOUTS)}
            {callouts.length > MAX_CALLOUTS ? (
              <AppText
                variant="footnote"
                tone="secondary"
              >{`Další upozornění (${callouts.length - MAX_CALLOUTS})`}</AppText>
            ) : null}
          </View>
        ) : null}
        {body}
        <DemoNotice camp={camp} />
      </ScrollView>
      <Fab bottom={tabBar} onPress={() => router.push('/compose')} />
    </View>
  );
}

function CheckRow({ item, data }: { item: CheckItem; data: TodayData }) {
  const colors = useColors();
  const child = data.children.get(item.childId);
  if (!child) return null;
  const name = `${child.firstName} ${child.lastName}`;
  const line = [`Klíště${item.region ? `, ${item.region}` : ''}`, checkLabel(item.check)].join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${line}, ${item.overdue ? 'po termínu' : 'dnes'}`}
      onPress={() =>
        router.push({ pathname: '/today/check', params: { tickId: item.tickId, check: item.check } })
      }
      style={({ pressed }) => ({
        minHeight: theme.size.rowDouble,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.space[3],
        paddingHorizontal: theme.screenMargin,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.borderSubtle,
        backgroundColor: pressed ? colors.bgControl : 'transparent',
      })}
    >
      <SearchCheck size={theme.size.iconMd} color={colors.textSecondary} strokeWidth={theme.iconStroke} />
      <View style={{ flex: 1 }}>
        <AppText weight="semibold">{name}</AppText>
        <AppText variant="footnote" tone="secondary">
          {line}
        </AppText>
      </View>
      <AppText
        variant="footnote"
        weight={item.overdue ? 'bold' : 'regular'}
        tone={item.overdue ? 'warning' : 'secondary'}
      >
        {item.overdue ? 'PO TERMÍNU' : 'dnes'}
      </AppText>
      <ChevronRight size={theme.size.iconMd} color={colors.textTertiary} strokeWidth={theme.iconStroke} />
    </Pressable>
  );
}

function SectionTitle({ title }: { title: string }) {
  return (
    <View style={{ paddingHorizontal: theme.screenMargin, paddingBottom: theme.space[1] }}>
      <AppText variant="footnote" tone="secondary" weight="semibold" accessibilityRole="header">
        {title}
      </AppText>
    </View>
  );
}
