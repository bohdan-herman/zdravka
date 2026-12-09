import { theme } from '@zdravka/tokens/native';
import { router, Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { AccessibilityInfo, View, type TextInputInstance } from 'react-native';
import { newId } from '../../lib/ids';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { todayIn } from '../../ui/format';
import { haptic } from '../../ui/haptics';
import { TextField } from '../../ui/TextField';
import { useToast } from '../../ui/Toast';
import { ComposerFrame, HeaderCancel } from '../diary/ComposerFrame';
import { useComposerExit } from '../diary/useComposerExit';
import { reviewWrite } from '../inbox/inbox-repo';
import { triageToast } from '../inbox/triage';
import { saveChild } from './children-repo';
import {
  childFromForm,
  childToForm,
  EMPTY_CHILD_FORM,
  INSURER_OPTIONS,
  type ChildForm,
  type ChildFormErrors,
} from './child-form';
import {
  blockedAnnouncement,
  firstInvalid,
  FROM_PARENT,
  prefillCalloutTitle,
  prefilledKeys,
  type PrefillSource,
} from './editor-form';
import { useChild } from './queries';

/** Text fields in screen order, for moving focus to the first invalid one (MJ-13). */
const FIELD_ORDER = [
  'firstName',
  'lastName',
  'birthDay',
  'groupName',
  'allergies',
  'chronicConditions',
  'notes',
  'guardianName',
  'guardianPhone',
] as const;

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
  prefillSource,
  acceptSubmissionId,
}: {
  camp: LocalCamp;
  childId: string | null;
  /** The questionnaire behind *Převzít*: accepted together with the save, never without it (design N-3). */
  acceptSubmissionId?: string | undefined;
  /** Merges a parent's answers into the form (A11 *Převzít*); saved only when the medic confirms. */
  prefill?: ((form: ChildForm) => ChildForm) | undefined;
  /** Who sent those answers and when (A9 callout). */
  prefillSource?: PrefillSource | undefined;
}) {
  const { child, loaded } = useChild(childId ?? '');
  if (childId !== null && !loaded) return null;
  return (
    <ChildEditor
      key={child?.id ?? 'new'}
      camp={camp}
      existing={childId !== null ? child : null}
      prefill={prefill}
      prefillSource={prefillSource}
      acceptSubmissionId={acceptSubmissionId}
    />
  );
}

