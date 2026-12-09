import { REMINDER_INTERVALS_MIN } from '@zdravka/domain';
import { theme } from '@zdravka/tokens/native';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { signOut } from '../../account/session';
import { useDatabase } from '../../local-db/database-context';
import { REMINDER_INTERVAL, REMINDERS_ENABLED, writeSetting } from '../../notifications/reminder-settings';
import { useReminderSettings } from '../../notifications/useReminderSettings';
import { useSync } from '../../sync/SyncProvider';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { formatDateRange, formatInstant } from '../../ui/format';
import { InfoRow } from '../../ui/InfoRow';
import { ListRow } from '../../ui/ListRow';
import { DocumentStorageRow } from '../documents/DocumentStorageRow';
import { Notice } from '../../ui/Notice';
import { Screen } from '../../ui/Screen';
import { SwitchRow } from '../../ui/SwitchRow';
import { deleteAccount } from './account-actions';
import { useCurrentCamp } from './useCurrentCamp';
import { useVibrationSetting, VIBRATION_ENABLED } from './vibration-setting';

const INTERVAL_OPTIONS = REMINDER_INTERVALS_MIN.map((minutes) => ({
  value: String(minutes),
  label: `za ${minutes} min`,
}));

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: theme.space[1] }}>
      <AppText variant="footnote" tone="secondary" weight="semibold" accessibilityRole="header">
        {title}
      </AppText>
      <View>{children}</View>
    </View>
  );
}

/** 04 § A13 — *Tábor* in M1: team, security, camp facts, sync diagnostics, account. */
export function CampScreen() {
  const { database, reopen, lockUnavailable } = useDatabase();
  const { camp } = useCurrentCamp();
  const { problems } = useSync();
  const reminderPrefs = useReminderSettings(camp?.role ?? 'leader');
  const vibration = useVibrationSetting();
  const [accountError, setAccountError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'sign-out' | 'delete' | null>(null);

  if (!camp) return null;

  function confirmSignOut() {
    Alert.alert(
      'Odhlásit tento telefon?',
      'Záznamy tábora se z telefonu smažou. Na serveru zůstanou a ostatní v týmu je dál uvidí. Vrátit se půjde jen s novou pozvánkou.',
      [
        { text: 'Zrušit', style: 'cancel' },
        {
          text: 'Odhlásit',
          style: 'destructive',
          onPress: () => {
            setBusy('sign-out');
            void signOut(database).finally(reopen);
          },
        },
      ],
    );
  }

  function confirmDelete() {
    Alert.alert(
      'Smazat účet?',
      'Účet, přihlášení a tento telefon se smažou. Záznamy, které jste zapsali, zůstanou táboru jako zdravotní dokumentace. Nejde to vrátit.',
      [
        { text: 'Zrušit', style: 'cancel' },
        {
          text: 'Smazat účet',
          style: 'destructive',
          onPress: () => {
            setBusy('delete');
            setAccountError(null);
            void deleteAccount(database).then((result) => {
              if (result.ok) reopen();
              else {
                setAccountError(result.message);
                setBusy(null);
              }
            });
          },
        },
      ],
    );
  }

  const isMedic = camp.role === 'medic';
  return (
    <Screen>
      {database.mode === 'demo-unencrypted' ? (
        <Notice variant="unencrypted" />
      ) : camp.isDemo ? (
        <Notice variant="demo" />
      ) : null}
      <Section title="Tým">
        <ListRow
          title="Tým"
          meta={isMedic ? 'Členové, role a pozvánky' : 'Členové tábora'}
          onPress={() => router.push('/camp/team')}
        />
        {isMedic ? <ListRow title="Pozvat do týmu" onPress={() => router.push('/camp/invite')} /> : null}
      </Section>
      {isMedic ? (
        <Section title="Rodiče a dokumenty">
          <ListRow
            title="Zprávy pro rodiče"
            meta={camp.reportsPublishedAt ? 'Zveřejněno' : 'Po skončení tábora'}
            onPress={() => router.push('/camp/reports')}
          />
          <DocumentStorageRow camp={camp} />
        </Section>
      ) : null}
      <Section title="Nastavení">
        <View style={{ gap: theme.space[3], paddingTop: theme.space[2] }}>
          <SwitchRow
            label="Připomínky na tomto telefonu"
            value={reminderPrefs.enabled}
            onChange={(value) => writeSetting(database.db, REMINDERS_ENABLED, value ? '1' : '0')}
          />
          <ChoiceGroup
            label="Připomenout znovu, když dítě není na místě"
            options={INTERVAL_OPTIONS}
            value={String(reminderPrefs.intervalMin)}
            onChange={(value) => writeSetting(database.db, REMINDER_INTERVAL, value)}
          />
          <SwitchRow
            label="Vibrace"
            value={vibration}
            onChange={(value) => writeSetting(database.db, VIBRATION_ENABLED, value ? '1' : '0')}
          />
        </View>
      </Section>
      <Section title="Zabezpečení">
        <InfoRow
          label="Zámek aplikace"
          value={
            lockUnavailable
              ? 'Vypnutý: Expo Go na tomto telefonu ověření nenabízí'
              : 'Zamyká se při spuštění a po 5 minutách na pozadí'
          }
        />
      </Section>
      <Section title="Tábor">
        <InfoRow label="Název" value={camp.name} />
        <InfoRow label="Termín" value={formatDateRange(camp.startsOn, camp.endsOn)} />
        <InfoRow label="Časové pásmo" value={camp.timezone} />
        {camp.isDemo && camp.demoExpiresAt ? (
          <InfoRow label="Ukázka zmizí" value={formatInstant(camp.demoExpiresAt, camp.timezone)} />
        ) : null}
      </Section>
      <Section title="Synchronizace">
        <ListRow
          title="Synchronizace"
          meta={problems > 0 ? `Problémy: ${problems}` : 'Bez problémů'}
          tone={problems > 0 ? 'warning' : 'primary'}
          onPress={() => router.push('/sync')}
        />
        <ListRow title="Diagnostika" onPress={() => router.push('/camp/diagnostics')} />
      </Section>
      <Section title="Účet">
        <View style={{ gap: theme.space[3], paddingTop: theme.space[2] }}>
          <Button
            label="Odhlásit"
            busyLabel="Odhlašuji"
            busy={busy === 'sign-out'}
            variant="secondary"
            onPress={confirmSignOut}
          />
          <Button
            label="Smazat účet"
            busyLabel="Mažu"
            busy={busy === 'delete'}
            variant="danger"
            onPress={confirmDelete}
          />
          {accountError ? (
            <Callout variant="danger" title="Účet se nepodařilo smazat">
              {accountError}
            </Callout>
          ) : null}
        </View>
      </Section>
      {!camp.isDemo && database.mode === 'encrypted' ? <Notice variant="own-camp" /> : null}
    </Screen>
  );
}
