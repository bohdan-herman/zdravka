import { theme } from '@zdravka/tokens/native';
import { router } from 'expo-router';
import { View } from 'react-native';
import { Wordmark } from '../../app-shell/LockScreen';
import { useDatabase } from '../../local-db/database-context';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { Notice } from '../../ui/Notice';
import { Screen } from '../../ui/Screen';
import { useStartDemo } from './useStartDemo';

/** 04 § A15 — welcome: no tabs, one sentence, the ways in. */
export function WelcomeScreen() {
  const { database } = useDatabase();
  const demo = useStartDemo();
  return (
    <Screen>
      <View style={{ gap: theme.space[3], paddingTop: theme.space[12] }}>
        <Wordmark />
        <AppText variant="title3" weight="regular">
          Zdravotnický deník tábora, který funguje i bez signálu.
        </AppText>
      </View>
      {database.mode === 'demo-unencrypted' ? <Notice variant="unencrypted" /> : null}
      <View style={{ gap: theme.space[3], paddingTop: theme.space[6] }}>
        <Button label="Založit tábor" size="lg" onPress={() => router.push('/create-camp')} />
        <Button
          label="Připojit se k táboru"
          size="lg"
          variant="secondary"
          onPress={() => router.push('/join')}
        />
        <Button
          label="Vyzkoušet demo"
          size="lg"
          variant="ghost"
          busy={demo.busy}
          busyLabel="Připravuji ukázkový tábor…"
          accessibilityHint="Smyšlený tábor Bobří řeka 2026"
          onPress={() => void demo.start()}
        />
        <AppText variant="footnote" tone="secondary">
          Smyšlený tábor Bobří řeka 2026
        </AppText>
        {demo.failure ? (
          <Callout variant="danger" title="Demo se nepodařilo připravit">
            {demo.failure}
          </Callout>
        ) : null}
      </View>
    </Screen>
  );
}