function ChildEditor({
  camp,
  existing,
  prefill,
  prefillSource,
  acceptSubmissionId,
}: {
  camp: LocalCamp;
  existing: ReturnType<typeof useChild>['child'];
  prefill: ((form: ChildForm) => ChildForm) | undefined;
  prefillSource: PrefillSource | undefined;
  acceptSubmissionId: string | undefined;
}) {
  const { database } = useDatabase();
  const toast = useToast();
  const [initial] = useState(() => {
    const base = existing ? childToForm(existing) : EMPTY_CHILD_FORM;
    const form = prefill ? prefill(base) : base;
    return { form, fromParent: prefilledKeys(base, form) };
  });
  const [form, setForm] = useState<ChildForm>(initial.form);
  const [fromParent, setFromParent] = useState<ReadonlySet<keyof ChildForm>>(initial.fromParent);
  const [errors, setErrors] = useState<ChildFormErrors>({});
  const firstNameInput = useRef<TextInputInstance>(null);
  const lastNameInput = useRef<TextInputInstance>(null);
  const birthDayInput = useRef<TextInputInstance>(null);
  const groupNameInput = useRef<TextInputInstance>(null);
  const allergiesInput = useRef<TextInputInstance>(null);
  const chronicConditionsInput = useRef<TextInputInstance>(null);
  const notesInput = useRef<TextInputInstance>(null);
  const guardianNameInput = useRef<TextInputInstance>(null);
  const guardianPhoneInput = useRef<TextInputInstance>(null);
  const exit = useComposerExit(JSON.stringify(form) !== JSON.stringify(initial.form), 'screen');
  const set =
    <K extends keyof ChildForm>(key: K) =>
    (value: ChildForm[K]) => {
      setForm((f) => ({ ...f, [key]: value }));
      // *od rodiče* stays until the medic edits the field (A9).
      setFromParent((keys) => {
        if (!keys.has(key)) return keys;
        const next = new Set(keys);
        next.delete(key);
        return next;
      });
    };
  const parentHelper = (key: keyof ChildForm, helper?: string) =>
    fromParent.has(key) ? { helper: FROM_PARENT, helperTone: 'info' as const } : helper ? { helper } : {};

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
      // 03 § Text field: focus the first invalid field, say why, buzz Save blocked (05 § 4).
      const errorsByField = { ...result.errors, birthDay: result.errors.birthDate };
      haptic('saveBlocked');
      AccessibilityInfo.announceForAccessibility(blockedAnnouncement(FIELD_ORDER, errorsByField));
      const first = firstInvalid(FIELD_ORDER, errorsByField);
      const inputs = {
        firstName: firstNameInput,
        lastName: lastNameInput,
        birthDay: birthDayInput,
        groupName: groupNameInput,
        allergies: allergiesInput,
        chronicConditions: chronicConditionsInput,
        notes: notesInput,
        guardianName: guardianNameInput,
        guardianPhone: guardianPhoneInput,
      };
      if (first) inputs[first].current?.focus();
      return;
    }
    saveChild(
      database.db,
      result.child,
      existing?.version ?? null,
      acceptSubmissionId ? reviewWrite(database.db, camp.id, acceptSubmissionId, 'accepted') : undefined,
    );
    haptic('saved');
    toast.show(
      acceptSubmissionId
        ? triageToast('accepted', `${result.child.firstName} ${result.child.lastName}`)
        : 'Uloženo',
    );
    exit.close(
      existing
        ? () => router.back()
        : () => router.navigate({ pathname: '/children', params: { highlight: id } }),
    );
  }

  return (
    <ComposerFrame footer={<Button size="lg" label="Uložit" onPress={save} />}>
      <Stack.Screen
        options={{
          title: existing ? 'Upravit dítě' : 'Přidat dítě',
          headerLeft: () => <HeaderCancel onPress={exit.cancel} />,
        }}
      />
      {prefillSource && fromParent.size > 0 ? (
        <Callout variant="info" title={prefillCalloutTitle(prefillSource, camp.timezone)} />
      ) : null}
      <Section title="Dítě">
        <TextField
          label="Jméno"
          value={form.firstName}
          ref={firstNameInput}
          onChangeText={set('firstName')}
          error={errors.firstName}
          autoComplete="off"
          textContentType="none"
        />
        <TextField
          label="Příjmení"
          value={form.lastName}
          ref={lastNameInput}
          onChangeText={set('lastName')}
          error={errors.lastName}
          autoComplete="off"
          textContentType="none"
        />
        <View style={{ gap: theme.space[1] }}>
          <View style={{ flexDirection: 'row', gap: theme.space[2] }}>
            <View style={{ flex: 1 }}>
              <TextField
                ref={birthDayInput}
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
          ref={groupNameInput}
          onChangeText={set('groupName')}
          error={errors.groupName}
        />
      </Section>
      <Section title="Zdraví">
        <TextField
          label="Alergie"
          value={form.allergies}
          ref={allergiesInput}
          onChangeText={set('allergies')}
          error={errors.allergies}
          multiline
          {...parentHelper('allergies', 'Nechte prázdné, pokud dítě alergie nemá.')}
        />
        <TextField
          label="Chronická onemocnění"
          value={form.chronicConditions}
          ref={chronicConditionsInput}
          onChangeText={set('chronicConditions')}
          error={errors.chronicConditions}
          multiline
          {...parentHelper('chronicConditions')}
        />
        <TextField
          label="Poznámky"
          value={form.notes}
          ref={notesInput}
          onChangeText={set('notes')}
          error={errors.notes}
          multiline
        />
      </Section>
      <Section title="Zákonný zástupce">
        <TextField
          label="Jméno a příjmení"
          value={form.guardianName}
          ref={guardianNameInput}
          onChangeText={set('guardianName')}
          error={errors.guardianName}
          {...parentHelper('guardianName')}
          autoComplete="off"
          textContentType="none"
        />
        <TextField
          label="Telefon"
          value={form.guardianPhone}
          ref={guardianPhoneInput}
          onChangeText={set('guardianPhone')}
          error={errors.guardianPhone}
          {...parentHelper('guardianPhone')}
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
        {fromParent.has('insurerCode') ? (
          <AppText variant="footnote" tone="info">
            {FROM_PARENT}
          </AppText>
        ) : null}
      </Section>
    </ComposerFrame>
  );
}
