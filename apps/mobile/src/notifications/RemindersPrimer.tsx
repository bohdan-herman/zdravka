import { theme } from '@zdravka/tokens/native';
import { router } from 'expo-router';
import { AlarmClock, Bell } from 'lucide-react-native';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useDatabase } from '../local-db/database-context';
import { AppText } from '../ui/AppText';
import { Button } from '../ui/Button';
import { Screen } from '../ui/Screen';
import { useColors } from '../ui/theme';
import { NOTIFICATION_PRIMER_SEEN, writeSetting } from './reminder-settings';
import { useReminders } from './ReminderProvider';

/**
 * 03 § Permission primers: one sentence why, then the system prompt. On
 * Android the second step asks for exact alarms, so a round rings on time.
 */
export function RemindersPrimer() {
  const colors = useColors();
  const { database } = useDatabase();
  const { permissions, askForNotifications, askForExactAlarms } = useReminders();

  useEffect(() => {
    writeSetting(database.db, NOTIFICATION_PRIMER_SEEN, '1');
  }, [database.db]);

  const needsExact = permissions?.notifications === 'granted' && permissions.exactAlarm === 'denied';
  const done = permissions?.notifications !== 'undetermined' && !needsExact;
  useEffect(() => {
    if (permissions && done) router.back();
  }, [permissions, done]);

  const Icon = needsExact ? AlarmClock : Bell;
  return (
    <Screen>
      <View style={{ gap: theme.space[3], paddingTop: theme.space[8] }}>
        <Icon size={theme.space[8]} color={colors.accentText} strokeWidth={theme.iconStroke} />
        <AppText variant="title2" weight="bold" accessibilityRole="header">
          {needsExact ? 'Připomínky přesně na čas' : 'Připomínky léků'}
        </AppText>
        <AppText>
          {needsExact
            ? 'Bez povolení přesných budíků může telefon připomínku odložit o několik minut.'
            : 'Telefon zazvoní, když je čas podat léky — i bez signálu. V upozornění nejsou jména ani zdravotní údaje.'}
        </AppText>
      </View>
      <Button
        label={needsExact ? 'Povolit přesné připomínky' : 'Povolit připomínky'}
        onPress={() => void (needsExact ? askForExactAlarms() : askForNotifications())}
      />
      <Button label="Teď ne" variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
