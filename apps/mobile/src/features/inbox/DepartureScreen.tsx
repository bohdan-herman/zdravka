import { addDays } from '@zdravka/domain';
import { theme } from '@zdravka/tokens/native';
import { Stack } from 'expo-router';
import { Phone } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import { SyncPill } from '../../sync/SyncPill';
import { useSync } from '../../sync/SyncProvider';
import { AppText } from '../../ui/AppText';
import { formatClock, formatIsoDate, formatWeekdayDate } from '../../ui/format';
import { Screen } from '../../ui/Screen';
import { TextField } from '../../ui/TextField';
import { useColors } from '../../ui/theme';
import { boardCounts } from './BoardSummary';
import { callUrl, searchBoard, type BoardRow } from './departure';
import { useInbox } from './useInbox';

const SEARCH_FROM = 20;

/** 04 § A12 — *Tabule odjezdu* (US-17): from the last sync, missing first. Medic only. */
export function DepartureScreen({ camp }: { camp: LocalCamp }) {
  const colors = useColors();
  const { lastSyncAt, online } = useSync();
  const inbox = useInbox(camp);
  const [query, setQuery] = useState('');
  const [validOpen, setValidOpen] = useState(false);
  const counts = boardCounts(inbox.board);
  const total = inbox.board.length;
  const dayBefore = addDays(camp.startsOn, -1);
  const beforeWindow = inbox.today < dayBefore;
  const rows = searchBoard(inbox.board, query);
  const group = (status: BoardRow['status']) => rows.filter((row) => row.status === status);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Tabule odjezdu', headerRight: () => <SyncPill /> }} />
      <AppText tone="secondary">
        {`${formatWeekdayDate(camp.startsOn)} · prohlášení platí ${formatIsoDate(dayBefore)}–${formatIsoDate(camp.startsOn)}`}
      </AppText>

      {total === 0 ? (
        <AppText>Na tabuli zatím nikdo není. Přidejte děti a pošlete rodičům odkazy.</AppText>
      ) : beforeWindow ? (
        <View style={{ gap: theme.space[1] }}>
          <AppText weight="semibold">{`Prohlášení jde podepsat od ${formatWeekdayDate(dayBefore)}.`}</AppText>
          <AppText tone="secondary">{`Odkazů posláno ${inbox.links.sent}, otevřeno ${inbox.links.opened}.`}</AppText>
        </View>
      ) : (
        <>
          <View
            accessible
            accessibilityLabel={`${counts.missing} chybí, ${counts.too_early} příliš brzy, ${counts.valid} platných z ${total}`}
            style={{ flexDirection: 'row' }}
          >
            {(
              [
                ['Chybí', counts.missing, 'danger'],
                ['Příliš brzy', counts.too_early, 'warning'],
                ['Platná', counts.valid, 'success'],
              ] as const
            ).map(([label, value, tone], index) => (
              <View
                key={label}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  borderLeftWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                  borderLeftColor: colors.borderSubtle,
                }}
              >
                <AppText
                  variant="display"
                  tabular
                  tone={value === 0 && tone !== 'success' ? 'secondary' : tone}
                >
                  {String(value)}
                </AppText>
                <AppText variant="footnote" tone="secondary">
                  {label}
                </AppText>
              </View>
            ))}
          </View>
          {counts.valid === total ? (
            <AppText tone="success" weight="semibold">
              {`${total} / ${total} · Všechna prohlášení jsou platná.`}
            </AppText>
          ) : null}
          <AppText variant="footnote" tone="secondary">
            {lastSyncAt
              ? `Stav ze ${formatClock(lastSyncAt, camp.timezone)}${online ? '' : ' · Slabý signál. Podpisy po této době se ukážou po synchronizaci.'}`
              : 'Zatím nesynchronizováno.'}
          </AppText>
          {total > SEARCH_FROM ? (
            <TextField label="Hledat dítě" value={query} onChangeText={setQuery} />
          ) : null}
          {rows.length === 0 ? <AppText tone="secondary">Nikdo takový na tabuli není.</AppText> : null}
          <Group title="Chybí" rows={group('missing')} />
          <Group title="Příliš brzy" rows={group('too_early')} />
          {group('valid').length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: validOpen }}
              onPress={() => setValidOpen((open) => !open)}
              style={{ minHeight: theme.size.targetMin, justifyContent: 'center' }}
            >
              <AppText weight="semibold">{`Platná · ${group('valid').length} ${validOpen ? '▴' : '▾'}`}</AppText>
            </Pressable>
          ) : null}
          {validOpen ? <Group title={null} rows={group('valid')} /> : null}
        </>
      )}
    </Screen>
  );
}

function Group({ title, rows }: { title: string | null; rows: readonly BoardRow[] }) {
  const colors = useColors();
  if (rows.length === 0) return null;
  return (
    <View>
      {title ? <AppText weight="semibold">{`${title} · ${rows.length}`}</AppText> : null}
      {rows.map((row) => {
        const url = callUrl(row.child.guardianPhone);
        const name = `${row.child.firstName} ${row.child.lastName}`;
        return (
          <View
            key={row.child.id}
            style={{
              minHeight: theme.size.rowDouble,
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.space[3],
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: colors.borderSubtle,
            }}
          >
            <View style={{ flex: 1 }}>
              <AppText weight="semibold">{name}</AppText>
              <AppText variant="footnote" tone="secondary">
                {[
                  row.child.groupName,
                  row.declarationDate ? `podepsáno ${formatWeekdayDate(row.declarationDate)}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || ' '}
              </AppText>
            </View>
            {row.status === 'valid' ? null : url ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Zavolat rodiči: ${name}`}
                onPress={() => void Linking.openURL(url)}
                style={{
                  minWidth: theme.size.targetMin,
                  minHeight: theme.size.targetMin,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Phone size={theme.size.iconMd} color={colors.accentText} strokeWidth={theme.iconStroke} />
              </Pressable>
            ) : (
              <AppText variant="footnote" tone="secondary">
                Telefon chybí
              </AppText>
            )}
          </View>
        );
      })}
    </View>
  );
}
