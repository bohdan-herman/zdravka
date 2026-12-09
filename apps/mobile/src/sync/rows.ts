import type {
  ChildDto,
  ChildInput,
  DiaryEntryRow,
  DoseEventRow,
  MemberRow,
  PlanDto,
  PlanInput,
} from '@zdravka/contracts';
import type { children, diaryEntries, doseEvents, medicationPlans, members } from '../local-db/schema';

/** Contract DTOs → local rows (lists and JSON become text). */
export function childValues(
  child: ChildDto | (ChildInput & { version: number }),
): typeof children.$inferInsert {
  return { ...child };
}

export function planValues(
  plan: PlanDto | (PlanInput & { version: number }),
): typeof medicationPlans.$inferInsert {
  return { ...plan, scheduleTimes: JSON.stringify(plan.scheduleTimes) };
}

export function memberValues(member: MemberRow): typeof members.$inferInsert {
  return { ...member };
}

export function doseValues(dose: DoseEventRow): typeof doseEvents.$inferInsert {
  return { ...dose };
}

export function diaryValues(entry: DiaryEntryRow): typeof diaryEntries.$inferInsert {
  return { ...entry, data: JSON.stringify(entry.data) };
}
