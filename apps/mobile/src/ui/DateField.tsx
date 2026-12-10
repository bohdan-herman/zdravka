import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { theme } from '@zdravka/tokens/native';
import { Platform, Pressable, View } from 'react-native';
import { AppText } from './AppText';
import { formatIsoDate } from './format';
import { useColors } from './theme';

type Props = {
  label: string;
  value: string;
  onChange: (isoDate: string) => void;
  error?: string | null | undefined;
};

const toDate = (iso: string) => new Date(`${iso}T12:00:00`);
const toIso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/**
 * A calendar date (05 § 3): iOS compact picker inline in the row, Android the
 * Material date dialog. Local noon avoids the date shifting across DST.
 */
export function DateField({ label, value, onChange, error }: Props) {
  const colors = useColors();
  return (
    <View style={{ gap: theme.space[1] }}>
      {Platform.OS === 'ios' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: theme.size.targetPrimary }}>
          <AppText weight="semibold">{label}</AppText>
          <View style={{ flex: 1 }} />
          <DateTimePicker
            accessibilityLabel={label}
            value={toDate(value)}
            mode="date"
            display="compact"
            locale="cs-CZ"
            onChange={(_, date) => date && onChange(toIso(date))}
          />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${formatIsoDate(value)}`}
          accessibilityHint="Otevře kalendář"
          onPress={() =>
            DateTimePickerAndroid.open({
              value: toDate(value),
              mode: 'date',
              onChange: (event, date) => event.type === 'set' && date && onChange(toIso(date)),
            })
          }
          style={({ pressed }) => ({
            minHeight: theme.size.targetPrimary,
            borderRadius: theme.radius.md,
            borderWidth: theme.borderWidth.control,
            borderColor: error ? colors.dangerSolid : colors.borderStrong,
            backgroundColor: pressed ? colors.bgControl : colors.bgRaised,
            paddingHorizontal: theme.space[4],
            justifyContent: 'center',
          })}
        >
          <AppText variant="footnote" tone="secondary">
            {label}
          </AppText>
          <AppText tabular>{formatIsoDate(value)}</AppText>
        </Pressable>
      )}
      {error ? (
        <AppText variant="footnote" tone="danger" weight="semibold">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}
