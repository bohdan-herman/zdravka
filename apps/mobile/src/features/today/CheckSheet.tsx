import { chainRoot, type FollowUpCheck } from '@zdravka/domain';
import { theme } from '@zdravka/tokens/native';
import { and, eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router } from 'expo-router';
import { Phone } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { AccessibilityInfo, Linking, View, type TextInputInstance } from 'react-native';
import { newId } from '../../lib/ids';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { diaryEntries } from '../../local-db/schema';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { formatInstant } from '../../ui/format';
import { GoneState } from '../../ui/GoneState';
import { TextField } from '../../ui/TextField';
import { useColors } from '../../ui/theme';
import { haptic } from '../../ui/haptics';
import { useToast } from '../../ui/Toast';
import { BodyMap } from '../body/BodyMap';
import { useChild } from '../children/queries';
import { ComposerFrame, SAVE_FAILED, type FrameError } from '../diary/ComposerFrame';
import { appendDiaryEntry } from '../diary/diary-repo';
import { entryFromRow } from '../diary/entry-rows';
import {
  buildFollowUp,
  checkLabel,
  FINDINGS,
  findingNoteRequired,
  informParents,
  type Finding,
} from '../diary/follow-up-form';

const MINI_MAP_WIDTH = 96;

/** 04 § A6 — a tick check on day 3 or day 14, recorded as a `follow_up` entry. */
export function CheckSheet({
  camp,
  tickId,
  check,
}: {
  camp: LocalCamp;
  tickId: string;
  check: FollowUpCheck;
}) {
  const { database } = useDatabase();
  const colors = useColors();
  const toast = useToast();
  const ticks = useLiveQuery(
    database.db
      .select()
      .from(diaryEntries)
      .where(and(eq(diaryEntries.campId, camp.id), eq(diaryEntries.kind, 'tick'))),
    [camp.id],
  );
  const byId = new Map(ticks.data.map((row) => [row.id, row]));
  const latestRow = ticks.data
    .filter((row) => chainRoot(byId, row.id) === tickId)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0];
  const tick = latestRow ? entryFromRow(latestRow) : null;
  const { child } = useChild(tick?.childId ?? '');
  const [finding, setFinding] = useState<Finding>('ok');
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<FrameError | null>(null);
  const noteRef = useRef<TextInputInstance>(null);

  if (ticks.updatedAt === undefined) return null;
  if (!tick || tick.kind !== 'tick') {
    return (
      <GoneState
        title="Záznam o klíštěti v telefonu není."
        text="Mohl být smazán po skončení tábora, nebo se ještě nestáhl. Zkuste to po synchronizaci."
      />
    );
  }
  const name = child ? `${child.firstName} ${child.lastName}` : '';

  function save() {
    if (!tick) return;
    if (findingNoteRequired(finding) && note.trim() === '') {
      const message = 'Napište, co jste viděli.';
      setNoteError(message);
      haptic('saveBlocked');
      noteRef.current?.focus();
      AccessibilityInfo.announceForAccessibility(message);
      return;
    }
    try {
      appendDiaryEntry(
        database.db,
        buildFollowUp({
          id: newId(),
          campId: camp.id,
          childId: tick.childId,
          tickId,
          check,
          finding,
          note,
          now: new Date(),
        }),
      );
    } catch {
      // Inline above the footer: a toast would sit under the iOS sheet (MJ-11).
      setSaveError(SAVE_FAILED);
      haptic('saveBlocked');
      AccessibilityInfo.announceForAccessibility(`${SAVE_FAILED.title}. ${SAVE_FAILED.text ?? ''}`);
      return;
    }
    haptic('saved');
    toast.show(`Kontrola zapsána · ${name}`);
    router.back();
  }

  return (
    <ComposerFrame error={saveError} footer={<Button size="lg" label="Uložit kontrolu" onPress={save} />}>
      <View style={{ flexDirection: 'row', gap: theme.space[4], alignItems: 'center' }}>
        <BodyMap
          view={tick.bodyPoint.view}
          width={MINI_MAP_WIDTH}
          pins={[{ point: tick.bodyPoint, number: 1 }]}
        />
        <View accessible style={{ flex: 1, gap: theme.space[1] }}>
          <AppText variant="title3" weight="bold" accessibilityRole="header">
            {name}
          </AppText>
          <AppText>{`Klíště · ${tick.summary.replace(/^Klíště · /, '')}`}</AppText>
          <AppText tone="secondary">{`Nalezeno ${formatInstant(tick.occurredAt, camp.timezone)} · ${checkLabel(check)}`}</AppText>
        </View>
      </View>
      <ChoiceGroup
        label="Jak místo vypadá"
        options={FINDINGS}
        value={finding}
        onChange={(value) => {
          setFinding(value);
          setNoteError(null);
        }}
      />
      {informParents(finding) ? (
        <Callout
          variant="info"
          title="Informujte rodiče — kontakt je v kartě dítěte"
          action={
            child?.guardianPhone ? (
              <Button
                label={`Zavolat ${child.guardianName ?? 'zástupci'}`}
                variant="secondary"
                size="md"
                icon={
                  <Phone size={theme.size.iconMd} color={colors.accentText} strokeWidth={theme.iconStroke} />
                }
                onPress={() => void Linking.openURL(`tel:${child.guardianPhone?.replace(/\s/g, '') ?? ''}`)}
              />
            ) : undefined
          }
        />
      ) : null}
      <TextField
        ref={noteRef}
        label={findingNoteRequired(finding) ? 'Poznámka' : 'Poznámka (nepovinná)'}
        value={note}
        onChangeText={(value) => {
          setNote(value);
          setNoteError(null);
        }}
        multiline
        maxLength={4000}
        error={noteError}
      />
    </ComposerFrame>
  );
}
