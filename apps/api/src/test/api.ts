import { CampDto, InviteDto, type CreateCampRequest } from '@zdravka/contracts';
import { SELF } from 'cloudflare:test';
import { BASE, signInAnonymously } from './auth.ts';

let ipCounter = 0;

/** A fresh documentation-range IP per caller, so RL_AUTH (5/min per IP) never trips across tests. */
export function nextIp(): string {
  ipCounter += 1;
  return `192.0.2.${(ipCounter % 250) + 1}`;
}

export type Staff = { token: string; userId: string; ip: string };

export async function newStaff(): Promise<Staff> {
  const ip = nextIp();
  const { token, user } = await signInAnonymously(ip);
  return { token, userId: user.id, ip };
}

export function api(
  who: Staff | null,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
) {
  return SELF.fetch(`${BASE}/api/v1${path}`, {
    method,
    headers: {
      ...(who ? { authorization: `Bearer ${who.token}`, 'cf-connecting-ip': who.ip } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

/** A UTC calendar date `days` from today. */
export function utcDay(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * A camp that ended about four months ago: within the creation window
 * (a year back, L-6) whenever the tests run, and its reports can be published.
 */
export function campInput(overrides: Partial<CreateCampRequest> = {}): CreateCampRequest {
  return {
    id: crypto.randomUUID(),
    name: 'Bobří řeka 2026',
    startsOn: utcDay(-130),
    endsOn: utcDay(-116),
    timezone: 'Europe/Prague',
    ...overrides,
  };
}

export async function createCamp(who: Staff, overrides: Partial<CreateCampRequest> = {}): Promise<CampDto> {
  const res = await api(who, 'POST', '/camps', campInput(overrides));
  if (res.status !== 201) throw new Error(`create camp failed with ${res.status}`);
  return CampDto.parse(await res.json());
}

export async function invite(who: Staff, campId: string, role: 'medic' | 'leader'): Promise<InviteDto> {
  const res = await api(who, 'POST', `/camps/${campId}/invites`, { role });
  if (res.status !== 201) throw new Error(`invite failed with ${res.status}`);
  return InviteDto.parse(await res.json());
}

/** A camp with a medic and a leader who joined by invite. */
export async function campWithTeam(overrides: Partial<CreateCampRequest> = {}) {
  const medic = await newStaff();
  const leader = await newStaff();
  const camp = await createCamp(medic, overrides);
  const { token } = await invite(medic, camp.id, 'leader');
  const res = await api(leader, 'POST', '/invites/redeem', { token });
  if (res.status !== 200) throw new Error(`redeem failed with ${res.status}`);
  return { camp, medic, leader };
}
