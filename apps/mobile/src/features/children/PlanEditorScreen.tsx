import { theme } from '@zdravka/tokens/native';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { newId } from '../../lib/ids';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { DateField } from '../../ui/DateField';
import { todayIn } from '../../ui/format';
import { Screen } from '../../ui/Screen';
import { TextField } from '../../ui/TextField';
import { TimeChips } from '../../ui/TimeChips';
import { useToast } from '../../ui/Toast';
import { savePlan } from './children-repo';
import {
  addTime,
  emptyPlanForm,
  planFromForm,
  planToForm,
  ROUTE_OPTIONS,
  type PlanForm,
  type PlanFormErrors,
} from './plan-form';
import { useChild } from './queries';

const FREQUENCY = [
  { value: 'scheduled' as const, label: 'Pravidelně' },
  { value: 'as-needed' as const, label: 'Jen podle potřeby' },
];
const END = [
  { value: 'camp' as const, label: 'Do konce tábora' },
  { value: 'date' as const, label: 'Do data' },
];

/** 04 § A9 — plan editor (medic). The dose is text as prescribed; nothing is calculated. */
export function PlanEditorScreen({
  camp,
  childId,
  planId,
  prefill,
}: {
  camp: LocalCamp;
  childId: string;
  planId: string | null;
  /** A medicine taken over from a parent's questionnaire (A11 *Převzít*). */
  prefill?: Partial<PlanForm> | undefined;
}) {
  const { child, plans, loaded } = useChild(childId);
  if (!loaded) return null;
  const existing = planId ? (plans.find((plan) => plan.id === planId) ?? null) : null;
  if (!child || (planId && !existing)) {
    return (
      <Screen>
        <AppText>Lék už v táboře není.</AppText>
      </Screen>
    );
  }
  return (
    <PlanEditor
      key={existing?.id ?? 'new'}
      camp={camp}
      childId={childId}
      existing={existing}
      prefill={prefill}
    />
  );
}

type Existing = ReturnType<typeof useChild>['plans'][number] | null;

function PlanEditor({
  camp,
  childId,
  existing,
  prefill,
}: {
  camp: LocalCamp;
  childId: string;
  existing: Existing;
  prefill: Partial<PlanForm> | undefined;
}) {
  const { database } = useDatabase();
  const toast = useToast();
  const today = todayIn(camp.timezone);
  const defaultStart = today < camp.startsOn || today > camp.endsOn ? camp.startsOn : today;
  const [form, setForm] = useState<PlanForm>(() => ({
    ...(existing ? planToForm(existing) : emptyPlanForm(defaultStart)),
    ...prefill,
  }));
  const [errors, setErrors] = useState<PlanFormErrors>({});
  const set =
    <K extends keyof PlanForm>(key: K) =>
    (value: PlanForm[K]) =>
      setForm((f) => ({ ...f, [key]: value }));

  function persist(discontinuedAt: string | null) {
    const ids = { id: existing?.id ?? newId(), campId: camp.id, childId };
    const result = planFromForm(form, ids, camp, discontinuedAt);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    savePlan(database.db, result.plan, existing?.version ?? null);
    toast.show(discontinuedAt ? 'Lék ukončen' : 'Uloženo');
    router.back();
  }

  function confirmDiscontinue() {
    Alert.alert('Ukončit podávání?', 'Lék zmizí z kol. Záznamy o podání zůstanou v deníku.', [
      { text: 'Zrušit', style: 'cancel' },
      { text: 'Ukončit', style: 'destructive', onPress: () => persist(new Date().toISOString()) },
    ]);
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? 'Upravit lék' : 'Přidat lék' }} />
      <TextField label="Lék" value={form.drugName} onChangeText={set('drugName')} error={errors.drugName} />
      <TextField
        label="Dávka"
        value={form.doseText}
        onChangeText={set('doseText')}
        error={errors.doseText}
        helper="Jak ji předepsal lékař. Aplikace dávky nepočítá."
      />
      <ChoiceGroup
        label="Podání"
        layout="list"
        options={ROUTE_OPTIONS}
        value={form.route}
        onChange={set('route')}
      />
      <ChoiceGroup
        label="Kdy"
        options={FREQUENCY}
        value={form.asNeeded ? 'as-needed' : 'scheduled'}
        onChange={(value) => set('asNeeded')(value === 'as-needed')}
      />
      {form.asNeeded ? null : (
        <TimeChips
          label="Časy podání"
          times={form.scheduleTimes}
          error={errors.scheduleTimes}
          onAdd={(time) => set('scheduleTimes')(addTime(form.scheduleTimes, time) ?? form.scheduleTimes)}
          onRemove={(time) => set('scheduleTimes')(form.scheduleTimes.filter((t) => t !== time))}
        />
      )}
      <DateField label="Od" value={form.startsOn} onChange={set('startsOn')} error={errors.startsOn} />
      <View style={{ gap: theme.space[3] }}>
        <ChoiceGroup
          label="Do"
          options={END}
          value={form.endsOn === '' ? 'camp' : 'date'}
          onChange={(value) => set('endsOn')(value === 'camp' ? '' : camp.endsOn)}
        />
        {form.endsOn === '' ? null : (
          <DateField
            label="Poslední den"
            value={form.endsOn}
            onChange={set('endsOn')}
            error={errors.endsOn}
          />
        )}
      </View>
      <TextField
        label="Pokyny"
        value={form.instructions}
        onChangeText={set('instructions')}
        error={errors.instructions}
        multiline
      />
      <Button label="Uložit" onPress={() => persist(existing?.discontinuedAt ?? null)} />
      {existing && existing.discontinuedAt === null ? (
        <Button label="Ukončit podávání" variant="secondary" onPress={confirmDiscontinue} />
      ) : null}
    </Screen>
  );
}
