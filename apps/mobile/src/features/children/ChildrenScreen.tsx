import { FlashList } from '@shopify/flash-list';
import { theme } from '@zdravka/tokens/native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Clock, Pill, Plus, Users } from '../../ui/icons';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SyncPill } from '../../sync/SyncPill';
import { useSync } from '../../sync/SyncProvider';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { EmptyState } from '../../ui/EmptyState';
import { formatInstant, todayIn } from '../../ui/format';
import { searchBarColors } from '../../ui/navigation-theme';
import { SkeletonRows } from '../../ui/Skeleton';
import { useColors } from '../../ui/theme';
import type { LocalCamp } from '../../local-db/camps-repo';
import { childListItems, type ChildListItem, type ChildRowItem, type ChildSort } from './child-list';
import { useCampChildren } from './queries';
import { childRowActions, showRowActions, type RowActionKey } from './row-actions';

/** After this long without a first sync the skeleton gives way to a retry (03 § Skeleton). */
const FIRST_SYNC_PATIENCE_MS = 10_000;

/** A newly saved child is highlighted this long (A7 § Success). */
const HIGHLIGHT_MS = 1_000;

const SORT_OPTIONS = [
  { value: 'group' as const, label: 'Podle oddílu' },
  { value: 'name' as const, label: 'Podle příjmení' },
];

type RowProps = {
  item: ChildRowItem;
  pending: boolean;
  highlighted: boolean;
  timeZone: string;
  isMedic: boolean;
  onPress: () => void;
  onAction: (key: RowActionKey) => void;
};

export function ChildRow({ item, pending, highlighted, timeZone, isMedic, onPress, onAction }: RowProps) {
  const colors = useColors();
  const detail = `${item.allergies ? `Alergie: ${item.allergies}` : 'bez alergií'} · ${item.age} let`;
  // Not *odjel*: a gender-neutral noun (01 Voice, mi-M23).
  const departure = item.departedAt ? `Odjezd ${formatInstant(item.departedAt, timeZone)}` : null;
  const label = [
    item.name,
    detail,
    item.medicinesToday ? 'dnes léky' : null,
    departure,
    pending ? 'čeká na odeslání' : null,
  ]
    .filter(Boolean)
    .join(', ');
  const actions = childRowActions(item.phone, isMedic);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      // The long-press sheet's actions, one by one, for VoiceOver and TalkBack (03 § Lists).
      accessibilityActions={actions
        .filter((action) => !action.disabled)
        .map((action) => ({ name: action.key, label: action.label }))}
      onAccessibilityAction={(event) => {
        const action = actions.find((a) => a.key === event.nativeEvent.actionName && !a.disabled);
        if (action) onAction(action.key);
      }}
      onPress={onPress}
      onLongPress={() => showRowActions(item.name, actions, onAction)}
      style={({ pressed }) => ({
        minHeight: theme.size.rowDouble,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.space[3],
        paddingHorizontal: theme.screenMargin,
        paddingVertical: theme.space[2],
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.borderSubtle,
        backgroundColor: pressed ? colors.bgControl : highlighted ? colors.accentSubtle : colors.bgCanvas,
      })}
    >
      <View style={{ flex: 1 }}>
        <AppText weight="semibold" tone={item.departed ? 'secondary' : 'primary'}>
          {item.name}
        </AppText>
        <AppText variant="footnote" numberOfLines={2}>
          {item.allergies ? (
            <AppText variant="footnote" tone="danger" weight="semibold">
              Alergie: {item.allergies}
            </AppText>
          ) : (
            <AppText variant="footnote" tone="secondary">
              bez alergií
            </AppText>
          )}
          <AppText variant="footnote" tone="secondary">
            {` · ${item.age} let${departure ? ` · ${departure}` : ''}`}
          </AppText>
        </AppText>
      </View>
      {pending ? (
        <Clock size={theme.size.iconSm} color={colors.textTertiary} strokeWidth={theme.iconStroke} />
      ) : null}
      {item.medicinesToday ? (
        <Pill size={theme.size.iconMd} color={colors.accentText} strokeWidth={theme.iconStroke} />
      ) : null}
    </Pressable>
  );
}

function SectionHeader({ title }: { title: string }) {
  const colors = useColors();
  return (
    <View
      style={{
        paddingHorizontal: theme.screenMargin,
        paddingTop: theme.space[4],
        paddingBottom: theme.space[1],
        backgroundColor: colors.bgCanvas,
      }}
    >
      <AppText variant="footnote" tone="secondary" weight="semibold" accessibilityRole="header">
        {title}
      </AppText>
    </View>
  );
}

function FirstSync({ onRetry }: { onRetry: () => void }) {
  const [waitedTooLong, setWaitedTooLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaitedTooLong(true), FIRST_SYNC_PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);
  if (waitedTooLong) {
    return (
      <EmptyState
        icon={Users}
        title="Tábor se ještě nestáhl"
        text="Data tábora se stáhnou, jakmile bude telefon online."
        action={<Button label="Zkusit znovu" variant="secondary" onPress={onRetry} />}
      />
    );
  }
  return (
    <View accessible accessibilityLabel="Stahuji data tábora…">
      <SkeletonRows count={8} />
    </View>
  );
}

