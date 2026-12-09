import { INSURERS, type ChildDto, type PlanDto } from '@zdravka/contracts';
import { ageOn, isPlanActiveOn } from '@zdravka/domain';
import { theme } from '@zdravka/tokens/native';
import { router, Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Clock, Link2, NotebookPen, Pencil, Phone, Plus, TriangleAlert } from 'lucide-react-native';
import { FlashList } from '@shopify/flash-list';
import { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LocalCamp } from '../../local-db/camps-repo';
import { SyncPill } from '../../sync/SyncPill';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { EmptyState } from '../../ui/EmptyState';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { Fab } from '../../ui/Fab';
import { formatInstant, formatIsoDate, formatWeekdayDate, todayIn } from '../../ui/format';
import { Screen } from '../../ui/Screen';
import { useColors } from '../../ui/theme';
import { ChildDocuments } from '../documents/ChildDocuments';
import { useChildDocuments } from '../documents/useChildDocuments';
import { ChildBody, useBodyPins } from './ChildBody';
import { criticalStripParts, stripStuck } from './critical-strip';
import { routeLabel } from './plan-form';
import { useChild } from './queries';
import { TimelineRow } from './TimelineRow';
import { useTimeline } from './useTimeline';

/** iOS native tabs draw over the content; the FAB clears the bar (the list insets itself). */
const IOS_TAB_BAR = 64;
/** Above this text scale the strip labels go above their values (04 § C 200 %, mi-M23). */
const STACKED_FONT_SCALE = 1.5;

function planSummary(plan: PlanDto): string {
  const when = plan.asNeeded ? 'při potřebě' : plan.scheduleTimes.join(', ');
  return `${plan.drugName} ${plan.doseText} · ${when}`;
}

function StripRow({ label, children }: { label: string; children: React.ReactNode }) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale > STACKED_FONT_SCALE;
  return (
    <View
      style={{
        flexDirection: stacked ? 'column' : 'row',
        gap: stacked ? theme.space[1] : theme.space[3],
        paddingVertical: theme.space[3],
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.borderSubtle,
      }}
    >
      <View style={stacked ? undefined : { minWidth: theme.space[24] }}>
        <AppText variant="footnote" tone="secondary">
          {label}
        </AppText>
      </View>
      <View style={{ flex: 1, gap: theme.space[1] }}>{children}</View>
    </View>
  );
}

