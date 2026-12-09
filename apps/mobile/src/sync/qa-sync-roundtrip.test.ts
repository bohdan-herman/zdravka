import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import {
  CampDto,
  InviteDto,
  MemberListResponse,
  ParentLinkDto,
  PullResponse,
  PushResponse,
  RedeemInviteResponse,
  type ChildInput,
} from '@zdravka/contracts';
import {
  addDays,
  slotKey,
  slotStates,
  syncCamp,
  SyncHttpError,
  zonedInstant,
  type SyncTransport,
} from '@zdravka/domain';
import { eq } from 'drizzle-orm';
import { childListItems } from '../features/children/child-list';
import { saveChild, savePlan } from '../features/children/children-repo';
import { timelineItems } from '../features/children/timeline';
import { appendDiaryEntry } from '../features/diary/diary-repo';
import { filterItems, inboxItems } from '../features/inbox/inbox';
import { appendReview } from '../features/inbox/inbox-repo';
import { recordDose } from '../features/today/dose-repo';
import { newId } from '../lib/ids';
import { saveCamp } from '../local-db/camps-repo';
import { getDeviceId } from '../local-db/device-id';
import {
  camps,
  children,
  diaryEntries,
  doseEvents,
  medicationPlans,
  outbox,
  parentSubmissions,
  submissionReviews,
} from '../local-db/schema';
import { openTestDatabase, type TestDatabase } from '../test/local-db';
import { todayIn } from '../ui/format';
import { SqliteSyncStore } from './sqlite-store';

/**
 * QA (docs/qa/crud-and-filters.md): the device sync round trip against a
 * REAL API — two phones, each with its own device database (the app's schema
 * over node:sqlite), the app's own write repos and `SqliteSyncStore`, and the
 * domain engine `syncCamp`. A change on phone A shows on phone B, undo and
 * corrections included; a revoked phone wipes the camp.
 *
 * Opt-in: runs only with `QA_API_URL` (a separate `wrangler dev` against a QA
 * database), never against the developer's running API by default.
 */

jest.mock('expo-crypto', () =>
  jest.requireActual<{ cryptoModule: () => object }>('../test/live-query').cryptoModule(),
);

const BASE: string | undefined = (process.env as Record<string, string | undefined>).QA_API_URL;
const run = BASE ? describe : describe.skip;
const TZ = 'Europe/Prague';

type Phone = { token: string; ip: string; test: TestDatabase; store: SqliteSyncStore };

/** A random address of the IPv6 documentation range, so per-network quotas never trip. */
function randomIp(): string {
  const [a = 0, b = 0] = globalThis.crypto.getRandomValues(new Uint16Array(2));
  return `2001:db8:${a.toString(16)}:${b.toString(16)}::1`;
}

type HttpResponse = {
  status: number;
  headers: { get: (name: string) => string | null };
  ok: boolean;
  json: () => Promise<unknown>;
};
type NodeHttp = {
  request: (
    url: string,
    options: { method: string; headers: Record<string, string> },
    onResponse: (res: {
      statusCode?: number;
      headers: Record<string, string | string[] | undefined>;
      on: (event: string, listener: (chunk?: unknown) => void) => void;
    }) => void,
  ) => { on: (event: string, listener: (error: Error) => void) => void; end: (body?: string) => void };
};

/** jest-expo replaces `fetch` with a mock, so requests go through Node's own HTTP client. */
function request(url: string, method: string, headers: Record<string, string>, body?: string) {
  const http = jest.requireActual<NodeHttp>('node:http');
  return new Promise<HttpResponse>((resolve, reject) => {
    const req = http.request(url, { method, headers }, (res) => {
      const chunks: string[] = [];
      res.on('data', (chunk) => chunks.push(String(chunk)));
      res.on('end', () => {
        const text = chunks.join('');
        const status = res.statusCode ?? 0;
        resolve({
          status,
          ok: status >= 200 && status < 300,
          headers: { get: (name) => String(res.headers[name.toLowerCase()] ?? '') || null },
          json: () => Promise.resolve(JSON.parse(text) as unknown),
        });
      });
    });
    req.on('error', reject);
    req.end(body);
  });
}

