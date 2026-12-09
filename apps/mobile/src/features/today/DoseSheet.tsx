import { theme } from '@zdravka/tokens/native';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { useReminderSettings } from '../../notifications/useReminderSettings';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { formatClock, formatInstant } from '../../ui/format';
import { GoneState } from '../../ui/GoneState';
import { haptic, type HapticEvent } from '../../ui/haptics';
import { Screen } from '../../ui/Screen';
import { TextField } from '../../ui/TextField';
import { useToast } from '../../ui/Toast';
import { routeLabel } from '../children/plan-form';
import { recordDose } from './dose-repo';
import { recordedToast } from './today-format';
import { useSlot } from './useSlot';

const STATUS_LABEL = {
  given: 'Podáno',
  refused: 'Odmítnuto',
  absent: 'Není tu',
  skipped: 'Nepodáno',
  undone: 'Vráceno zpět',
} as const;

/** The same commit patterns as the swipe (05 § 4). */
const COMMIT_HAPTIC: Record<'given' | 'refused' | 'absent' | 'skipped', HapticEvent> = {
  given: 'doseGiven',
  refused: 'doseRefused',
  absent: 'doseAbsent',
  skipped: 'doseRefused',
};

/** 04 § A2 — the dose sheet: record without gestures and see the slot's history. */
export function DoseSheet({ camp, planId, slotAt }: { camp: LocalCamp; planId: string; slotAt: string }) {
  const { database } = useDatabase();
  const toast = useToast();
  const prefs = useReminderSettings(camp.role);
  const { plan, child, state, pendingIds, loaded } = useSlot(planId, slotAt);
  const [other, setOther] = useState(false);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);

  if (!loaded) return null;
  if (!plan || !child) {
    return (
      <GoneState
        title="Lék nebo dítě už v táboře není."
        text="Někdo ho mezitím odebral na jiném telefonu. Záznamy o podání zůstávají v deníku."
      />
    );
  }
  const name = `${child.firstName} ${child.lastName}`;

  function record(status: 'given' | 'refused' | 'absent' | 'skipped', withNote: string | null) {
    if (!plan || !child) return;
    const previous = state.status;
    const base = { campId: camp.id, childId: child.id, planId, slotAt, note: null };
    recordDose(database.db, { ...base, status, note: withNote });
    haptic(COMMIT_HAPTIC[status]);
    toast.show(recordedToast(status, name), {
      label: 'Zpět',
      onPress: () => recordDose(database.db, { ...base, status: previous === 'open' ? 'undone' : previous }),
    });
    router.back();
  }

  function recordSkipped() {
    if (note.trim() === '') {
      setNoteError('Napište, proč lék nebyl podán.');
      return;
    }
    record('skipped', note.trim());
  }

  const discontinued = plan.discontinuedAt !== null && plan.discontinuedAt <= slotAt;
  return (
    <Screen>
      <View accessible>
        <AppText variant="title3" weight="bold" accessibilityRole="header">
          {name}
        </AppText>
        <AppText tone="secondary">
          {[child.groupName, formatInstant(slotAt, camp.timezone)].filter(Boolean).join(' · ')}
        </AppText>
      </View>
      {child.allergies.trim() ? (
        <Callout variant="danger" title={`Alergie: ${child.allergies.trim()}`} />
      ) : null}
      <View accessible>
        <AppText weight="bold">{plan.drugName}</AppText>
        <AppText>{`${plan.doseText} · ${routeLabel(plan.route)}`}</AppText>
        {plan.instructions ? <AppText tone="secondary">{plan.instructions}</AppText> : null}
      </View>
      {discontinued ? (
        <Callout variant="warning" title="Lék byl mezitím ukončen.">
          Podání přesto zapsat?
        </Callout>
      ) : null}
      <View style={{ gap: theme.space[2] }}>
        <Button size="lg" label="Podáno" onPress={() => record('given', null)} />
        <Button size="lg" label="Odmítnuto" variant="secondary" onPress={() => record('refused', null)} />
        <Button
          size="lg"
          label={`Není tu · připomenu za ${prefs.intervalMin} min`}
          variant="secondary"
          onPress={() => record('absent', null)}
        />
        {other ? (
          <View style={{ gap: theme.space[2] }}>
            <TextField
              label="Proč lék nebyl podán"
              value={note}
              onChangeText={(value) => {
                setNote(value);
                setNoteError(null);
              }}
              error={noteError}
              multiline
            />
            <Button size="lg" label="Zapsat jako nepodáno" variant="secondary" onPress={recordSkipped} />
          </View>
        ) : (
          <Button label="Jiné…" variant="ghost" onPress={() => setOther(true)} />
        )}
      </View>
      {state.history.length > 0 ? (
        <View style={{ gap: theme.space[1] }}>
          <AppText variant="footnote" tone="secondary" weight="semibold" accessibilityRole="header">
            Historie
          </AppText>
          {[...state.history].reverse().map((event) => (
            <AppText key={event.id} variant="footnote" tabular>
              {[
                formatClock(event.recordedAt, camp.timezone),
                STATUS_LABEL[event.status],
                event.recordedByName,
                pendingIds.has(event.id) ? 'čeká na odeslání' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