function CallButton({ child }: { child: ChildDto }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Zavolat ${child.guardianName ?? 'zástupci'}`}
      onPress={() => void Linking.openURL(`tel:${child.guardianPhone?.replace(/\s/g, '')}`)}
      style={({ pressed }) => ({
        width: theme.size.targetMin,
        height: theme.size.targetMin,
        borderRadius: theme.radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.accentSubtleHover : colors.accentSubtle,
      })}
    >
      <Phone size={theme.size.iconMd} color={colors.accentText} strokeWidth={theme.iconStroke} />
    </Pressable>
  );
}

/**
 * MJ-16: the strip under the header once it has scrolled away (A8). The iOS
 * header is translucent and the content runs under it, so the strip sits
 * below the header there; Android's header is opaque and the content starts
 * below it (design N-5). The allergy is never cut; only the medicines line
 * is truncated (design N-10).
 */
export function StickyStrip({ child, plans }: { child: ChildDto; plans: readonly PlanDto[] }) {
  const colors = useColors();
  const headerHeight = useHeaderHeight();
  const { allergy, medicines } = criticalStripParts(child.allergies, plans);
  return (
    <View
      testID="sticky-strip"
      accessibilityRole="summary"
      style={{
        position: 'absolute',
        top: Platform.OS === 'ios' ? headerHeight : 0,
        left: 0,
        right: 0,
        minHeight: theme.size.targetMin + theme.space[2],
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.space[2],
        paddingHorizontal: theme.screenMargin,
        paddingVertical: theme.space[1],
        backgroundColor: colors.bgRaised,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.borderSubtle,
      }}
    >
      {child.allergies ? (
        <TriangleAlert size={theme.size.iconMd} color={colors.dangerText} strokeWidth={theme.iconStroke} />
      ) : null}
      <View style={{ flex: 1 }}>
        <AppText tone={child.allergies ? 'danger' : 'primary'} weight="semibold">
          {allergy}
        </AppText>
        {medicines ? (
          <AppText testID="sticky-strip-medicines" numberOfLines={1} tone="secondary">
            {medicines}
          </AppText>
        ) : null}
      </View>
      {child.guardianPhone ? <CallButton child={child} /> : null}
    </View>
  );
}

function Guardian({ child, isMedic }: { child: ChildDto; isMedic: boolean }) {
  if (!child.guardianName && !child.guardianPhone) {
    return <AppText tone="secondary">Zástupce neuveden</AppText>;
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[3] }}>
      <View style={{ flex: 1 }}>
        {child.guardianName ? <AppText>{child.guardianName}</AppText> : null}
        {child.guardianPhone ? (
          <AppText tone="secondary" tabular>
            {child.guardianPhone}
          </AppText>
        ) : (
          <AppText variant="footnote" tone="secondary">
            {isMedic ? 'Telefon chybí — doplňte v úpravách' : 'Telefon chybí'}
          </AppText>
        )}
      </View>
      {child.guardianPhone ? <CallButton child={child} /> : null}
    </View>
  );
}

/**
 * 04 § A8 — *Karta dítěte*: the critical strip (allergies, medicines,
 * insurer, guardian with a call button), then *Deník* (keyset-paged
 * timeline with corrections) and *Tělo* (numbered pins). Documents arrive
 * with M6.
 */
export function ChildCardScreen({ camp, childId }: { camp: LocalCamp; childId: string }) {
  const colors = useColors();
  const { child, plans, pending, loaded } = useChild(childId);
  const isMedic = camp.role === 'medic';
  const today = todayIn(camp.timezone);
  const insets = useSafeAreaInsets();
  const [segment, setSegment] = useState<'diary' | 'body' | 'documents'>('diary');
  const timeline = useTimeline(camp, childId);
  const bodyPins = useBodyPins(childId);
  const { documents } = useChildDocuments(isMedic ? childId : '');
  const [stripBottom, setStripBottom] = useState(0);
  const [stuck, setStuck] = useState(false);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentInset } = event.nativeEvent;
    const next = stripStuck(contentOffset.y + (contentInset?.top ?? 0), stripBottom);
    if (next !== stuck) setStuck(next);
  };

  if (!loaded) return null;
  if (!child) {
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        <EmptyState
          icon={NotebookPen}
          title="Dítě už v táboře není"
          text="Bylo odebráno na jiném telefonu. Záznamy zůstávají v deníku tábora."
        />
      </Screen>
    );
  }

  const name = `${child.firstName} ${child.lastName}`;
  const activePlans = plans.filter(
    (plan) => plan.discontinuedAt === null && (plan.endsOn === null || plan.endsOn >= today),
  );
  const endedPlans = plans.filter((plan) => !activePlans.includes(plan));
  const meta = [
    `${ageOn(child.birthDate, today)} let`,
    child.groupName,
    `nar. ${formatIsoDate(child.birthDate)}`,
  ]
    .filter(Boolean)
    .join(' · ');

  const header = (
    <View style={{ gap: theme.space[4], paddingTop: theme.space[2], paddingBottom: theme.space[2] }}>
      <View accessible style={{ gap: theme.space[1] }}>
        <AppText variant="title1" weight="bold" accessibilityRole="header">
          {name}
        </AppText>
        <AppText tone="secondary">{meta}</AppText>
        {pending ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[1] }}>
            <Clock size={theme.size.iconSm} color={colors.textTertiary} strokeWidth={theme.iconStroke} />
            <AppText variant="footnote" tone="secondary">
              Čeká na odeslání
            </AppText>
          </View>
        ) : null}
      </View>

      {child.departedAt ? (
        <View
          style={{
            backgroundColor: colors.bgControl,
            borderRadius: theme.radius.md,
            padding: theme.space[3],
          }}
        >
          <AppText tone="secondary">{`Odjezd ${formatInstant(child.departedAt, camp.timezone)}`}</AppText>
        </View>
      ) : null}

      <View
        style={{ gap: theme.space[4] }}
        onLayout={(event) => setStripBottom(event.nativeEvent.layout.y + event.nativeEvent.layout.height)}
      >
        {child.allergies ? <Callout variant="danger" title={`Alergie: ${child.allergies}`} /> : null}

        <View>
          {child.allergies ? null : (
            <StripRow label="Alergie">
              <AppText>Bez alergií</AppText>
            </StripRow>
          )}
          <StripRow label="Léky">
            {activePlans.length === 0 ? <AppText>Žádné léky</AppText> : null}
            {activePlans.map((plan) => (
              <Pressable
                key={plan.id}
                disabled={!isMedic}
                accessibilityRole={isMedic ? 'button' : 'text'}
                accessibilityLabel={`${planSummary(plan)}, ${routeLabel(plan.route)}${isPlanActiveOn(plan, today) ? '' : ', dnes ne'}`}
                accessibilityHint={isMedic ? 'Upraví lék' : undefined}
                onPress={() =>
                  router.push({ pathname: '/children/plan', params: { childId, planId: plan.id } })
                }
              >
                <AppText>{planSummary(plan)}</AppText>
                {plan.instructions ? (
                  <AppText variant="footnote" tone="secondary">
                    {plan.instructions}
                  </AppText>
                ) : null}
              </Pressable>
            ))}
            {isMedic ? (
              <Button
                label="Přidat lék"
                variant="ghost"
                size="md"
                icon={
                  <Plus size={theme.size.iconMd} color={colors.accentText} strokeWidth={theme.iconStroke} />
                }
                onPress={() => router.push({ pathname: '/children/plan', params: { childId } })}
              />
            ) : null}
          </StripRow>
          <StripRow label="Pojišťovna">
            <AppText>
              {child.insurerCode
                ? `${child.insurerCode} · ${INSURERS[child.insurerCode]}`
                : 'Pojišťovna neuvedena'}
            </AppText>
          </StripRow>
          <StripRow label="Zástupce">
            <Guardian child={child} isMedic={isMedic} />
            {isMedic ? (
              <Button
                label="Odkaz pro rodiče"
                variant="ghost"
                size="md"
                icon={
                  <Link2 size={theme.size.iconMd} color={colors.accentText} strokeWidth={theme.iconStroke} />
                }
                onPress={() => router.push({ pathname: '/children/link', params: { childId } })}
              />
            ) : null}
          </StripRow>
          {child.chronicConditions ? (
            <StripRow label="Onemocnění">
              <AppText>{child.chronicConditions}</AppText>
            </StripRow>
          ) : null}
          {child.notes ? (
            <StripRow label="Poznámky">
              <AppText>{child.notes}</AppText>
            </StripRow>
          ) : null}
          {endedPlans.length > 0 ? (
            <StripRow label="Ukončené léky">
              {endedPlans.map((plan) => (
                <AppText key={plan.id} tone="secondary">
                  {planSummary(plan)}
                </AppText>
              ))}
            </StripRow>
          ) : null}
        </View>
      </View>
      <ChoiceGroup
        label="Část karty"
        labelHidden
        layout="segmented"
        value={segment}
        onChange={setSegment}
        options={[
          { value: 'diary', label: 'Deník' },
          { value: 'body', label: bodyPins.length > 0 ? `Tělo · ${bodyPins.length}` : 'Tělo' },
          // Leaders never see documents (A8).
          ...(isMedic
            ? [
                {
                  value: 'documents' as const,
                  label: documents.length > 0 ? `Dokumenty · ${documents.length}` : 'Dokumenty',
                },
              ]
            : []),
        ]}
      />
      {segment === 'body' ? <ChildBody childId={childId} timeZone={camp.timezone} /> : null}
      {segment === 'documents' && isMedic ? <ChildDocuments childId={childId} /> : null}
    </View>
  );
  const tabBar = Platform.OS === 'ios' ? insets.bottom + IOS_TAB_BAR : 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgCanvas }}>
      <Stack.Screen
        options={{
          // The name is the title-1 below; once it has scrolled away it becomes the
          // inline title, so the header names the child again (mi-M23, design N-5).
          title: stuck ? name : '',
          headerRight: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
              <SyncPill />
              {isMedic ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Upravit dítě"
                  hitSlop={theme.space[2]}
                  onPress={() => router.push({ pathname: '/children/edit', params: { childId } })}
                  style={{
                    width: theme.size.targetMin,
                    height: theme.size.targetMin,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Pencil size={theme.size.iconLg} color={colors.accentText} strokeWidth={theme.iconStroke} />
                </Pressable>
              ) : null}
            </View>
          ),
        }}
      />
      <FlashList
        data={segment === 'diary' && timeline.loaded ? timeline.items : []}
        keyExtractor={(item) => item.id}
        getItemType={(item) => item.type}
        contentInsetAdjustmentBehavior="automatic"
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingHorizontal: theme.screenMargin,
          // Room for *Zapsat* over the last row (A1: 120 pt). iOS insets the tab bar itself
          // (automatic); adding it here too doubled the space (MJ-14).
          paddingBottom: theme.space[24] + theme.space[6],
        }}
        ListHeaderComponent={header}
        ListEmptyComponent={
          segment === 'diary' && timeline.loaded ? (
            <EmptyState
              icon={NotebookPen}
              title="Zatím žádné záznamy."
              text="Úraz, klíště nebo kontakt s rodičem zapíšete tlačítkem Zapsat."
            />
          ) : null
        }
        ListFooterComponent={
          segment !== 'diary' || timeline.items.length === 0 ? null : timeline.hasMore ? (
            <View style={{ flexDirection: 'row', gap: theme.space[2], paddingVertical: theme.space[3] }}>
              <ActivityIndicator size="small" />
              <AppText variant="footnote" tone="secondary">
                Načítám starší záznamy…
              </AppText>
            </View>
          ) : (
            <View style={{ paddingVertical: theme.space[3] }}>
              <AppText
                variant="footnote"
                tone="secondary"
              >{`Začátek tábora · ${formatWeekdayDate(camp.startsOn)}`}</AppText>
            </View>
          )
        }
        onEndReached={timeline.loadMore}
        onEndReachedThreshold={0.5}
        renderItem={({ item }) =>
          item.type === 'day' ? (
            <View style={{ paddingTop: theme.space[4], paddingBottom: theme.space[1] }}>
              <AppText variant="footnote" weight="semibold" tone="secondary" accessibilityRole="header">
                {item.title}
              </AppText>
            </View>
          ) : (
            <TimelineRow entry={item} childId={childId} />
          )
        }
      />
      {stuck ? <StickyStrip child={child} plans={activePlans} /> : null}
      <Fab bottom={tabBar} onPress={() => router.push({ pathname: '/compose', params: { childId } })} />
    </View>
  );
}
