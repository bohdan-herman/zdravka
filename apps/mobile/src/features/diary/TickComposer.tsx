import { theme } from '@zdravka/tokens/native';
import { router, Stack } from 'expo-router';
import { CalendarDays } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { InfoRow } from '../../ui/InfoRow';
import { Screen } from '../../ui/Screen';
import { SwitchRow } from '../../ui/SwitchRow';
import { TextField } from '../../ui/TextField';
import { useColors } from '../../ui/theme';
import { WhenField } from '../../ui/WhenField';
import { BodyPlacePicker } from '../body/BodyPlacePicker';
import { useChild } from '../children/queries';
import { ComposerFrame } from './ComposerFrame';
import { DETAILS_MAX } from './entry-form';
import { checksLine } from './tick-format';
import { useComposer } from './useComposer';

type Props = {
  camp: LocalCamp;
  childId: string;
  supersedesId: string | undefined;
  /** *Přidat další klíště* keeps the time of the previous one. */
  occurredAt: string | undefined;
};

/** 04 § A5 — *Klíště*: where and when, with the checks it will schedule. */
export function TickComposer(props: Props) {
  const { child, loaded } = useChild(props.childId);
  if (!loaded) return null;
  if (!child) {
    return (
      <Screen>
        <AppText>Dítě už v táboře není.</AppText>
      </Screen>
    );
  }
  return (
    <TickForm {...props} childName={`${child.firstName} ${child.lastName}`} childMeta={child.groupName} />
  );
}

function TickForm({
  camp,
  childId,
  supersedesId,
  occurredAt,
  childName,
  childMeta,
}: Props & { childName: string; childMeta: string | null }) {
  const colors = useColors();
  const composer = useComposer({
    camp,
    kind: 'tick',
    childId,
    childName,
    supersedesId,
    occurredAt,
    savedMessage: (name) => `Klíště zapsáno · ${name}`,
    savedAction: {
      label: 'Přidat další',
      onPress: () =>
        router.push({
          pathname: '/compose/tick',
          params: { childId, occurredAt: occurredAt ?? new Date().toISOString() },
        }),
    },
  });
  const { form, update, errors } = composer;

  return (
    <ComposerFrame
      footer={
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
            <CalendarDays
              size={theme.size.iconSm}
              color={colors.textSecondary}
              strokeWidth={theme.iconStroke}
            />
            <View style={{ flex: 1 }}>
              <AppText variant="footnote" tone="secondary">
                {checksLine(form.occurredAt, camp.timezone, camp.endsOn)}
              </AppText>
            </View>
          </View>
          <Button label={composer.saveLabel ?? 'Uložit klíště'} onPress={() => composer.save()} />
        </>
      }
    >
      <Stack.Screen
        options={{
          title: composer.correcting ? 'Oprava záznamu' : 'Klíště',
          headerLeft: () => (
            <Pressable accessibilityRole="button" onPress={composer.cancel} hitSlop={theme.space[2]}>
              <AppText tone="accent">Zrušit</AppText>
            </Pressable>
          ),
        }}
      />
      <InfoRow label="Dítě" value={[childName, childMeta].filter(Boolean).join(' · ')} />
      <WhenField
        value={form.occurredAt}
        timeZone={camp.timezone}
        onChange={(value) => update({ occurredAt: value })}
        warning={composer.warning}
      />
      <BodyPlacePicker
        point={form.bodyPoint}
        onChange={(bodyPoint) => update({ bodyPoint })}
        error={errors.bodyPoint}
      />
      <SwitchRow
        label="Odstraněno celé"
        value={form.removedWhole}
        onChange={(removedWhole) => update({ removedWhole })}
      />
      <TextField
        label="Poznámka"
        value={form.details}
        onChangeText={(details) => update({ details })}
        multiline
        maxLength={DETAILS_MAX}
      />
      <SwitchRow
        label="Rodiče uvidí ve zprávě"
        value={form.parentVisible}
        onChange={(parentVisible) => update({ parentVisible })}
      />
    </ComposerFrame>
  );
}
