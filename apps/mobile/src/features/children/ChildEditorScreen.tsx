import { theme } from '@zdravka/tokens/native';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { newId } from '../../lib/ids';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { todayIn } from '../../ui/format';
import { Screen } from '../../ui/Screen';
import { TextField } from '../../ui/TextField';
import { useToast } from '../../ui/Toast';
import { saveChild } from './children-repo';
import {
  childFromForm,
  childToForm,
  EMPTY_CHILD_FORM,
  INSURER_OPTIONS,
  type ChildForm,
  type ChildFormErrors,
} from './child-form';
import { useChild } from './queries';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: theme.space[3] }}>
      <AppText variant="title3" weight="bold" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

/** 04 § A9 — child editor (medic). Saves locally and queues the change; works offline. */
export function ChildEditorScreen({
  camp,
  childId,
  prefill,
}: {
  camp: LocalCamp;
  childId: string | null;
  /** Merges a parent's answers into the form (A11 *Převzít*); saved only when the medic confirms. */
  prefill?: ((form: ChildForm) => ChildForm) | undefined;
}) {
  const { child, loaded } = useChild(childId ?? '');
  if (childId !== null && !loaded) return null;
  return (
    <ChildEditor
      key={child?.id ?? 'new'}
      camp={camp}
      existing={childId !== null ? child : null}
      prefill={prefill}
    />
  );
}

function ChildEditor({
  camp,
  existing,
  prefill,
}: {
  camp: LocalCamp;
  existing: ReturnType<typeof useChild>['child'];
  prefill: ((form: ChildForm) => ChildForm) | undefined;
}) {
  const { database } = useDatabase();
  const toast = useToast();
  const [form, setForm] = useState<ChildForm>(() => {
    const base = existing ? childToForm(existing) : EMPTY_CHILD_FORM;
    return prefill ? prefill(base) : base;
  });
  const [errors, setErrors] = useState<ChildFormErrors>({});
  const set =
    <K extends keyof ChildForm>(key: K) =>
    (value: ChildForm[K]) =>
      setForm((f) => ({ ...f, [key]: value }));

  function save() {
    const id = existing?.id ?? newId();
    const result = childFromForm(
      form,
      { id, campId: camp.id },
      todayIn(camp.timezone),
      existing?.departedAt ?? null,
    );
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    saveChild(database.db, result.child, existing?.version ?? null);
    toast.show('Uloženo');
    if (existing) router.back();
    else router.navigate({ pathname: '/children', params: { highlight: id } });
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? 'Upravit dítě' : 'Přidat dítě' }} />
      <Section title="Dítě">
        <TextField
          label="Jméno"
          value={form.firstName}
          onChangeText={set('firstName')}
          error={errors.firstName}
          autoComplete="off"
          textContentType="none"
        />
        <TextField
          label="Příjmení"
          value={form.lastName}
          onChangeText={set('lastName')}
          error={errors.lastName}
          autoComplete="off"
          textContentType="none"
        />
        <View style={{ gap: theme.space[1] }}>
          <View style={{ flexDirection: 'row', gap: theme.space[2] }}>
            <View style={{ flex: 1 }}>
              <TextField
                label="Den"
                value={form.birthDay}
                onChangeText={set('birthDay')}
                keyboardType="number-pad"
                maxLength={2}
              />
            </View>
            <View style={{ flex: 1 }}>
              <TextField
                label="Měsíc"
                value={form.birthMonth}
                onChangeText={set('birthMonth')}
                keyboardType="number-pad"
                maxLength={2}
              />
            </View>
            <View style={{ flex: 1.4 }}>
              <TextField
                label="Rok narození"
                value={form.birthYear}
                onChangeText={set('birthYear')}
                keyboardType="number-pad"
                maxLength={4}
              />
            </View>
          </View>
          {errors.birthDate ? (
            <AppText variant="footnote" tone="danger" weight="semibold">
              {errors.birthDate}
            </AppText>
          ) : null}
        </View>
        <TextField
          label="Oddíl"
          value={form.groupName}
          onChangeText={set('groupName')}
          error={errors.groupName}
        />
      </Section>
      <Section title="Zdraví">
        <TextField
          label="Alergie"
          value={form.allergies}
          onChangeText={set('allergies')}
          error={errors.allergies}
          multiline
          helper="Nechte prázdné, pokud dítě alergie nemá."
        />
        <TextField
          label="Chronická onemocnění"
          value={form.chronicConditions}
          onChangeText={set('chronicConditions')}
          error={errors.chronicConditions}
          multiline
        />
        <TextField
          label="Poznámky"
          value={form.notes}
          onChangeText={set('notes')}
          error={errors.notes}
          multiline
        />
      </Section>
      <Section title="Zákonný zástupce">
        <TextField
          label="Jméno a příjmení"
          value={form.guardianName}
          onChangeText={set('guardianName')}
          error={errors.guardianName}
          autoComplete="off"
          textContentType="none"
        />
        <TextField
          label="Telefon"
          value={form.guardianPhone}
          onChangeText={set('guardianPhone')}
          error={errors.guardianPhone}
          keyboardType="phone-pad"
          autoComplete="off"
          textContentType="none"
        />
      </Section>
      <Section title="Pojišťovna">
        <ChoiceGroup
          label="Zdravotní pojišťovna"
          layout="list"
          options={INSURER_OPTIONS}
          value={form.insurerCode}
          onChange={set('insurerCode')}
        />
      </Section>
      <Button label="Uložit" onPress={save} />
    </Screen>
  );
}
