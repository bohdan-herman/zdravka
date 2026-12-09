import { theme } from '@zdravka/tokens/native';
import { router } from 'expo-router';
import { Phone } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { AccessibilityInfo, Linking, View, type ViewInstance } from 'react-native';
import { newId } from '../../lib/ids';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { formatClock, formatInstant } from '../../ui/format';
import { GoneState } from '../../ui/GoneState';
import { haptic } from '../../ui/haptics';
import { InfoRow } from '../../ui/InfoRow';
import { Screen } from '../../ui/Screen';
import { TextField } from '../../ui/TextField';
import { useColors } from '../../ui/theme';
import { useToast } from '../../ui/Toast';
import { appendDiaryEntry } from '../diary/diary-repo';
import { REVIEW_OUTCOMES, reviewNoteRequired, type ReviewOutcome } from './review';
import { useSlot } from './useSlot';

export const OUTCOME_MISSING = 'Vyberte, co se stalo.';
const NOTE_MISSING = 'Napište, co jste udělali.';

/** A blocked save: the inline error, the *Save blocked* haptic and an announcement (05 § 4). */
function blocked(message: string, show: (message: string) => void) {
  show(message);
  haptic('saveBlocked');
  AccessibilityInfo.announceForAccessibility(message);
}

/**
 * 04 § A3 — a person decides what happened with a possible double dose.
 * Nothing is deleted: the decision is a `dose_review` diary entry that
 * points at the dose record it settles (US-08).
 */
export function ResolveScreen({ camp, planId, slotAt }: { camp: LocalCamp; planId: string; slotAt: string }) {
  const colors = useColors();
  const { database } = useDatabase();
  const toast = useToast();
  const { plan, child, state, reviews, loaded } = useSlot(planId, slotAt);
  // Nothing is preselected: the reassuring answer must be chosen, not accepted by default (B-1).
  const [outcome, setOutcome] = useState<ReviewOutcome | null>(null);
  const [outcomeError, setOutcomeError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const outcomeRef = useRef<ViewInstance>(null);

  if (!loaded) return null;
  if (!plan || !child) {
    return (
      <GoneState
        title="Lék nebo dítě už v táboře není."
        text="Někdo je mezitím odebral. Rozhodnutí už není potřeba zapsat."
      />
    );
  }
  const name = `${child.firstName} ${child.lastName}`;
  const given =
    state.givenEvents.length > 0 ? state.givenEvents : state.history.filter((e) => e.status === 'given');
  const target = given.at(-1);

  function save() {
    if (!plan || !child || !target) return;
    if (outcome === null) {
      blocked(OUTCOME_MISSING, setOutcomeError);
      if (outcomeRef.current) AccessibilityInfo.sendAccessibilityEvent(outcomeRef.current, 'focus');
      return;
    }
    if (reviewNoteRequired(outcome) && note.trim() === '') {
      blocked(NOTE_MISSING, setNoteError);
      return;
    }
    const label = REVIEW_OUTCOMES.find((o) => o.value === outcome)?.label ?? '';
    const now = new Date().toISOString();
    appendDiaryEntry(database.db, {
      id: newId(),
      campId: camp.id,
      childId: child.id,
      kind: 'dose_review',
      resolvesDoseEventId: target.id,
      occurredAt: now,
      recordedAt: now,
      summary: `Možná dvojitá dávka (${plan.drugName}): ${label.toLowerCase()}`,
      details: note.trim() === '' ? null : note.trim(),
      supersedesId: null,
      parentVisible: true,
      data: { outcome },
    });
    haptic('saved');
    toast.show('Rozhodnutí uloženo');
    router.back();
  }

  return (
    <Screen>
      <View>
        <InfoRow label="Dítě" value={[name, child.groupName].filter(Boolean).join(' · ')} />
        <InfoRow label="Lék" value={`${plan.drugName} · ${plan.doseText}`} />
        <InfoRow label="Kolo" value={formatInstant(slotAt, camp.timezone)} />
        {given.map((event) => (
          <InfoRow
            key={event.id}
            label="Podáno"
            value={`${event.recordedByName} · ${formatClock(event.recordedAt, camp.timezone)}`}
          />
        ))}
      </View>
      {reviews.length > 0 ? (
        <View style={{ gap: theme.space[1] }}>
          <AppText weight="semibold">Už vyřešeno</AppText>
          {reviews.map((review) => (
            <AppText key={review.id} tone="secondary">
              {`${review.recordedByName} · ${formatClock(review.recordedAt, camp.timezone)}: ${review.summary}${review.details ? ` — ${review.details}` : ''}`}
            </AppText>
          ))}
        </View>
      ) : null}
      <View style={{ gap: theme.space[2] }}>
        <AppText variant="title3" weight="bold" accessibilityRole="header">
          1. Zkontrolujte dítě.
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[3] }}>
          <View style={{ flex: 1 }}>
            <AppText>{child.groupName ? `Oddíl ${child.groupName}` : 'Bez oddílu'}</AppText>
            <AppText tone="secondary">{child.guardianName ?? 'Zástupce neuveden'}</AppText>
          </View>
          {child.guardianPhone ? (
            <Button
              label="Zavolat"
              variant="secondary"
              size="md"
              icon={
                <Phone size={theme.size.iconMd} color={colors.textPrimary} strokeWidth={theme.iconStroke} />
              }
              onPress={() => void Linking.openURL(`tel:${child.guardianPhone?.replace(/\s/g, '') ?? ''}`)}
            />
          ) : null}
        </View>
      </View>
      <ChoiceGroup
        label="2. Co se stalo"
        layout="list"
        options={REVIEW_OUTCOMES}
        value={outcome}
        onChange={(value) => {
          setOutcome(value);
          setOutcomeError(null);
        }}
        error={outcomeError}
        focusRef={outcomeRef}
      />
      <TextField
        label={outcome !== null && reviewNoteRequired(outcome) ? 'Poznámka (povinná)' : 'Poznámka'}
        value={note}
        onChangeText={(value) => {
          setNote(value);
          setNoteError(null);
        }}
        placeholder="Co jste udělali, např. kontrola po hodině, volán rodič"
        error={noteError}
        multiline
      />
      <Button label={reviews.length > 0 ? 'Přidat poznámku' : 'Uložit rozhodnutí'} onPress={save} />
    </Screen>
  );
}
