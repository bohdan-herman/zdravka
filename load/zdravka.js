// k6 load test of the Zdravka API (docs/02-architecture.md § 11, "Load test").
// Run it only against our own preview deployment, and only with the author's
// yes: see load/README.md. All data is fictional and lives in demo camps,
// which the retention purge deletes after 7 days, plus one small ended camp
// for the parent report.
//
// The rate limits and the per-network quotas of M8 stay as they are. From one
// machine every request shares one network, so the device traffic is sized
// under RL_API (300 requests a minute per network) and the parent traffic
// under RL_PARENT (30 a minute). A 429 is counted on its own as an expected
// answer, not as an error.

/* global __ENV, __VU, crypto -- k6 runtime globals */

import http from 'k6/http';
import { check, fail, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL;
if (!BASE_URL) throw new Error('Set BASE_URL, e.g. https://zdravka-preview.<account>.workers.dev');
const API = `${BASE_URL}/api/v1`;

/** Demo camps (one medic account each). The app allows 3 demos per user and 5 per network a day. */
const CAMPS = Number(__ENV.CAMPS || 3);
/** Virtual phones: each pulls every 15 s and pushes a round of 50 doses every 60 s (§ 11). */
const DEVICES = Number(__ENV.DEVICES || 50);
const DURATION = __ENV.DURATION || '5m';
const PULL_EVERY_S = 15;
const PUSHES_EVERY_N_PULLS = 4;
const ROUND_SIZE = 50;
/** RL_AUTH allows 5 anonymous sign-ins a minute per network. */
const SIGN_IN_GAP_S = 13;

const rateLimited = new Counter('rate_limited');
const unexpected = new Rate('unexpected_errors');
const rejectedMutations = new Counter('rejected_mutations');
const initialSync = new Trend('initial_sync_ms', true);
const firstDbRequest = new Trend('first_db_request_ms', true);

// 2xx and 429 are expected answers; everything else counts as a failed request.
http.setResponseCallback(http.expectedStatuses({ min: 200, max: 299 }, 429));

export const options = {
  setupTimeout: '6m',
  summaryTrendStats: ['avg', 'min', 'med', 'p(95)', 'p(99)', 'max'],
  scenarios: {
    devices: { executor: 'constant-vus', vus: DEVICES, duration: DURATION, exec: 'device' },
    // Four requests per family (two pages, two RL_PARENT calls): 12 families a minute = 24 parent calls.
    parents: {
      executor: 'constant-arrival-rate',
      rate: 12,
      timeUnit: '1m',
      duration: DURATION,
      preAllocatedVUs: 2,
      exec: 'parent',
    },
    health: {
      executor: 'constant-arrival-rate',
      rate: 1,
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: 2,
      exec: 'health',
    },
  },
  // NFR (§ 11): p95 pull ≤ 150 ms, push of 50 ≤ 300 ms, everything ≤ 300 ms, errors < 0.5 %.
  thresholds: {
    'http_req_duration{endpoint:pull}': ['p(95)<150'],
    'http_req_duration{endpoint:push}': ['p(95)<300'],
    'http_req_duration{endpoint:parent_context}': ['p(95)<300'],
    'http_req_duration{endpoint:parent_report}': ['p(95)<300'],
    'http_req_duration{endpoint:health}': ['p(95)<300'],
    'http_req_duration{endpoint:page}': ['p(95)<300'],
    'http_req_duration{expected_response:true}': ['p(95)<300'],
    unexpected_errors: ['rate<0.005'],
  },
};

// --- helpers -------------------------------------------------------------------

/** A UUIDv7 (time-ordered, as the phones make them). */
function uuidv7() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let now = Date.now();
  for (let i = 5; i >= 0; i -= 1) {
    bytes[i] = now % 256;
    now = Math.floor(now / 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function utcDay(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Counts the answer: 429 is expected and counted apart; any other non-2xx is an error. */
function record(res, name) {
  if (res.status === 429) {
    rateLimited.add(1, { endpoint: name });
    unexpected.add(false, { endpoint: name });
    return false;
  }
  const ok = check(res, { [`${name} 2xx`]: (r) => r.status >= 200 && r.status < 300 });
  unexpected.add(!ok, { endpoint: name });
  return ok;
}

function staffParams(token, name) {
  return {
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    tags: { endpoint: name, name },
  };
}

function signIn() {
  // Better Auth refuses an anonymous sign-in (403) while the request carries
  // the session cookie of the previous one, so each account starts clean.
  http.cookieJar().clear(BASE_URL);
  const res = http.post(`${BASE_URL}/api/auth/sign-in/anonymous`, '{}', {
    headers: { 'content-type': 'application/json' },
    tags: { endpoint: 'sign_in', name: 'sign_in' },
  });
  if (!record(res, 'sign_in')) fail(`anonymous sign-in answered ${res.status}`);
  const token = res.headers['Set-Auth-Token'] || res.headers['set-auth-token'];
  if (!token) fail('no set-auth-token header');
  return token;
}

function post(token, path, body, name) {
  return http.post(`${API}${path}`, JSON.stringify(body), staffParams(token, name));
}

/** Pulls every page from `cursor`; returns the changes, the new cursor and the epoch. */
function pullAll(token, campId, cursor, epoch) {
  const changes = [];
  for (;;) {
    const res = http.get(
      `${API}/sync/pull?campId=${campId}&cursor=${cursor}&epoch=${epoch}`,
      staffParams(token, 'pull'),
    );
    if (!record(res, 'pull')) return { changes, cursor, epoch, ok: false };
    const body = res.json();
    changes.push(...body.changes);
    cursor = body.nextCursor;
    epoch = body.epoch;
    if (!body.hasMore) return { changes, cursor, epoch, ok: true };
  }
}

// --- setup: accounts, demo camps, one ended camp with a published report -------

export function setup() {
  const health = http.get(`${API}/health`, { tags: { endpoint: 'health', name: 'health' } });
  record(health, 'health');

  const accounts = [];
  for (let i = 0; i < CAMPS; i += 1) {
    if (i > 0) sleep(SIGN_IN_GAP_S);
    const started = Date.now();
    const token = signIn();
    if (i === 0) firstDbRequest.add(Date.now() - started);
    const demo = post(token, '/demo/camps', {}, 'demo_create');
    if (!record(demo, 'demo_create')) fail(`demo camp answered ${demo.status}`);
    const campId = demo.json('id');

    const syncStarted = Date.now();
    const initial = pullAll(token, campId, 0, 0);
    if (!initial.ok) fail('initial pull failed');
    initialSync.add(Date.now() - syncStarted);
    const plans = initial.changes
      .filter((c) => c.entity === 'medication_plan' && c.op === 'upsert' && !c.data.asNeeded)
      .map((c) => ({ id: c.data.id, childId: c.data.childId }));
    if (plans.length === 0) fail('the demo camp has no scheduled plans');
    accounts.push({ token, campId, cursor: initial.cursor, epoch: initial.epoch, plans });
  }

  // The parent report needs a camp that has ended: a small regular camp, ended four months ago.
  sleep(SIGN_IN_GAP_S);
  const medic = signIn();
  const campId = uuidv7();
  const camp = post(
    medic,
    '/camps',
    {
      id: campId,
      name: 'Zátěžový test (fiktivní)',
      startsOn: utcDay(-130),
      endsOn: utcDay(-116),
      timezone: 'Europe/Prague',
    },
    'camp_create',
  );
  if (!record(camp, 'camp_create')) fail(`camp answered ${camp.status}`);
  const child = {
    id: uuidv7(),
    campId,
    firstName: 'Tomáš',
    lastName: 'Zkušební',
    birthDate: '2016-05-03',
    groupName: 'Vydry',
    guardianName: 'Petra Zkušební',
    guardianPhone: '+420 777 000 000',
    insurerCode: '111',
    allergies: '',
    chronicConditions: '',
    notes: '',
    departedAt: null,
  };
  const pushed = post(
    medic,
    '/sync/push',
    {
      campId,
      deviceId: uuidv7(),
      mutations: [{ type: 'child.upsert', mutationId: uuidv7(), baseVersion: null, child }],
    },
    'push',
  );
  if (!record(pushed, 'push')) fail(`child push answered ${pushed.status}`);
  const link = post(medic, `/camps/${campId}/parent-links`, { childId: child.id }, 'parent_link');
  if (!record(link, 'parent_link')) fail(`parent link answered ${link.status}`);
  const parentToken = link.json('url').split('#t=')[1];
  const published = post(medic, `/camps/${campId}/reports/publish`, {}, 'publish');
  if (!record(published, 'publish')) fail(`publish answered ${published.status}`);

  return { accounts, parent: { token: parentToken, birthDate: child.birthDate } };
}

// --- scenarios -------------------------------------------------------------------

// Per-VU state: one VU is one phone.
const deviceId = uuidv7();
let state = null;
let iteration = 0;

function round(account) {
  const slotAt = new Date(Date.now() - Math.floor(Math.random() * 6) * 12 * 3600 * 1000);
  slotAt.setUTCMinutes(30, 0, 0);
  return Array.from({ length: ROUND_SIZE }, (_, i) => {
    const plan = account.plans[i % account.plans.length];
    return {
      type: 'dose.record',
      mutationId: uuidv7(),
      dose: {
        id: uuidv7(),
        campId: account.campId,
        childId: plan.childId,
        planId: plan.id,
        slotAt: slotAt.toISOString(),
        status: Math.random() < 0.9 ? 'given' : 'refused',
        note: null,
        recordedAt: new Date().toISOString(),
      },
    };
  });
}

export function device(data) {
  const account = data.accounts[(__VU - 1) % data.accounts.length];
  if (state === null) {
    state = { cursor: account.cursor, epoch: account.epoch };
    sleep(Math.random() * PULL_EVERY_S); // phones do not tick in step
  }
  const started = Date.now();
  const pulled = pullAll(account.token, account.campId, state.cursor, state.epoch);
  if (pulled.ok) state = { cursor: pulled.cursor, epoch: pulled.epoch };

  if (iteration % PUSHES_EVERY_N_PULLS === 0) {
    const res = post(
      account.token,
      '/sync/push',
      { campId: account.campId, deviceId, mutations: round(account) },
      'push',
    );
    if (record(res, 'push')) {
      rejectedMutations.add(res.json('results').filter((r) => r.status === 'rejected').length);
    }
  }
  iteration += 1;
  sleep(Math.max(0, PULL_EVERY_S - (Date.now() - started) / 1000));
}

export function parent(data) {
  const auth = { authorization: `ParentLink ${data.parent.token}` };
  record(http.get(`${BASE_URL}/f`, { tags: { endpoint: 'page', name: 'page_f' } }), 'page');
  record(
    http.get(`${API}/parent/context`, {
      headers: auth,
      tags: { endpoint: 'parent_context', name: 'parent_context' },
    }),
    'parent_context',
  );
  record(http.get(`${BASE_URL}/r`, { tags: { endpoint: 'page', name: 'page_r' } }), 'page');
  record(
    http.post(`${API}/parent/report`, JSON.stringify({ birthDate: data.parent.birthDate }), {
      headers: { ...auth, 'content-type': 'application/json' },
      tags: { endpoint: 'parent_report', name: 'parent_report' },
    }),
    'parent_report',
  );
}

export function health() {
  record(http.get(`${API}/health`, { tags: { endpoint: 'health', name: 'health' } }), 'health');
}
