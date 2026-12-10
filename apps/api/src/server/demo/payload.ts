import { generateDemoCamp, purgeAfter, toLocal, uuidv7, type DemoCamp } from '@zdravka/domain';

export const DEMO_TIME_ZONE = 'Europe/Prague';
/** App demo camps live 7 days (ADR-0012 § 1a), web-only demos 24 h (US-24). */
export const APP_DEMO_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const WEB_DEMO_TTL_MS = 24 * 60 * 60 * 1000;

export function newServerId(): string {
  return uuidv7(Date.now(), crypto.getRandomValues(new Uint8Array(10)));
}

/** The arguments of `app.provision_demo_camp`: snake_case rows, as JSON text. */
export type DemoPayload = {
  campId: string;
  firstChildId: string;
  camp: string;
  children: string;
  plans: string;
  doses: string;
  entries: string;
};

export function toPayload(demo: DemoCamp, campId: string): DemoPayload {
  const firstChild = demo.children[0];
  if (!firstChild) throw new Error('demo camp without children');
  return {
    campId,
    firstChildId: firstChild.id,
    camp: JSON.stringify({
      id: campId,
      name: demo.camp.name,
      starts_on: demo.camp.startsOn,
      ends_on: demo.camp.endsOn,
      timezone: demo.camp.timezone,
      purge_after: purgeAfter(demo.camp.endsOn),
      device_id: demo.deviceId,
      medic_name: demo.medicName,
    }),
    children: JSON.stringify(
      demo.children.map((c) => ({
        id: c.id,
        first_name: c.firstName,
        last_name: c.lastName,
        birth_date: c.birthDate,
        group_name: c.groupName,
        guardian_name: c.guardianName,
        guardian_phone: c.guardianPhone,
        insurer_code: c.insurerCode,
        allergies: c.allergies,
        chronic_conditions: c.chronicConditions,
        notes: c.notes,
      })),
    ),
    plans: JSON.stringify(
      demo.plans.map((p) => ({
        id: p.id,
        child_id: p.childId,
        drug_name: p.drugName,
        dose_text: p.doseText,
        route: p.route,
        schedule_times: p.scheduleTimes,
        as_needed: p.asNeeded,
        starts_on: p.startsOn,
        ends_on: p.endsOn,
        instructions: p.instructions,
      })),
    ),
    doses: JSON.stringify(
      demo.doses.map((d) => ({
        id: d.id,
        child_id: d.childId,
        plan_id: d.planId,
        slot_at: d.slotAt,
        status: d.status,
        note: d.note,
        recorded_at: d.recordedAt,
      })),
    ),
    entries: JSON.stringify(
      demo.entries.map((e) => ({
        id: e.id,
        child_id: e.childId,
        kind: e.kind,
        occurred_at: e.occurredAt,
        summary: e.summary,
        details: e.details,
        body_view: e.body?.view ?? null,
        body_x: e.body?.x ?? null,
        body_y: e.body?.y ?? null,
        body_region: e.body?.region ?? null,
        data: e.data,
        follow_up_of_id: e.followUpOfId,
        recorded_at: e.recordedAt,
      })),
    ),
  };
}

/** A fresh demo for "now" in camp time; the seed varies so two demos differ. */
export function buildDemo(now: Date, day: number): DemoPayload {
  const today = toLocal(now, DEMO_TIME_ZONE).date;
  const seed = crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
  return toPayload(
    generateDemoCamp({ today, timeZone: DEMO_TIME_ZONE, seed, day, newId: newServerId }),
    newServerId(),
  );
}
