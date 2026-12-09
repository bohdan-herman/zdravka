import { describe, expect, it } from 'vitest';
import {
  emptyMedicine,
  emptyQuestionnaire,
  firstInvalidStep,
  isQuestionnaireDraft,
  phoneForPayload,
  toPayload,
  validateStep,
  type QuestionnaireDraft,
} from './questionnaire.ts';

const filled = (): QuestionnaireDraft => ({
  ...emptyQuestionnaire(),
  guardianName: 'Petra Černá',
  phone: '777 123 456',
  insurerCode: '111',
  allergies: 'pyl',
  medicines: [{ ...emptyMedicine('a'), name: 'Zyrtec', dose: '10 mg', times: ['19:30', '07:00', '19:30'] }],
  documents: [{ id: '0193a000-0000-7000-8000-000000000001', name: 'posudek.jpg', status: 'stored' }],
});

describe('parent questionnaire (B1, US-14)', () => {
  it('explains how to fix each field', () => {
    const draft = { ...emptyQuestionnaire(), phone: '12' };
    expect(validateStep(0, draft)).toEqual({
      'guardian-name': 'Napište své jméno a příjmení.',
      phone: 'Číslo má mít 9 číslic, např. 777 123 456.',
    });
    expect(validateStep(2, draft)).toHaveProperty('medicines');
    expect(validateStep(2, { ...draft, noMedicines: true })).toEqual({});
  });

  it('sends the phone as typed, spaces collapsed, or digits only when the spacing is too long', () => {
    expect(phoneForPayload(' +420 777 123 456 ')).toBe('+420 777 123 456');
    expect(phoneForPayload('+420  777  123  456')).toBe('+420 777 123 456');
    expect(phoneForPayload('7 7 7 1 2 3 4 5 6')).toBe('777123456');
    expect(phoneForPayload('+4 2 0 7 7 7 1 2 3 4 5 6')).toBe('+420777123456');
  });

  it('needs a time unless the medicine is as needed', () => {
    const draft = filled();
    const medicine = { ...emptyMedicine('b'), name: 'Ventolin' };
    expect(validateStep(2, { ...draft, medicines: [medicine] })).toHaveProperty('medicine-b-times');
    expect(validateStep(2, { ...draft, medicines: [{ ...medicine, asNeeded: true }] })).toEqual({});
  });

  it('blocks submit while a document is uploading', () => {
    const draft = { ...filled(), documents: [{ id: 'x', name: 'a.jpg', status: 'uploading' as const }] };
    expect(firstInvalidStep(draft)).toBe(3);
    expect(firstInvalidStep(filled())).toBeNull();
  });

  it('builds the contract payload with sorted unique times and stored documents only', () => {
    const payload = toPayload({
      ...filled(),
      documents: [...filled().documents, { id: 'y', name: 'b.jpg', status: 'failed' }],
    });
    expect(payload.medicines[0]?.times).toEqual(['07:00', '19:30']);
    expect(payload.documentIds).toHaveLength(1);
    expect(toPayload({ ...filled(), noMedicines: true }).medicines).toEqual([]);
  });

  it('trusts only a draft of the right shape', () => {
    expect(isQuestionnaireDraft(filled())).toBe(true);
    expect(isQuestionnaireDraft({ guardianName: 1 })).toBe(false);
    expect(isQuestionnaireDraft(null)).toBe(false);
  });
});
