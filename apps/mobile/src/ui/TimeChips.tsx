import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { theme } from '@zdravka/tokens/native';
import { Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { AppText } from './AppText';
import { Button } from './Button';
import { useColors } from './theme';

type Props = {
  label: string;
  times: readonly string[];
  onAdd: (time: string) => void;
  onRemove: (time: string) => void;
  error?: string | null | undefined;
};

const toTime = (date: Date) =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
const atTime = (time: string) => {
  const [hours = 8, minutes = 0] = time.split(':').map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date;
};

/** Times of day as removable chips + *Přidat čas* (A9): iOS compact picker, Android the 24-hour dialog. */
export function TimeChips({ label, times, onAdd, onRemove, error }: Props) {
  const colors = useColors();
  const [draft, setDraft] = useState('08:00');
  const add = () =>
    Platform.OS === 'ios'
      ? onAdd(draft)
      : DateTimePickerAndroid.open({
          value: atTime(draft),
          mode: 'time',
          is24Hour: true,
          onChange: (event, date) => {
            if (event.type === 'set' && date) {
              setDraft(toTime(date));
              onAdd(toTime(date));
            }
          },
        });
  return (
    <View style={{ gap: theme.space[2] }}>
      <AppText weight="semibold">{label}</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[2] }}>
        {times.map((time) => (
          <Pressable
            key={time}
            accessibilityRole="button"
            accessibilityLabel={`${time}, odebrat`}
            onPress={() => onRemove(time)}
            style={({ pressed }) => ({
              minHeight: theme.size.targetMin,
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.space[1],
              paddingHorizontal: theme.space[3],
              borderRadius: theme.radius.full,
              backgroundColor: pressed ? colors.accentSubtleHover : colors.accentSubtle,
            })}
          >
            <AppText tabular weight="semibold" tone="accent">
              {time}
            </AppText>
            <X size={theme.size.iconSm} color={colors.accentText} strokeWidth={theme.iconStroke} />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[3] }}>
        {Platform.OS === 'ios' ? (
          <DateTimePicker
            accessibilityLabel="Čas podání"
            value={atTime(draft)}
            mode="time"
            display="compact"
            locale="cs-CZ"
            onChange={(_, date) => date && setDraft(toTime(date))}
          />
        ) : null}
        <Button
          label="Přidat čas"
          variant="secondary"
          size="md"
          icon={<Plus size={theme.size.iconMd} color={colors.textPrimary} strokeWidth={theme.iconStroke} />}
          onPress={add}
        />
      </View>
      {error ? (
        <AppText variant="footnote" tone="danger" weight="semibold">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}