async function call(phone: Phone | null, method: string, path: string, body?: unknown, ip = randomIp()) {
  return request(
    `${BASE}${path}`,
    method,
    {
      'cf-connecting-ip': phone?.ip ?? ip,
      ...(phone ? { authorization: `Bearer ${phone.token}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body === undefined ? undefined : JSON.stringify(body),
  );
}

async function newPhone(): Promise<Phone> {
  const ip = randomIp();
  const res = await call(null, 'POST', '/api/auth/sign-in/anonymous', {}, ip);
  const token = res.headers.get('set-auth-token');
  if (res.status !== 200 || !token) throw new Error(`sign-in failed with ${res.status}`);
  const test = await openTestDatabase();
  return { token, ip, test, store: new SqliteSyncStore(test.db) };
}

function transport(phone: Phone): SyncTransport {
  async function json(res: HttpResponse) {
    if (res.ok) return res.json();
    const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
    throw new SyncHttpError(res.status, body?.error?.code ?? null);
  }
  return {
    push: async (request) =>
      PushResponse.parse(await json(await call(phone, 'POST', '/api/v1/sync/push', request))),
    pull: async ({ campId, cursor, epoch }) =>
      PullResponse.parse(
        await json(
          await call(phone, 'GET', `/api/v1/sync/pull?campId=${campId}&cursor=${cursor}&epoch=${epoch}`),
        ),
      ),
  };
}

const sync = (phone: Phone, campId: string) =>
  syncCamp(phone.store, transport(phone), campId, getDeviceId(phone.test.db));

run('QA sync round trip — phone A ⇄ server ⇄ phone B (ADR-0008)', () => {
  let medic: Phone;
  let leader: Phone;
  let camp: CampDto;
  let child: ChildInput;
  const today = todayIn(TZ);
  const slotAt = zonedInstant(today, '07:30', TZ).toISOString();

  beforeAll(async () => {
    medic = await newPhone();
    leader = await newPhone();
    const created = await call(medic, 'POST', '/api/v1/camps', {
      id: newId(),
      name: 'QA Bobří řeka',
      startsOn: addDays(today, -2),
      endsOn: addDays(today, 10),
      timezone: TZ,
    });
    expect(created.status).toBe(201);
    camp = CampDto.parse(await created.json());
    await saveCamp(medic.test.db, camp);
    const invite = InviteDto.parse(
      await (await call(medic, 'POST', `/api/v1/camps/${camp.id}/invites`, { role: 'leader' })).json(),
    );
    const redeemed = await call(leader, 'POST', '/api/v1/invites/redeem', { token: invite.token });
    expect(redeemed.status).toBe(200);
    await saveCamp(leader.test.db, RedeemInviteResponse.parse(await redeemed.json()).camp);
  });

  afterAll(() => {
    medic?.test.close();
    leader?.test.close();
  });

  it('a child and a plan added offline on A appear on B (Děti list and Dnes slot)', async () => {
    child = {
      id: newId(),
      campId: camp.id,
      firstName: 'Adéla',
      lastName: 'Šťastná',
      birthDate: '2015-04-01',
      groupName: 'Lišky',
      guardianName: 'Lenka Šťastná',
      guardianPhone: '+420 777 111 222',
      insurerCode: '111',
      allergies: 'arašídy',
      chronicConditions: '',
      notes: '',
      departedAt: null,
    };
    saveChild(medic.test.db, child, null);
    savePlan(
      medic.test.db,
      {
        id: newId(),
        campId: camp.id,
        childId: child.id,
        drugName: 'Zyrtec',
        doseText: '10 mg',
        route: 'oral',
        scheduleTimes: ['07:30'],
        asNeeded: false,
        startsOn: camp.startsOn,
        endsOn: null,
        instructions: null,
        discontinuedAt: null,
      },
      null,
    );
    expect(await sync(medic, camp.id)).toMatchObject({ status: 'synced' });
    expect(medic.test.db.select().from(outbox).all()).toEqual([]);
    expect(await sync(leader, camp.id)).toMatchObject({ status: 'synced' });
    const rows = leader.test.db.select().from(children).all();
    const list = childListItems(rows, [], { sort: 'group', query: 'stastna', today });
    expect(list.map((i) => (i.type === 'header' ? `# ${i.title}` : i.name))).toEqual([
      '# Lišky',
      'Adéla Šťastná',
    ]);
    expect(leader.test.db.select().from(medicationPlans).all()).toHaveLength(1);
  });

  it('a dose given on B and undone on B is open on A, with both records in the history', async () => {
    const plan = leader.test.db.select().from(medicationPlans).get();
    if (!plan) throw new Error('plan missing on B');
    const base = { campId: camp.id, childId: child.id, planId: plan.id, slotAt, note: null };
    recordDose(leader.test.db, { ...base, status: 'given' }, new Date(Date.now() - 2000));
    recordDose(leader.test.db, { ...base, status: 'undone' }, new Date(Date.now() - 1000));
    await sync(leader, camp.id);
    await sync(medic, camp.id);
    const events = medic.test.db.select().from(doseEvents).all();
    const state = slotStates(events).get(slotKey({ planId: plan.id, slotAt }));
    expect(state?.status).toBe('open');
    expect(state?.history.map((e) => e.status)).toEqual(['given', 'undone']);
  });

  it('*Není tu* on A then *given* on B: the latest record wins on both phones, no double-dose', async () => {
    const plan = medic.test.db.select().from(medicationPlans).get();
    if (!plan) throw new Error('plan missing on A');
    const base = { campId: camp.id, childId: child.id, planId: plan.id, slotAt, note: null };
    recordDose(medic.test.db, { ...base, status: 'absent' }, new Date(Date.now() - 1000));
    await sync(medic, camp.id);
    await sync(leader, camp.id);
    recordDose(leader.test.db, { ...base, status: 'given' }, new Date());
    await sync(leader, camp.id);
    await sync(medic, camp.id);
    for (const phone of [medic, leader]) {
      const state = slotStates(phone.test.db.select().from(doseEvents).all()).get(
        slotKey({ planId: plan.id, slotAt }),
      );
      expect(state?.status).toBe('given');
      expect(state?.possibleDoubleDose).toBe(false);
    }
  });

  it('an entry and its correction from A show on B: original kept and marked, correction listed', async () => {
    const original = newId();
    const now = Date.now();
    const entry = {
      campId: camp.id,
      childId: child.id,
      kind: 'injury' as const,
      occurredAt: new Date(now - 60_000).toISOString(),
      details: null,
      parentVisible: true,
      bodyPoint: { view: 'front' as const, x: 0.4, y: 0.8, region: 'knee_l' },
      data: { treatment: 'náplast' },
    };
    appendDiaryEntry(medic.test.db, {
      ...entry,
      id: original,
      summary: 'Odřené pravé koleno',
      supersedesId: null,
      recordedAt: new Date(now - 50_000).toISOString(),
    });
    appendDiaryEntry(medic.test.db, {
      ...entry,
      id: newId(),
      summary: 'Odřený pravý loket',
      supersedesId: original,
      recordedAt: new Date(now - 40_000).toISOString(),
    });
    await sync(medic, camp.id);
    await sync(leader, camp.id);
    const rows = leader.test.db.select().from(diaryEntries).where(eq(diaryEntries.childId, child.id)).all();
    expect(rows).toHaveLength(2);
    const items = timelineItems({
      entries: rows,
      doses: [],
      plans: [],
      pendingIds: new Set(),
      camp: { timezone: TZ, endsOn: camp.endsOn },
      today,
    }).flatMap((i) => (i.type === 'entry' ? [[i.title, i.correctedAt !== null] as const] : []));
    expect(items).toEqual(
      expect.arrayContaining([
        ['Úraz · Odřené pravé koleno', true],
        ['Úraz · Odřený pravý loket', false],
      ]),
    );
  });

  it('an edit of the child on A (rename, departure) reaches B with the next version', async () => {
    const local = medic.test.db.select().from(children).where(eq(children.id, child.id)).get();
    if (!local) throw new Error('child missing on A');
    const departedAt = new Date().toISOString();
    saveChild(medic.test.db, { ...child, lastName: 'Šťastná-Vondráčková', departedAt }, local.version);
    await sync(medic, camp.id);
    await sync(leader, camp.id);
    const onB = leader.test.db.select().from(children).where(eq(children.id, child.id)).get();
    expect(onB).toMatchObject({ lastName: 'Šťastná-Vondráčková', departedAt, version: local.version + 1 });
  });

  it('a parent questionnaire reaches A’s Došlé unread, a flag from A syncs; the leader never receives it', async () => {
    const link = ParentLinkDto.parse(
      await (
        await call(medic, 'POST', `/api/v1/camps/${camp.id}/parent-links`, { childId: child.id })
      ).json(),
    );
    const token = new URL(link.url).hash.replace(/^#t=/, '');
    const submitted = await request(
      `${BASE}/api/v1/parent/submissions`,
      'POST',
      {
        authorization: `ParentLink ${token}`,
        'content-type': 'application/json',
        'cf-connecting-ip': randomIp(),
      },
      JSON.stringify({
        clientSubmissionId: newId(),
        kind: 'questionnaire',
        payload: {
          schemaVersion: 1,
          guardian: { name: 'Lenka Šťastná', phone: '+420777111222' },
          insurerCode: '111',
          allergies: 'arašídy',
          conditions: '',
          medicines: [],
          documentIds: [],
        },
      }),
    );
    expect(submitted.status).toBe(201);
    await sync(medic, camp.id);
    await sync(leader, camp.id);
    const inboxOf = (phone: Phone) => {
      const submissions = phone.test.db.select().from(parentSubmissions).all();
      const reviews = phone.test.db.select().from(submissionReviews).all();
      return inboxItems(submissions, reviews, phone.test.db.select().from(children).all(), camp.startsOn);
    };
    const onA = inboxOf(medic);
    expect(filterItems(onA, 'unread').map((i) => i.childName)).toEqual(['Adéla Šťastná-Vondráčková']);
    expect(inboxOf(leader)).toEqual([]);
    const id = onA[0]?.id ?? '';
    appendReview(medic.test.db, camp.id, id, 'flagged');
    await sync(medic, camp.id);
    // A second medic phone (a fresh install of A's account) sees the flag after its first pull.
    const again = await openTestDatabase();
    const reinstall: Phone = { ...medic, test: again, store: new SqliteSyncStore(again.db) };
    await saveCamp(again.db, camp);
    await sync(reinstall, camp.id);
    expect(filterItems(inboxOf(reinstall), 'flagged').map((i) => i.id)).toEqual([id]);
    expect(filterItems(inboxOf(reinstall), 'unread')).toEqual([]);
    again.close();
  });

  it('A revokes B: B’s next sync is refused and B wipes the camp (403 → wipe)', async () => {
    const members = MemberListResponse.parse(
      await (await call(medic, 'GET', `/api/v1/camps/${camp.id}/members`)).json(),
    );
    const leaderMember = members.members.find((m) => m.role === 'leader');
    if (!leaderMember) throw new Error('leader missing');
    const res = await call(medic, 'PATCH', `/api/v1/camps/${camp.id}/members/${leaderMember.id}`, {
      revoked: true,
    });
    expect([200, 204]).toContain(res.status);
    expect(await sync(leader, camp.id)).toEqual({ status: 'removed' });
    expect(leader.test.db.select().from(children).all()).toEqual([]);
    expect(leader.test.db.select().from(camps).all()).toEqual([]);
    // A is untouched.
    expect(medic.test.db.select().from(children).all()).toHaveLength(1);
  });
});
