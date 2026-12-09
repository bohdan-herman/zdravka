import { theme } from '@zdravka/tokens/native';
import { router } from 'expo-router';
import { View } from 'react-native';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Screen } from '../../ui/Screen';

/** A1 § Unrecoverable: the camp was purged (410) or the membership revoked (403). */
export function RemovedScreen() {
  return (
    <Screen>
      <View style={{ gap: theme.space[3], paddingTop: theme.space[16] }}>
        <AppText variant="title2" weight="bold" accessibilityRole="header">
          Tento tábor už v telefonu není
        </AppText>
        <AppText>
          Zdravotník vás z týmu odebral, nebo tábor skončil a jeho záznamy se po šesti měsících smazaly.
          Záznamy tábora z telefonu zmizely i s připomínkami.
        </AppText>
      </View>
      <Button label="Zpět na začátek" onPress={() => router.replace('/welcome')} />
    </Screen>
  );
}
