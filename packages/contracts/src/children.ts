import { z } from 'zod';
import { Instant, IsoDate, multilineText, personText, Uuid } from './common.ts';

/** Czech public health insurers (code → short name), the only values stored. */
export const INSURERS = {
  '111': 'VZP',
  '201': 'VoZP',
  '205': 'ČPZP',
  '207': 'OZP',
  '209': 'ZPŠ',
  '211': 'ZPMV',
  '213': 'RBP',
} as const;
export const InsurerCode = z.enum(
  Object.keys(INSURERS) as [keyof typeof INSURERS, ...(keyof typeof INSURERS)[]],
);
export type InsurerCode = z.infer<typeof InsurerCode>;

/** `HH:MM`, 24-hour, wall-clock in the camp's time zone. */
export const TimeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const Phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ]{9,16}$/);

export const MedicationRoute = z.enum([
  'oral',
  'inhaled',
  'topical',
  'nasal',
  'eye_ear',
  'injection',
  'other',
]);
export type MedicationRoute = z.infer<typeof MedicationRoute>;

/** What the medic edits on a child (US-03). Never a birth number or an insurance number. */
export const ChildInput = z
  .object({
    id: Uuid,
    campId: Uuid,
    firstName: personText(1, 60),
    lastName: personText(1, 60),
    birthDate: IsoDate,
    groupName: personText(1, 40).nullable(),
    guardianName: personText(2, 100).nullable(),
    guardianPhone: Phone.nullable(),
    insurerCode: InsurerCode.nullable(),
    allergies: multilineText(1000),
    chronicConditions: multilineText(1000),
    notes: multilineText(2000),
    departedAt: Instant.nullable(),
  })
  .strict();
export type ChildInput = z.infer<typeof ChildInput>;

const PlanFields = z.object({
  id: Uuid,
  campId: Uuid,
  childId: Uuid,
  drugName: personText(1, 100),
  doseText: personText(1, 100),
  route: MedicationRoute,
  scheduleTimes: z.array(TimeOfDay).max(8),
  asNeeded: z.boolean(),
  startsOn: IsoDate,
  endsOn: IsoDate.nullable(),
  instructions: multilineText(500).nullable(),
  discontinuedAt: Instant.nullable(),
});

/** A medication plan (US-04). The dose is text as prescribed; the app never calculates doses. */
export const PlanInput = PlanFields.strict()
  .refine((plan) => plan.asNeeded || plan.scheduleTimes.length > 0, {
    path: ['scheduleTimes'],
    message: 'a scheduled plan needs at least one time',
  })
  .refine((plan) => new Set(plan.scheduleTimes).size === plan.scheduleTimes.length, {
    path: ['scheduleTimes'],
    message: 'times must be unique',
  })
  .refine((plan) => plan.endsOn === null || plan.endsOn >= plan.startsOn, {
    path: ['endsOn'],
    message: 'ends before it starts',
  });
export type PlanInput = z.infer<typeof PlanInput>;

/** Server rows as devices receive them: the input plus the server's version. */
export const ChildDto = ChildInput.extend({ version: z.number().int().positive() }).strict();
export type ChildDto = z.infer<typeof ChildDto>;
export const PlanDto = PlanFields.extend({ version: z.number().int().positive() }).strict();
export type PlanDto = z.infer<typeof PlanDto>;
