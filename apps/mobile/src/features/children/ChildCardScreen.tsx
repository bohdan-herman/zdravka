import { INSURERS, type ChildDto, type PlanDto } from '@zdravka/contracts';
import { ageOn, isPlanActiveOn } from '@zdravka/domain';
import { theme } from '@zdravka/tokens/native';
import { router, Stack } from 'expo-router';
import { Clock, Link2, NotebookPen, Pencil, Phone, Plus } from 'lucide-react-native';
import { FlashList } from '@shopify/flash-list';
import { useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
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
import { ChildBody, useBodyPins } from './ChildBody';
import { routeLabel } from './plan-form';
import { useChild } from './queries';
import { TimelineRow } from './TimelineRow';
import { useTimeline } from './useTimeline';

/** iOS native tabs draw over the content; the FAB and the last row clear the bar. */
const IOS_TAB_BAR = 64;

function planSummary(plan: PlanDto): string {
  const when = plan.asNeeded ? 'při potřebě' : plan.scheduleTimes.join(', ');
  return `${plan.drugName} ${plan.doseText} · ${when}`;
}

function StripRow({ label, children }: { label: string; children: React.ReactNode }) {
  const colors = useColors();
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: theme.space[3],
        paddingVertical: theme.space[3],
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.borderSubtle,
      }}
    >
      <View style={{ width: theme.space[24] }}>
        <AppText variant="footnote" tone="secondary">
          {label}
        </AppText>
      </View>
      <View style={{ flex: 1, gap: theme.space[1] }}>{children}</View>
    </View>
  );
}

function Guardian({ child, isMedic }: { child: ChildDto; isMedic: boolean }) {
  const colors = useColors();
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
      {child.guardianPhone ? (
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
      ) : null}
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
          <AppText tone="secondary">Odjel {formatInstant(child.departedAt, camp.timezone)}</AppText>
        </View>
      ) : null}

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
          ...(isMedic ? [{ value: 'documents' as const, label: 'Dokumenty' }] : []),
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
          title: name,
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
        contentContainerStyle={{
          paddingHorizontal: theme.screenMargin,
          // Room for *Zapsat* over the last row (A1: 120 pt).
          paddingBottom: theme.space[24] + theme.space[6] + tabBar,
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
      <Fab bottom={tabBar} onPress={() => router.push({ pathname: '/compose', params: { childId } })} />
    </View>
  );
}
