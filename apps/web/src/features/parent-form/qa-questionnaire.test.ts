import { QuestionnairePayload } from '@zdravka/contracts';
import { describe, expect, it } from 'vitest';
import {
  emptyMedicine,
  emptyQuestionnaire,
  firstInvalidStep,
  MAX_MEDICINES,
  toPayload,
  type QuestionnaireDraft,
  type UploadDraft,
} from './questionnaire.ts';

/**
 * QA pass (docs/qa/crud-and-filters.md): the lists of the parent form `/f`
 * (B1) — medicines and documents — and the rule that a draft the form lets
 * through is a payload the API accepts.
 */

const base = (): QuestionnaireDraft => ({
  ...emptyQuestionnaire(),
  guardianName: 'Lenka Šťastná-Vondráčková',
  phone: '777 123 456',
  insurerCode: '111',
  allergies: '',
  conditions: '',
  noMedicines: true,
});

const doc = (i: number, status: UploadDraft['status']): UploadDraft => ({
  id: `0193a000-0000-7000-8000-00000000000${i}`,
  name: `foto-${i}.jpg`,
  status,
});

describe('parent form /f lists (B1, US-14)', () => {
  it('sends every medicine the parent listed, in order, up to the cap of ten', () => {
    for (let count = 1; count <= MAX_MEDICINES; count += 1) {
      const medicines = Array.from({ length: count }, (_, i) => ({
        ...emptyMedicine(`m${i}`),
        name: `Lék ${i + 1}`,
        dose: '1 tableta',
        times: i % 2 === 0 ? ['19:30'] : [],
        asNeeded: i % 2 === 1,
      }));
      const draft = { ...base(), noMedicines: false, medicines };
      expect(firstInvalidStep(draft)).toBeNull();
      const payload = toPayload(draft);
      expect(payload.medicines.map((m) => m.name)).toEqual(medicines.map((m) => m.name));
      expect(payload.medicines.filter((m) => m.asNeeded).every((m) => m.times.length === 0)).toBe(true);
    }
  });

  it('sends no medicines when "takes no medicines" is ticked, whatever is left in the list', () => {
    const draft = {
      ...base(),
      noMedicines: true,
      medicines: [{ ...emptyMedicine('a'), name: 'Zyrtec', times: ['07:00'] }],
    };
    expect(toPayload(draft).medicines).toEqual([]);
  });

  it('sends exactly the stored documents, for every mix of upload states', () => {
    const states: UploadDraft['status'][] = ['stored', 'failed', 'stored', 'failed', 'stored'];
    for (let mask = 0; mask < 32; mask += 1) {
      const documents = states.map((status, i) => doc(i, mask & (1 << i) ? status : 'failed'));
      const stored = documents.filter((d) => d.status === 'stored').map((d) => d.id);
      expect(toPayload({ ...base(), documents }).documentIds).toEqual(stored);
    }
  });

  it('keeps long Czech names and empty allergies valid', () => {
    const payload = toPayload({ ...base(), guardianName: `${'Šťastná-Vondráčková '.repeat(4)}Lenka` });
    expect(QuestionnairePayload.safeParse(payload).success).toBe(true);
    expect(payload.allergies).toBe('');
  });

  // QA-WEB-2: the phone check of the form is looser than the contract, so the send fails as "rejected".
  it.fails('every phone the form accepts is accepted by the contract', () => {
    const phones = [
      '777123456',
      '777 123 456',
      '+420 777 123 456',
      '+420777123456',
      '00420 777 123 456',
      '+420  777  123  456',
      '7 7 7 1 2 3 4 5 6',
    ];
    for (const phone of phones) {
      const draft = { ...base(), phone };
      if (firstInvalidStep(draft) !== null) continue; // the form shows a field error instead
      expect(() => toPayload(draft), phone).not.toThrow();
    }
  });
});
