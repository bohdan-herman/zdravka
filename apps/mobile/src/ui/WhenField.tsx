import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { toLocal, zonedInstant } from '@zdravka/domain';
import { theme } from '@zdravka/tokens/native';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { AppText } from './AppText';
import { formatClock, formatInstant } from './format';

/** Within this of now the row says *Teď · 14:20*. */
const NOW_MS = 60_000;

const pad = (n: number) => String(n).padStart(2, '0');
/** The picker works in device time; only the wall-clock parts are read back. */
const asDeviceDate = (date: string, time: string) => new Date(`${date}T${time}:00`);
const datePart = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const timePart = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/**
 * *Kdy* (A4): when something happened, in camp time. Shows *Teď · 14:20*;
 * *Změnit* opens the date and time pickers.
 */
export function WhenField({
  label = 'Kdy',
  value,
  timeZone,
  onChange,
  warning,
}: {
  label?: string;
  value: string;
  timeZone: string;
  onChange: (instant: string) => void;
  warning?: string | null | undefined;
}) {
  const [editing, setEditing] = useState(false);
  // "Now" is when the form opened: a value still within a minute of it reads *Teď*.
  const [openedAt] = useState(() => Date.now());
  const local = toLocal(new Date(value), timeZone);
  const shown =
    Math.abs(Date.parse(value) - openedAt) < NOW_MS
      ? `Teď · ${formatClock(value, timeZone)}`
      : formatInstant(value, timeZone);
  const set = (date: string, time: string) => onChange(zonedInstant(date, time, timeZone).toISOString());
  const pickerValue = asDeviceDate(local.date, local.time);

  const openAndroid = () =>
    DateTimePickerAndroid.open({
      value: pickerValue,
      mode: 'date',
      onChange: (event, picked) => {
        if (event.type !== 'set' || !picked) return;
        DateTimePickerAndroid.open({
          value: pickerValue,
          mode: 'time',
          is24Hour: true,
          onChange: (timeEvent, time) => {
            if (timeEvent.type === 'set' && time) set(datePart(picked), timePart(time));
          },
        });
      },
    });

  return (
    <View style={{ gap: theme.space[1] }}>
      <View
        style={{
          minHeight: theme.size.rowSingle,
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.space[3],
        }}
      >
        <AppText tone="secondary" variant="footnote">
          {label}
        </AppText>
        <View style={{ flex: 1 }}>
          <AppText tabular>{shown}</AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${shown}. Změnit`}
          onPress={() => (Platform.OS === 'android' ? openAndroid() : setEditing((open) => !open))}
          style={{
            minHeight: theme.size.targetMin,
            justifyContent: 'center',
            paddingHorizontal: theme.space[2],
          }}
        >
          <AppText tone="accent" weight="semibold">
            {editing ? 'Hotovo' : 'Změnit'}
          </AppText>
        </Pressable>
      </View>
      {editing && Platform.OS === 'ios' ? (
        <DateTimePicker
          value={pickerValue}
          mode="datetime"
          display="inline"
          locale="cs-CZ"
          onChange={(_, picked) => picked && set(datePart(picked), timePart(picked))}
        />
      ) : null}
      {warning ? (
        <AppText variant="footnote" tone="warning" weight="semibold">
          {warning}
        </AppText>
      ) : null}
    </View>
  );
}
