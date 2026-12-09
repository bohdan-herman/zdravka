import { theme } from '@zdravka/tokens/native';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { ensureSignedIn } from '../../account/session';
import { staffApi } from '../../api/staff';
import { saveCamp, setCurrentCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { newId } from '../../lib/ids';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { DateField } from '../../ui/DateField';
import { describeError } from '../../ui/errors';
import { addDays, todayIn } from '../../ui/format';
import { Screen } from '../../ui/Screen';
import { TextField } from '../../ui/TextField';
import { TIME_ZONES, validateCampForm, type CampForm, type CampFormErrors } from './camp-form';

/**
 * 04 § A15 — *Založit tábor* (US-01). Needs a connection once; the id is
 * generated on the device so a retry after a lost answer cannot create a
 * second camp. In Expo Go the camp is a demo camp (ADR-0012 § 1a).
 */
export function CreateCampScreen() {
  const { database } = useDatabase();
  const [campId] = useState(newId);
  const [form, setForm] = useState<CampForm>(() => {
    const today = todayIn('Europe/Prague');
    return {
      displayName: '',
      name: '',
      startsOn: today,
      endsOn: addDays(today, 13),
      timezone: 'Europe/Prague',
    };
  });
  const [errors, setErrors] = useState<CampFormErrors>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const demoOnly = database.mode === 'demo-unencrypted';

  const update = (patch: Partial<CampForm>) => setForm((current) => ({ ...current, ...patch }));

  async function submit() {
    const found = validateCampForm(form, campId);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setFailure(null);
    try {
      await ensureSignedIn();
      await staffApi.updateProfile(form.displayName.trim());
      const camp = await staffApi.createCamp({
        id: campId,
        name: form.name.trim(),
        startsOn: form.startsOn,
        endsOn: form.endsOn,
        timezone: form.timezone,
        demo: demoOnly,
      });
      await saveCamp(database.db, camp);
      await setCurrentCamp(database.db, camp.id);
      router.replace('/children');
    } catch (error) {
      setFailure(describeError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <AppText tone="secondary">
        Bez e-mailu a hesla. Účet patří tomuto telefonu; založení tábora potřebuje jednou připojení k
        internetu.
      </AppText>
      {demoOnly ? (
        <Callout variant="info" title="V Expo Go jen ukázkový tábor">
          Tábor bude ukázkový a za 7 dní zmizí. Zadávejte jen smyšlená data.
        </Callout>
      ) : null}
      <TextField
        label="Vaše jméno"
        value={form.displayName}
        onChangeText={(displayName) => update({ displayName })}
        helper="Uvidí ho ostatní v týmu."
        error={errors.displayName ?? null}
        autoComplete="name"
        textContentType="name"
        maxLength={60}
      />
      <TextField
        label="Název tábora"
        value={form.name}
        onChangeText={(name) => update({ name })}
        error={errors.name ?? null}
        maxLength={80}
      />
      <DateField label="Od" value={form.startsOn} onChange={(startsOn) => update({ startsOn })} />
      <DateField
        label="Do"
        value={form.endsOn}
        onChange={(endsOn) => update({ endsOn })}
        error={errors.endsOn ?? null}
      />
      <ChoiceGroup
        label="Časové pásmo"
        options={TIME_ZONES}
        value={form.timezone as (typeof TIME_ZONES)[number]['value']}
        onChange={(timezone) => update({ timezone })}
      />
      {failure ? (
        <Callout variant="danger" title="Tábor se nepodařilo založit">
          {failure}
        </Callout>
      ) : null}
      <View style={{ paddingTop: theme.space[2] }}>
        <Button label="Založit" busyLabel="Zakládám" busy={busy} size="lg" onPress={() => void submit()} />
      </View>
    </Screen>
  );
}
