import { describe, expect, it } from '@jest/globals';
import { addTime, emptyPlanForm, planFromForm } from './plan-form';

const ids = {
  id: '01938a3b-7c00-7000-8000-000000000001',
  campId: '01938a3b-7c00-7000-8000-000000000002',
  childId: '01938a3b-7c00-7000-8000-000000000003',
};
const camp = { startsOn: '2026-07-11', endsOn: '2026-07-25' };

describe('plan form (A9)', () => {
  it('keeps time chips sorted and unique', () => {
    expect(addTime(['19:30'], '07:30')).toEqual(['07:30', '19:30']);
    expect(addTime(['07:30'], '07:30')).toEqual(['07:30']);
    expect(addTime([], '7:30')).toBeNull();
  });

  it('needs a time unless the medicine is taken only when needed', () => {
    const form = { ...emptyPlanForm('2026-07-11'), drugName: 'Zyrtec', doseText: '10 mg' };
    const result = planFromForm(form, ids, camp);
    expect(result.ok).toBe(false);
    const prn = planFromForm({ ...form, asNeeded: true, scheduleTimes: ['08:00'] }, ids, camp);
    expect(prn).toEqual({ ok: true, plan: expect.objectContaining({ asNeeded: true, scheduleTimes: [] }) });
  });

  it('keeps dates within the camp', () => {
    const form = {
      ...emptyPlanForm('2026-07-10'),
      drugName: 'Zyrtec',
      doseText: '10 mg',
      scheduleTimes: ['19:30'],
    };
    const result = planFromForm({ ...form, endsOn: '2026-07-26' }, ids, camp);
    expect(result).toEqual({
      ok: false,
      errors: { startsOn: 'Začátek musí být v termínu tábora.', endsOn: 'Konec musí být v termínu tábora.' },
    });
  });
});
