import { eq } from 'drizzle-orm';
import { router } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { newId } from '../../lib/ids';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { diaryEntries } from '../../local-db/schema';
import { haptic } from '../../ui/haptics';
import { useToast } from '../../ui/Toast';
import { SAVE_FAILED, type FrameError } from './ComposerFrame';
import { appendDiaryEntry } from './diary-repo';
import {
  buildEntry,
  emptyForm,
  formFromEntry,
  validateEntry,
  type ComposerKind,
  type EntryForm,
  type FormErrors,
} from './entry-form';
import { entryFromRow } from './entry-rows';
import { useComposerExit } from './useComposerExit';

type Options = {
  camp: LocalCamp;
  kind: ComposerKind;
  childId: string;
  childName: string;
  /** Set for a correction (US-11): the form starts from that entry. */
  supersedesId: string | undefined;
  /** For *Přidat další klíště*: the time of the previous tick. */
  occurredAt?: string | undefined;
  savedMessage: (name: string) => string;
  savedAction?: { label: string; onPress: () => void };
};

/** Form state, validation and the append for every composer screen. */
export function useComposer(options: Options) {
  const { database } = useDatabase();
  const toast = useToast();
  const [initial] = useState<EntryForm>(() => {
    if (options.supersedesId) {
      const row = database.db
        .select()
        .from(diaryEntries)
        .where(eq(diaryEntries.id, options.supersedesId))
        .get();
      const entry = row ? entryFromRow(row) : null;
      const form = entry ? formFromEntry(entry) : null;
      if (form) return form;
    }
    const form = emptyForm(options.kind, options.childId, new Date());
    return options.occurredAt ? { ...form, occurredAt: options.occurredAt } : form;
  });
  const [form, setForm] = useState<EntryForm>(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const [confirmFuture, setConfirmFuture] = useState(false);
  const [saveError, setSaveError] = useState<FrameError | null>(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const exit = useComposerExit(dirty);
  const { warning } = validateEntry(form, new Date());

  const update = (patch: Partial<EntryForm>) => {
    setForm((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) {
        if (key === 'bodyPoint') delete next.bodyPoint;
        if (key === 'summary') delete next.summary;
        if (key === 'temperature') delete next.temperature;
        if (key === 'prnPlanId' || key === 'prnDose') delete next.prn;
      }
      return next;
    });
  };

  /** `drugName` names a PRN entry's medicine (only the form knows the picked plan). */
  function save(drugName: string | null = null): boolean {
    const result = validateEntry(form, new Date());
    if (Object.keys(result.errors).length > 0) {
      setErrors(result.errors);
      haptic('saveBlocked');
      AccessibilityInfo.announceForAccessibility(Object.values(result.errors).join(' '));
      return false;
    }
    if (result.warning && !confirmFuture) {
      setConfirmFuture(true);
      return false;
    }
    try {
      appendDiaryEntry(
        database.db,
        buildEntry(form, {
          id: newId(),
          campId: options.camp.id,
          recordedAt: new Date().toISOString(),
          supersedesId: options.supersedesId ?? null,
          drugName,
        }),
      );
    } catch {
      // Inline above the footer: a toast would sit under the iOS sheet (MJ-11).
      setSaveError(SAVE_FAILED);
      haptic('saveBlocked');
      AccessibilityInfo.announceForAccessibility(`${SAVE_FAILED.title}. ${SAVE_FAILED.text ?? ''}`);
      return false;
    }
    setSaveError(null);
    haptic('saved');
    toast.show(
      options.savedMessage(options.childName),
      options.savedAction ?? {
        label: 'Zobrazit',
        onPress: () =>
          router.navigate({ pathname: '/children/[childId]', params: { childId: options.childId } }),
      },
    );
    exit.close();
    return true;
  }

  return {
    form,
    update,
    errors,
    saveError,
    warning,
    saveLabel: warning && confirmFuture ? 'Přesto uložit' : null,
    save,
    cancel: exit.cancel,
    correcting: options.supersedesId !== undefined,
  };
}