/** 04 § A7 — *Děti*: find a child fast. */
export function ChildrenScreen({ camp }: { camp: LocalCamp }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { requestSync } = useSync();
  const { children, plans, pending, loaded } = useCampChildren(camp.id);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<ChildSort>('group');
  const { highlight } = useLocalSearchParams<{ highlight?: string }>();
  const [faded, setFaded] = useState<string | null>(null);
  const highlighted = highlight && highlight !== faded ? highlight : null;
  useEffect(() => {
    if (!highlight) return;
    const timer = setTimeout(() => setFaded(highlight), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlight]);
  const isMedic = camp.role === 'medic';
  const today = todayIn(camp.timezone);
  const rowAction = (item: ChildRowItem, key: RowActionKey) => {
    if (key === 'compose') router.push({ pathname: '/compose', params: { childId: item.id } });
    else if (key === 'link') router.push({ pathname: '/children/link', params: { childId: item.id } });
    else if (item.phone) void Linking.openURL(`tel:${item.phone.replace(/\s/g, '')}`);
  };

  const items = useMemo(
    () => childListItems(children, plans, { sort, query, today }),
    [children, plans, sort, query, today],
  );
  const stickyHeaderIndices = useMemo(
    () => items.flatMap((item, index) => (item.type === 'header' ? [index] : [])),
    [items],
  );

  const header = (
    <Stack.Screen
      options={{
        title: 'Děti',
        headerLargeTitle: true,
        headerRight: () => (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
            <SyncPill />
            {isMedic ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Přidat dítě"
                hitSlop={theme.space[2]}
                onPress={() => router.push('/children/edit')}
                style={{
                  width: theme.size.targetMin,
                  height: theme.size.targetMin,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Plus size={theme.size.iconLg} color={colors.accentText} strokeWidth={theme.iconStroke} />
              </Pressable>
            ) : null}
          </View>
        ),
        headerSearchBarOptions: {
          ...searchBarColors(colors),
          placeholder: 'Hledat jméno nebo oddíl',
          hideWhenScrolling: false,
          onChangeText: (event) => setQuery(event.nativeEvent.text),
          onCancelButtonPress: () => setQuery(''),
        },
      }}
    />
  );

  if (!loaded) return header;

  const count = children.length;
  // MJ-14: the empty state and the first-sync skeleton live in the list, so they start below the
  // translucent large title (automatic insets) and scroll at 200 %.
  const empty =
    count > 0 ? (
      <View style={{ paddingHorizontal: theme.screenMargin }}>
        <EmptyState
          icon={Users}
          title={`Nikdo se jménem „${query.trim()}“ není.`}
          text="Hledání nerozlišuje diakritiku. Zkuste příjmení nebo oddíl."
        />
      </View>
    ) : camp.lastSyncAt === null ? (
      <View style={{ paddingHorizontal: theme.screenMargin }}>
        <FirstSync onRetry={() => requestSync()} />
      </View>
    ) : (
      <View style={{ paddingHorizontal: theme.screenMargin }}>
        <EmptyState
          icon={Users}
          title="Zatím žádné děti."
          text="Přidejte dítě ručně, nebo pošlete rodičům odkaz a údaje vyplní sami."
          action={
            isMedic ? <Button label="Přidat dítě" onPress={() => router.push('/children/edit')} /> : undefined
          }
        />
      </View>
    );
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgCanvas }}>
      {header}
      <FlashList<ChildListItem>
        data={items}
        keyExtractor={(item) => item.id}
        getItemType={(item) => item.type}
        stickyHeaderIndices={stickyHeaderIndices}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        // Pull to refresh asks for a sync now; the sync pill shows its progress.
        refreshing={false}
        onRefresh={() => requestSync()}
        contentContainerStyle={{
          paddingBottom: theme.space[6] + (Platform.OS === 'android' ? insets.bottom : 0),
        }}
        ListHeaderComponent={
          count > 0 ? (
            <View
              style={{
                paddingHorizontal: theme.screenMargin,
                paddingTop: theme.space[2],
                gap: theme.space[3],
              }}
            >
              <AppText variant="footnote" tone="secondary" accessibilityRole="summary">
                {`${count} ${count === 1 ? 'dítě' : count <= 4 ? 'děti' : 'dětí'}`}
              </AppText>
              <ChoiceGroup
                label="Řazení"
                layout="segmented"
                options={SORT_OPTIONS}
                value={sort}
                onChange={setSort}
              />
            </View>
          ) : null
        }
        ListEmptyComponent={empty}
        renderItem={({ item }) =>
          item.type === 'header' ? (
            <SectionHeader title={item.title} />
          ) : (
            <ChildRow
              item={item}
              pending={pending.has(item.id)}
              highlighted={highlighted === item.id}
              timeZone={camp.timezone}
              isMedic={isMedic}
              onPress={() => router.push({ pathname: '/children/[childId]', params: { childId: item.id } })}
              onAction={(key) => rowAction(item, key)}
            />
          )
        }
      />
    </View>
  );
}
