import { InsurerCode, type ChildDto, type MedicationRoute, type PlanDto } from '@zdravka/contracts';
import { toInstant, toIsoDate } from '../shared/dates.ts';

export const CHILD_SELECT = {
  id: true,
  campId: true,
  firstName: true,
  lastName: true,
  birthDate: true,
  groupName: true,
  guardianName: true,
  guardianPhone: true,
  insurerCode: true,
  allergies: true,
  chronicConditions: true,
  notes: true,
  departedAt: true,
  version: true,
} as const;

export function toChildDto(row: {
  id: string;
  campId: string;
  firstName: string;
  lastName: string;
  birthDate: Date;
  groupName: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  insurerCode: string | null;
  allergies: string;
  chronicConditions: string;
  notes: string;
  departedAt: Date | null;
  version: number;
}): ChildDto {
  return {
    id: row.id,
    campId: row.campId,
    firstName: row.firstName,
    lastName: row.lastName,
    birthDate: toIsoDate(row.birthDate),
    groupName: row.groupName,
    guardianName: row.guardianName,
    guardianPhone: row.guardianPhone,
    insurerCode: InsurerCode.nullable().parse(row.insurerCode),
    allergies: row.allergies,
    chronicConditions: row.chronicConditions,
    notes: row.notes,
    departedAt: toInstant(row.departedAt),
    version: row.version,
  };
}

export const PLAN_SELECT = {
  id: true,
  campId: true,
  childId: true,
  drugName: true,
  doseText: true,
  route: true,
  scheduleTimes: true,
  asNeeded: true,
  startsOn: true,
  endsOn: true,
  instructions: true,
  discontinuedAt: true,
  version: true,
} as const;

export function toPlanDto(row: {
  id: string;
  campId: string;
  childId: string;
  drugName: string;
  doseText: string;
  route: MedicationRoute;
  scheduleTimes: string[];
  asNeeded: boolean;
  startsOn: Date;
  endsOn: Date | null;
  instructions: string | null;
  discontinuedAt: Date | null;
  version: number;
}): PlanDto {
  return {
    id: row.id,
    campId: row.campId,
    childId: row.childId,
    drugName: row.drugName,
    doseText: row.doseText,
    route: row.route,
    scheduleTimes: row.scheduleTimes,
    asNeeded: row.asNeeded,
    startsOn: toIsoDate(row.startsOn),
    endsOn: row.endsOn ? toIsoDate(row.endsOn) : null,
    instructions: row.instructions,
    discontinuedAt: toInstant(row.discontinuedAt),
    version: row.version,
  };
}
