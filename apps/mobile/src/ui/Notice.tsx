import { theme } from '@zdravka/tokens/native';
import { Info } from 'lucide-react-native';
import { View } from 'react-native';
import { AppText } from './AppText';
import { useColors } from './theme';

export const DEMO_NOTICE_TEXT = 'Ukázková data · nejde o právní ani zdravotní radu';
export const OWN_CAMP_NOTICE_TEXT = 'Aplikace nedává právní ani zdravotní rady.';
export const UNENCRYPTED_TITLE = 'Nešifrovaný demo režim';
export const UNENCRYPTED_TEXT =
  'V Expo Go není databáze v telefonu šifrovaná. Ukázka používá jen smyšlená data.';

/**
 * Demo notice (03-components.md § Demo notice): `info` 16 + footnote in
 * `info-text` on `info-subtle`, never dismissible, never animated. The
 * unencrypted variant adds the *Nešifrovaný demo režim* title and replaces
 * the plain notice everywhere in Expo Go. One accessibility element.
 */
export function Notice({ variant }: { variant: 'demo' | 'own-camp' | 'unencrypted' }) {
  const colors = useColors();
  const text =
    variant === 'demo' ? DEMO_NOTICE_TEXT : variant === 'own-camp' ? OWN_CAMP_NOTICE_TEXT : UNENCRYPTED_TEXT;
  return (
    <View
      accessible
      style={{
        backgroundColor: colors.infoSubtle,
        borderRadius: theme.radius.sm,
        paddingVertical: theme.space[2],
        paddingHorizontal: theme.space[3],
        flexDirection: 'row',
        gap: theme.space[2],
      }}
    >
      <View style={{ paddingTop: theme.space[1] / 2 }}>
        <Info size={theme.size.iconSm} color={colors.infoText} strokeWidth={theme.iconStroke} />
      </View>
      <View style={{ flex: 1, gap: theme.space[1] }}>
        {variant === 'unencrypted' ? (
          <AppText variant="footnote" tone="info" weight="semibold">
            {UNENCRYPTED_TITLE}
          </AppText>
        ) : null}
        <AppText variant="footnote" tone="info">
          {text}
        </AppText>
      </View>
    </View>
  );
}
