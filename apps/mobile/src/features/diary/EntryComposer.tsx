import { theme } from '@zdravka/tokens/native';
import { Stack } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { InfoRow } from '../../ui/InfoRow';
import { GoneState } from '../../ui/GoneState';
import { SwitchRow } from '../../ui/SwitchRow';
import { TextField } from '../../ui/TextField';
import { useColors } from '../../ui/theme';
import { WhenField } from '../../ui/WhenField';
import { BodyPlacePicker } from '../body/BodyPlacePicker';
import { useChild } from '../children/queries';
import { ComposerFrame, HeaderCancel } from './ComposerFrame';
import {
  CHANNEL_OPTIONS,
  DETAILS_COUNTER_FROM,
  DETAILS_MAX,
  KIND_LABEL,
  SUMMARY_MAX,
  type ComposerKind,
} from './entry-form';
import { useComposer } from './useComposer';

type Props = { camp: LocalCamp; kind: ComposerKind; childId: string; supersedesId: string | undefined };

/** 04 § A4 — the composer form for every kind except ticks (A5). */
export function EntryComposer(props: Props) {
  const { child, plans, loaded } = useChild(props.childId);
  if (!loaded) return null;
  if (!child) {
    return (
      <GoneState
        title="Dítě už v táboře není."
        text="Někdo ho mezitím odebral na jiném telefonu. Jeho záznamy zůstávají v deníku."
      />
    );
  }
  return (
    <EntryForm
      {...props}
      childName={`${child.firstName} ${child.lastName}`}
      childMeta={child.groupName}
      prnPlans={plans.filter((plan) => plan.asNeeded && plan.discontinuedAt === null)}
    />
  );
}

type PrnPlan = { id: string; drugName: string; doseText: string };

function EntryForm({
  camp,
  kind,
  childId,
  supersedesId,
  childName,
  childMeta,
  prnPlans,
}: Props & { childName: string; childMeta: string | null; prnPlans: readonly PrnPlan[] }) {
  const colors = useColors();
  const [placing, setPlacing] = useState(false);
  const composer = useComposer({
    camp,
    kind,
    childId,
    childName,
    supersedesId,
    savedMessage: (name) => `Zapsáno · ${name}`,
  });
  const { form, update, errors } = composer;
  const prnPlan = prnPlans.find((plan) => plan.id === form.prnPlanId) ?? null;
  const save = () => composer.save(prnPlan?.drugName ?? null);
  const title = composer.correcting ? 'Oprava záznamu' : KIND_LABEL[kind];

  return (
    <ComposerFrame
      error={composer.saveError}
      footer={
        <Button
          size="lg"
          label={composer.saveLabel ?? (kind === 'prn_medication' ? 'Zapsat podání' : 'Uložit')}
          onPress={save}
        />
      }
    >
      <Stack.Screen
        options={{
          title,
          headerLeft: () => <HeaderCancel onPress={composer.cancel} />,
        }}
      />
      <InfoRow label="Dítě" value={[childName, childMeta].filter(Boolean).join(' · ')} />
      <WhenField
        value={form.occurredAt}
        timeZone={camp.timezone}
        onChange={(occurredAt) => update({ occurredAt })}
        warning={composer.warning}
      />

      {kind === 'prn_medication' ? (
        <View style={{ gap: theme.space[2] }}>
          <AppText weight="semibold">Lék</AppText>
          {prnPlans.length === 0 ? (
            <AppText tone="secondary">Dítě nemá žádný lék podle potřeby. Přidejte ho v kartě dítěte.</AppText>
          ) : null}
          <View accessibilityRole="radiogroup" accessibilityLabel="Lék">
            {prnPlans.map((plan) => {
              const selected = plan.id === form.prnPlanId;
              return (
                <Pressable
                  key={plan.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => update({ prnPlanId: plan.id, prnDose: plan.doseText })}
                  style={({ pressed }) => ({
                    minHeight: theme.size.rowSingle,
                    flexDirection: 'row',
                    alignItems: 'center',
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.borderSubtle,
                    backgroundColor: pressed ? colors.bgControl : 'transparent',
                  })}
                >
                  <View style={{ flex: 1 }}>
                    <AppText weight="semibold">{`${plan.drugName} ${plan.doseText}`}</AppText>
                  </View>
                  {selected ? (
                    <Check
                      size={theme.size.iconMd}
                      color={colors.accentText}
                      strokeWidth={theme.iconStroke}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {prnPlan ? (
            <TextField label="Dávka" value={form.prnDose} onChangeText={(prnDose) => update({ prnDose })} />
          ) : null}
          {errors.prn ? (
            <AppText variant="footnote" tone="danger" weight="semibold">
              {errors.prn}
            </AppText>
          ) : null}
        </View>
      ) : (
        <TextField
          label="Co se stalo"
          value={form.summary}
          onChangeText={(summary) => update({ summary })}
          maxLength={SUMMARY_MAX}
          error={errors.summary}
          autoFocus={!composer.correcting}
        />
      )}

      {kind === 'injury' ? (
        <>
          {placing || form.bodyPoint ? (
            <BodyPlacePicker point={form.bodyPoint} onChange={(bodyPoint) => update({ bodyPoint })} />
          ) : (
            <Button
              label="Označit místo na těle"
              variant="secondary"
              size="md"
              onPress={() => setPlacing(true)}
            />
          )}
          <TextField
            label="Ošetření"
            value={form.treatment}
            onChangeText={(treatment) => update({ treatment })}
            multiline
            maxLength={500}
          />
        </>
      ) : null}

      {kind === 'illness' ? (
        <TextField
          label="Teplota (°C)"
          value={form.temperature}
          onChangeText={(temperature) => update({ temperature })}
          keyboardType="decimal-pad"
          placeholder="37,5"
          error={errors.temperature}
        />
      ) : null}

      {kind === 'parent_contact' ? (
        <>
          <TextField
            label="S kým"
            value={form.contactName}
            onChangeText={(contactName) => update({ contactName })}
            maxLength={80}
          />
          <ChoiceGroup
            label="Jak"
            layout="segmented"
            options={CHANNEL_OPTIONS}
            value={form.channel}
            onChange={(channel) => update({ channel })}
          />
        </>
      ) : null}

      <TextField
        label="Podrobnosti"
        value={form.details}
        onChangeText={(details) => update({ details })}
        multiline
        maxLength={DETAILS_MAX}
        helper={
          form.details.length >= DETAILS_COUNTER_FROM ? `${form.details.length} / ${DETAILS_MAX}` : undefined
        }
        error={errors.details}
      />
      <SwitchRow
        label="Rodiče uvidí ve zprávě"
        value={form.parentVisible}
        onChange={(parentVisible) => update({ parentVisible })}
      />
    </ComposerFrame>
  );
}
