import { theme } from '@zdravka/tokens/native';
import { router, Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { AccessibilityInfo, Alert, View, type TextInputInstance } from 'react-native';
import { newId } from '../../lib/ids';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { DateField } from '../../ui/DateField';
import { todayIn } from '../../ui/format';
import { haptic } from '../../ui/haptics';
import { Screen } from '../../ui/Screen';
import { TextField } from '../../ui/TextField';
import { TimeChips } from '../../ui/TimeChips';
import { useToast } from '../../ui/Toast';
import { ComposerFrame, HeaderCancel } from '../diary/ComposerFrame';
import { useComposerExit } from '../diary/useComposerExit';
import {
  blockedAnnouncement,
  firstInvalid,
  FROM_PARENT,
  prefillCalloutTitle,
  prefilledKeys,
  type PrefillSource,
} from './editor-form';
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
/** Fields in screen order; only the text fields can take focus (MJ-13). */
const FIELD_ORDER = ['drugName', 'doseText', 'scheduleTimes', 'startsOn', 'endsOn', 'instructions'] as const;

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
  prefillSource,
}: {
  camp: LocalCamp;
  childId: string;
  planId: string | null;
  /** A medicine taken over from a parent's questionnaire (A11 *Převzít*). */
  prefill?: Partial<PlanForm> | undefined;
  /** Who sent it and when (A9 callout). */
  prefillSource?: PrefillSource | undefined;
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
      prefillSource={prefillSource}
    />
  );
}

type Existing = ReturnType<typeof useChild>['plans'][number] | null;

function PlanEditor({
  camp,
  childId,
  existing,
  prefill,
  prefillSource,
}: {
  camp: LocalCamp;
  childId: string;
  existing: Existing;
  prefill: Partial<PlanForm> | undefined;
  prefillSource: PrefillSource | undefined;
}) {
  const { database } = useDatabase();
  const toast = useToast();
  const today = todayIn(camp.timezone);
  const defaultStart = today < camp.startsOn || today > camp.endsOn ? camp.startsOn : today;
  const [initial] = useState(() => {
    const base = existing ? planToForm(existing) : emptyPlanForm(defaultStart);
    const form: PlanForm = { ...base, ...prefill };
    return { form, fromParent: prefilledKeys(base, form) };
  });
  const [form, setForm] = useState<PlanForm>(initial.form);
  const [fromParent, setFromParent] = useState<ReadonlySet<keyof PlanForm>>(initial.fromParent);
  const [errors, setErrors] = useState<PlanFormErrors>({});
  const drugNameInput = useRef<TextInputInstance>(null);
  const doseTextInput = useRef<TextInputInstance>(null);
  const instructionsInput = useRef<TextInputInstance>(null);
  const exit = useComposerExit(JSON.stringify(form) !== JSON.stringify(initial.form), 'screen');
  const set =
    <K extends keyof PlanForm>(key: K) =>
    (value: PlanForm[K]) => {
      setForm((f) => ({ ...f, [key]: value }));
      // *od rodiče* stays until the medic edits the field (A9).
      setFromParent((keys) => {
        if (!keys.has(key)) return keys;
        const next = new Set(keys);
        next.delete(key);
        return next;
      });
    };
  const parentHelper = (key: keyof PlanForm, helper?: string) =>
    fromParent.has(key)
      ? { helper: helper ? `${FROM_PARENT} · ${helper}` : FROM_PARENT, helperTone: 'info' as const }
      : helper
        ? { helper }
        : {};

  function persist(discontinuedAt: string | null) {
    const ids = { id: existing?.id ?? newId(), campId: camp.id, childId };
    const result = planFromForm(form, ids, camp, discontinuedAt);
    if (!result.ok) {
      setErrors(result.errors);
      // 03 § Text field: focus the first invalid field, say why, buzz Save blocked (05 § 4).
      haptic('saveBlocked');
      AccessibilityInfo.announceForAccessibility(blockedAnnouncement(FIELD_ORDER, result.errors));
      const first = firstInvalid(FIELD_ORDER, result.errors);
      const inputs = { drugName: drugNameInput, doseText: doseTextInput, instructions: instructionsInput };
      if (first === 'drugName' || first === 'doseText' || first === 'instructions') {
        inputs[first].current?.focus();
      }
      return;
    }
    savePlan(database.db, result.plan, existing?.version ?? null);
    haptic('saved');
    toast.show(discontinuedAt ? 'Lék ukončen' : 'Uloženo');
    exit.close(() => router.back());
  }

  function confirmDiscontinue() {
    Alert.alert('Ukončit podávání?', 'Lék zmizí z kol. Záznamy o podání zůstanou v deníku.', [
      { text: 'Zrušit', style: 'cancel' },
      { text: 'Ukončit', style: 'destructive', onPress: () => persist(new Date().toISOString()) },
    ]);
  }

  return (
    <ComposerFrame
      footer={<Button size="lg" label="Uložit" onPress={() => persist(existing?.discontinuedAt ?? null)} />}
    >
      <Stack.Screen
        options={{
          title: existing ? 'Upravit lék' : 'Přidat lék',
          headerLeft: () => <HeaderCancel onPress={exit.cancel} />,
        }}
      />
      {prefillSource && fromParent.size > 0 ? (
        <Callout variant="info" title={prefillCalloutTitle(prefillSource, camp.timezone)} />
      ) : null}
      <TextField
        ref={drugNameInput}
        label="Lék"
        value={form.drugName}
        onChangeText={set('drugName')}
        error={errors.drugName}
        {...parentHelper('drugName')}
      />
      <TextField
        ref={doseTextInput}
        label="Dávka"
        value={form.doseText}
        onChangeText={set('doseText')}
        error={errors.doseText}
        {...parentHelper('doseText', 'Jak ji předepsal lékař. Aplikace dávky nepočítá.')}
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
      {fromParent.has('asNeeded') || fromParent.has('scheduleTimes') ? (
        <AppText variant="footnote" tone="info">
          {FROM_PARENT}
        </AppText>
      ) : null}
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
        ref={instructionsInput}
        label="Pokyny"
        value={form.instructions}
        onChangeText={set('instructions')}
        error={errors.instructions}
        multiline
        {...parentHelper('instructions')}
      />
      {existing && existing.discontinuedAt === null ? (
        <Button label="Ukončit podávání" variant="secondary" onPress={confirmDiscontinue} />
      ) : null}
    </ComposerFrame>
  );
}
