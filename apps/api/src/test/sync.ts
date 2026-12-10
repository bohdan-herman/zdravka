import {
  PullResponse,
  PushResponse,
  type ChildInput,
  type DiaryEntryInput,
  type DoseEventInput,
  type Mutation,
  type PlanInput,
} from '@zdravka/contracts';
import { SyncHttpError, uuidv7, type SyncTransport } from '@zdravka/domain';
import { api, type Staff } from './api.ts';

export const newId = () => uuidv7(Date.now(), crypto.getRandomValues(new Uint8Array(10)));

export function childInput(campId: string, overrides: Partial<ChildInput> = {}): ChildInput {
  return {
    id: newId(),
    campId,
    firstName: 'Tomáš',
    lastName: 'Novák',
    birthDate: '2016-05-03',
    groupName: 'Vydry',
    guardianName: 'Petra Nováková',
    guardianPhone: '+420 777 123 456',
    insurerCode: '111',
    allergies: 'arašídy',
    chronicConditions: '',
    notes: '',
    departedAt: null,
    ...overrides,
  };
}

export function planInput(campId: string, childId: string, overrides: Partial<PlanInput> = {}): PlanInput {
  return {
    id: newId(),
    campId,
    childId,
    drugName: 'Zyrtec',
    doseText: '10 mg',
    route: 'oral',
    scheduleTimes: ['19:30'],
    asNeeded: false,
    startsOn: '2026-07-11',
    endsOn: null,
    instructions: null,
    discontinuedAt: null,
    ...overrides,
  };
}

export function doseInput(plan: PlanInput, overrides: Partial<DoseEventInput> = {}): DoseEventInput {
  return {
    id: newId(),
    campId: plan.campId,
    childId: plan.childId,
    planId: plan.id,
    slotAt: '2026-07-15T17:30:00.000Z',
    status: 'given',
    note: null,
    recordedAt: new Date().toISOString(),
    ...overrides,
  };
}

export function injuryInput(
  campId: string,
  childId: string,
  overrides: Partial<DiaryEntryInput> = {},
): DiaryEntryInput {
  return {
    id: newId(),
    campId,
    childId,
    kind: 'injury',
    occurredAt: new Date().toISOString(),
    recordedAt: new Date().toISOString(),
    summary: 'Odřené koleno',
    details: null,
    supersedesId: null,
    parentVisible: true,
    bodyPoint: { view: 'front', x: 0.4, y: 0.8, region: 'left_knee' },
    data: { treatment: 'Vyčištěno, náplast' },
    ...overrides,
  } as DiaryEntryInput;
}

export const childUpsert = (child: ChildInput, baseVersion: number | null = null): Mutation => ({
  type: 'child.upsert',
  mutationId: newId(),
  baseVersion,
  child,
});
export const planUpsert = (plan: PlanInput, baseVersion: number | null = null): Mutation => ({
  type: 'plan.upsert',
  mutationId: newId(),
  baseVersion,
  plan,
});
export const doseRecord = (dose: DoseEventInput): Mutation => ({
  type: 'dose.record',
  mutationId: newId(),
  dose,
});
export const diaryAppend = (entry: DiaryEntryInput): Mutation => ({
  type: 'diary.append',
  mutationId: newId(),
  entry,
});

export async function push(who: Staff, campId: string, mutations: Mutation[], deviceId = newId()) {
  const res = await api(who, 'POST', '/sync/push', { campId, deviceId, mutations });
  if (res.status !== 200) throw new Error(`push failed with ${res.status}`);
  return PushResponse.parse(await res.json()).results;
}

export async function pull(who: Staff, campId: string, cursor = 0, epoch = 0) {
  const res = await api(who, 'GET', `/sync/pull?campId=${campId}&cursor=${cursor}&epoch=${epoch}`);
  if (res.status !== 200) throw new Error(`pull failed with ${res.status}`);
  return PullResponse.parse(await res.json());
}

/** The real API as a sync transport, for the engine and the property test. */
export function apiTransport(
  who: Staff,
  options: { loseNextPushAnswer?: () => boolean } = {},
): SyncTransport {
  async function call(res: Response) {
    if (res.ok) return res.json();
    const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
    throw new SyncHttpError(res.status, body?.error?.code ?? null);
  }
  return {
    async push(request) {
      const answer = PushResponse.parse(await call(await api(who, 'POST', '/sync/push', request)));
      // "Committed but the answer was lost": the server applied it, the device never heard.
      if (options.loseNextPushAnswer?.()) throw new Error('response lost');
      return answer;
    },
    async pull(query) {
      const path = `/sync/pull?campId=${query.campId}&cursor=${query.cursor}&epoch=${query.epoch}`;
      return PullResponse.parse(await call(await api(who, 'GET', path)));
    },
  };
}
