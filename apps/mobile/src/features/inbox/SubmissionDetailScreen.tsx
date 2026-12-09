import { INSURERS, type ReviewOutcome } from '@zdravka/contracts';
import { theme } from '@zdravka/tokens/native';
import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router, Stack } from 'expo-router';
import { View } from 'react-native';
import { useDatabase } from '../../local-db/database-context';
import type { LocalCamp } from '../../local-db/camps-repo';
import { children, medicationPlans, parentSubmissions } from '../../local-db/schema';
import { AppText } from '../../ui/AppText';
import { Button } from '../../ui/Button';
import { Callout } from '../../ui/Callout';
import { formatInstant, formatWeekdayDate } from '../../ui/format';
import { InfoRow } from '../../ui/InfoRow';
import { Screen } from '../../ui/Screen';
import { haptic } from '../../ui/haptics';
import { useToast } from '../../ui/Toast';
import { declarationCheck, KIND_LABEL, parsePayload } from './inbox';
import { signatureValue } from './inbox-format';
import { acceptTarget } from './InboxScreen';
import { REVIEW_HAPTIC } from './InboxRow';
import { stageReview, triageToast } from './triage';

const CHECK_TEXT = {
  valid: '✓ Platné',
  too_early: '⚠ Příliš brzy — podepsáno dřív než den před odjezdem',
  too_late: '⚠ Podepsáno až po odjezdu',
} as const;

/** A11 detail: the parent's answers, changes against the child card, and the three actions. */
export function SubmissionDetailScreen({ camp, submissionId }: { camp: LocalCamp; submissionId: string }) {
  const { database } = useDatabase();
  const toast = useToast();
  const db = database.db;
  const submission = useLiveQuery(
    db.select().from(parentSubmissions).where(eq(parentSubmissions.id, submissionId)),
    [submissionId],
  ).data[0];
  const childId = submission?.childId ?? '';
  const child = useLiveQuery(db.select().from(children).where(eq(children.id, childId)), [childId]).data[0];
  const plans = useLiveQuery(
    db
      .select({ drugName: medicationPlans.drugName })
      .from(medicationPlans)
      .where(eq(medicationPlans.childId, childId)),
    [childId],
  ).data;

  if (!submission) return null;
  const parsed = parsePayload(submission.kind, submission.payload);

  function review(outcome: ReviewOutcome) {
    if (!submission) return;
    haptic(REVIEW_HAPTIC[outcome]);
    const undo = stageReview(db, camp.id, submission.id, outcome);
    toast.show(
      triageToast(outcome, child ? `${child.firstName} ${child.lastName}` : KIND_LABEL[submission.kind]),
      {
        label: 'Zpět',
        onPress: () => {
          haptic('undo');
          undo();
        },
      },
    );
    const target = outcome === 'accepted' ? acceptTarget(submission) : null;
    if (target) router.replace(target);
    else router.back();
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: KIND_LABEL[submission.kind] }} />
      <View style={{ gap: theme.space[1] }}>
        <AppText variant="title2">{child ? `${child.firstName} ${child.lastName}` : 'Dítě'}</AppText>
        <AppText tone="secondary">{`Došlo ${formatInstant(submission.submittedAt, camp.timezone)}`}</AppText>
      </View>
      {!child ? (
        <Callout variant="warning" title="Dítě už v táboře není.">
          <AppText>Položku můžete jen archivovat.</AppText>
        </Callout>
      ) : null}
      {parsed === null ? (
        <Callout variant="warning" title="Tuto verzi formuláře aplikace neumí zobrazit.">
          <AppText>Aktualizujte aplikaci.</AppText>
        </Callout>
      ) : parsed.kind === 'declaration' ? (
        <View style={{ gap: theme.space[2] }}>
          <InfoRow label="Datum" value={formatWeekdayDate(parsed.payload.declarationDate)} />
          <InfoRow
            label="Platnost"
            value={CHECK_TEXT[declarationCheck(parsed.payload.declarationDate, camp.startsOn)]}
          />
          <InfoRow
            label="Podpis"
            value={signatureValue(parsed.payload.signerName, submission.submittedAt, camp.timezone)}
          />
          <InfoRow
            label="Způsob podpisu"
            value={
              parsed.payload.signature.method === 'drawn'
                ? 'Prstem (obrázek v dokumentech)'
                : 'Jménem a zaškrtnutím'
            }
          />
          <InfoRow label="Prohlášení" value="Všechna tři zaškrtnutá" />
        </View>
      ) : (
        <View style={{ gap: theme.space[2] }}>
          <InfoRow
            label="Zákonný zástupce"
            value={`${parsed.payload.guardian.name}, ${parsed.payload.guardian.phone}`}
          />
          <InfoRow
            label="Pojišťovna"
            value={`${parsed.payload.insurerCode} · ${INSURERS[parsed.payload.insurerCode]}`}
          />
          <InfoRow
            label={
              child && child.allergies.trim() !== parsed.payload.allergies.trim()
                ? 'Alergie · změna'
                : 'Alergie'
            }
            value={parsed.payload.allergies || 'žádné'}
          />
          <InfoRow
            label={
              child && child.chronicConditions.trim() !== parsed.payload.conditions.trim()
                ? 'Nemoci · změna'
                : 'Nemoci'
            }
            value={parsed.payload.conditions || 'žádné'}
          />
          <AppText weight="semibold">Léky</AppText>
          {parsed.payload.medicines.length === 0 ? (
            <AppText tone="secondary">Nebere žádné léky</AppText>
          ) : null}
          {parsed.payload.medicines.map((medicine, index) => {
            const known = plans.some((plan) => plan.drugName.toLowerCase() === medicine.name.toLowerCase());
            return (
              <View key={`${medicine.name}-${index}`} style={{ gap: theme.space[1] }}>
                <AppText weight={known ? 'regular' : 'semibold'}>
                  {`${known ? '' : 'Nový lék · '}${medicine.name}${medicine.dose ? `, ${medicine.dose}` : ''}`}
                </AppText>
                <AppText variant="footnote" tone="secondary">
                  {medicine.asNeeded ? 'Jen když je potřeba' : medicine.times.join(', ')}
                </AppText>
                {child && !known ? (
                  <Button
                    variant="secondary"
                    label="Přidat do léků"
                    onPress={() =>
                      router.push({
                        pathname: '/children/plan',
                        params: { childId: child.id, fromSubmission: submission.id, medicine: String(index) },
                      })
                    }
                  />
                ) : null}
              </View>
            );
          })}
          <InfoRow
            label="Dokumenty"
            value={
              parsed.payload.documentIds.length === 0
                ? 'Žádné'
                : `${parsed.payload.documentIds.length} — najdete je v kartě dítěte`
            }
          />
        </View>
      )}
      <View style={{ gap: theme.space[2] }}>
        {child ? <Button label="Převzít" onPress={() => review('accepted')} /> : null}
        <Button variant="secondary" label="Bez změn" onPress={() => review('dismissed')} />
        <Button variant="secondary" label="Označit" onPress={() => review('flagged')} />
      </View>
    </Screen>
  );
}
