import {
  ChildDto,
  CreateCampRequest,
  PullQuery,
  PullResponse,
  PushRequest,
  PushResponse,
  type ChildInput,
  type Mutation,
  type PlanInput,
} from '@zdravka/contracts';
import { MemorySyncStore, nextEdit, syncCamp, SyncHttpError, type SyncTransport } from '@zdravka/domain';
import fc from 'fast-check';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ApiError } from '../../http/errors.ts';
import { newStaff, type Staff } from '../../test/api.ts';
import { testPrisma } from '../../test/db.ts';
import { childInput, doseInput, injuryInput, newId, planInput } from '../../test/sync.ts';
import type { AuthContext } from '../auth/session.ts';
import { createCamp } from '../camps/camps.ts';
import { createInvite, redeemInvite } from '../camps/invites.ts';
import { withRequestContext } from '../db/request-context.ts';
import { pullChanges } from './pull.ts';
import { pushMutations } from './push.ts';

/**
 * M2.7 — the sync protocol under random interleavings (ADR-0008 § Tests).
 * Two medics' phones write offline and sync in random order; any push may
 * be committed while its answer is lost. Afterwards both phones and a fresh
 * observer hold exactly the server's state, every created record exists
 * once, and the only problems are conflicts of concurrent edits.
 *
 * The transport calls the real data layer (push/pull in a request
 * transaction as zdravka_app against Postgres) with the same zod parsing on
 * both sides as over HTTP; it skips only the HTTP glue, whose rate limits
 * would otherwise throttle 1,000 runs.
 */

const RUNS = 1_000;

const prisma = testPrisma(4);

function dataLayerTransport(ctx: AuthContext, loseAnswer: () => boolean): SyncTransport {
  const asCaller = <T>(fn: Parameters<typeof withRequestContext<T>>[2]) =>
    withRequestContext(prisma, { kind: 'member', userId: ctx.userId }, fn).catch((error: unknown) => {
      if (error instanceof ApiError) throw new SyncHttpError(error.status, error.code);
      throw error;
    });
  return {
    async push(request) {
      const parsed = PushRequest.parse(request);
      const answer = PushResponse.parse(
        JSON.parse(JSON.stringify(await asCaller((tx) => pushMutations(tx, ctx, parsed)))),
      );
      if (loseAnswer()) throw new Error('answer lost after commit');
      return answer;
    },
    async pull(query) {
      const parsed = PullQuery.parse(query);
      return PullResponse.parse(
        JSON.parse(JSON.stringify(await asCaller((tx) => pullChanges(tx, ctx, parsed)))),
      );
    },
  };
}

type Phone = { name: 'A' | 'B'; ctx: AuthContext; store: MemorySyncStore; deviceId: string };

type Command =
  | { phone: 0 | 1; op: 'newChild' }
  | { phone: 0 | 1; op: 'editChild'; pick: number; notes: string }
  | { phone: 0 | 1; op: 'dose'; pick: number; status: 'given' | 'refused' | 'absent' }
  | { phone: 0 | 1; op: 'diary'; pick: number }
  | { phone: 0 | 1; op: 'sync'; loseAnswer: boolean };

const phoneArb = fc.constantFrom<0 | 1>(0, 1);
const commandArb: fc.Arbitrary<Command> = fc.oneof(
  fc.record({ phone: phoneArb, op: fc.constant('newChild' as const) }),
  fc.record({
    phone: phoneArb,
    op: fc.constant('editChild' as const),
    pick: fc.nat(),
    notes: fc.string({ maxLength: 20 }),
  }),
  fc.record({
    phone: phoneArb,
    op: fc.constant('dose' as const),
    pick: fc.nat(),
    status: fc.constantFrom('given' as const, 'refused' as const, 'absent' as const),
  }),
  fc.record({ phone: phoneArb, op: fc.constant('diary' as const), pick: fc.nat() }),
  fc.record({ phone: phoneArb, op: fc.constant('sync' as const), loseAnswer: fc.boolean() }),
);

function pickFrom<T>(values: readonly T[], pick: number): T | undefined {
  return values.length === 0 ? undefined : values[pick % values.length];
}

function write(phone: Phone, campId: string, mutation: Mutation, row: unknown) {
  phone.store.write(campId, mutation, row);
}

function children(phone: Phone, campId: string): ChildDto[] {
  return [...phone.store.rows(campId, 'child').values()].map((row) => ChildDto.parse(row));
}

function plans(phone: Phone, campId: string): PlanInput[] {
  return [...phone.store.rows(campId, 'medication_plan').values()] as PlanInput[];
}

async function syncUntilQuiet(phone: Phone, campId: string) {
  // A lost answer leaves the outbox as it was; the retry gets the stored results.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await syncCamp(
        phone.store,
        dataLayerTransport(phone.ctx, () => false),
        campId,
        phone.deviceId,
      );
      return;
    } catch {
      // retried
    }
  }
  throw new Error(`phone ${phone.name} did not settle`);
}

/** A Better Auth anonymous user, written directly (the profile comes from the trigger). */
function anonymousUser() {
  const id = newId();
  return prisma.user.create({
    data: { id, name: 'Zdravotník', email: `${id}@anonymous.invalid`, isAnonymous: true },
    select: { id: true },
  });
}

describe('sync protocol under random interleavings (M2.7)', () => {
  let medicB: Staff;

  beforeAll(async () => {
    medicB = await newStaff();
  });
  afterAll(() => prisma.$disconnect());

  it(`converges with no lost or duplicated record (${RUNS} runs)`, { timeout: 30 * 60_000 }, async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(commandArb, { minLength: 1, maxLength: 25 }), async (commands) => {
        // Each run's camp has its own creating medic and network: each may create only 10 camps a day (M-2, N-2).
        const ctxA = { userId: (await anonymousUser()).id };
        const ctxB = { userId: medicB.userId };
        const campInput = CreateCampRequest.parse({
          id: newId(),
          name: 'Vlastnosti',
          startsOn: '2026-07-11',
          endsOn: '2026-07-25',
        });
        const campId = (
          await withRequestContext(prisma, { kind: 'member', userId: ctxA.userId }, (tx) =>
            createCamp(
              tx,
              ctxA,
              campInput,
              crypto.getRandomValues(new Uint8Array(32)),
              new Date('2026-07-01T08:00:00Z'),
            ),
          )
        ).id;
        const { token } = await withRequestContext(prisma, { kind: 'member', userId: ctxA.userId }, (tx) =>
          createInvite(tx, ctxA, campId, { role: 'medic' }),
        );
        await withRequestContext(prisma, { kind: 'member', userId: ctxB.userId }, (tx) =>
          redeemInvite(tx, ctxB, token, false),
        );

        const phones: [Phone, Phone] = [
          { name: 'A', ctx: ctxA, store: new MemorySyncStore(), deviceId: newId() },
          { name: 'B', ctx: ctxB, store: new MemorySyncStore(), deviceId: newId() },
        ];
        const created = { doses: new Set<string>(), diary: new Set<string>(), children: new Set<string>() };

        // A starts with one child and one plan; both phones sync once.
        const first: ChildInput = childInput(campId);
        const firstPlan = planInput(campId, first.id);
        write(
          phones[0],
          campId,
          { type: 'child.upsert', mutationId: newId(), baseVersion: null, child: first },
          { ...first, version: 1 },
        );
        write(
          phones[0],
          campId,
          { type: 'plan.upsert', mutationId: newId(), baseVersion: null, plan: firstPlan },
          { ...firstPlan, version: 1 },
        );
        created.children.add(first.id);
        await syncUntilQuiet(phones[0], campId);
        await syncUntilQuiet(phones[1], campId);

        for (const command of commands) {
          const phone = phones[command.phone];
          switch (command.op) {
            case 'newChild': {
              const child = childInput(campId);
              const plan = planInput(campId, child.id);
              write(
                phone,
                campId,
                { type: 'child.upsert', mutationId: newId(), baseVersion: null, child },
                { ...child, version: 1 },
              );
              write(
                phone,
                campId,
                { type: 'plan.upsert', mutationId: newId(), baseVersion: null, plan },
                { ...plan, version: 1 },
              );
              created.children.add(child.id);
              break;
            }
            case 'editChild': {
              const child = pickFrom(children(phone, campId), command.pick);
              if (!child) break;
              const { version: localVersion, ...input } = child;
              const { baseVersion, version } = nextEdit(localVersion);
              const edited = { ...input, notes: command.notes.replace(/[\p{Cc}]/gu, '') };
              write(
                phone,
                campId,
                { type: 'child.upsert', mutationId: newId(), baseVersion, child: edited },
                { ...edited, version },
              );
              break;
            }
            case 'dose': {
              const plan = pickFrom(plans(phone, campId), command.pick);
              if (!plan) break;
              const dose = doseInput(plan, { status: command.status });
              write(phone, campId, { type: 'dose.record', mutationId: newId(), dose }, dose);
              created.doses.add(dose.id);
              break;
            }
            case 'diary': {
              const child = pickFrom(children(phone, campId), command.pick);
              if (!child) break;
              const entry = injuryInput(campId, child.id);
              write(phone, campId, { type: 'diary.append', mutationId: newId(), entry }, entry);
              created.diary.add(entry.id);
              break;
            }
            case 'sync': {
              let lost = command.loseAnswer;
              const transport = dataLayerTransport(phone.ctx, () => {
                const loseNow = lost;
                lost = false;
                return loseNow;
              });
              await syncCamp(phone.store, transport, campId, phone.deviceId).catch(() => undefined);
              break;
            }
          }
        }

        // Settle: each phone pushes, then each pulls what the other pushed.
        await syncUntilQuiet(phones[0], campId);
        await syncUntilQuiet(phones[1], campId);
        await syncUntilQuiet(phones[0], campId);
        const observer: Phone = { name: 'A', ctx: ctxA, store: new MemorySyncStore(), deviceId: newId() };
        await syncUntilQuiet(observer, campId);

        for (const phone of phones) {
          expect(phone.store.outbox(campId)).toEqual([]);
          for (const entity of [
            'camp',
            'camp_member',
            'child',
            'medication_plan',
            'dose_event',
            'diary_entry',
          ]) {
            expect(Object.fromEntries(phone.store.rows(campId, entity)), `${phone.name} ${entity}`).toEqual(
              Object.fromEntries(observer.store.rows(campId, entity)),
            );
          }
          // Only concurrent edits of a child may conflict; nothing valid is rejected.
          expect(
            phone.store
              .problems(campId)
              .every((p) => p.status === 'conflict' && p.mutation.type === 'child.upsert'),
          ).toBe(true);
        }
        expect(new Set(observer.store.rows(campId, 'dose_event').keys())).toEqual(created.doses);
        expect(new Set(observer.store.rows(campId, 'diary_entry').keys())).toEqual(created.diary);
        expect(new Set(observer.store.rows(campId, 'child').keys())).toEqual(created.children);

        const serverCounts = await withRequestContext(
          prisma,
          { kind: 'member', userId: ctxA.userId },
          async (tx) => ({
            doses: await tx.doseEvent.count({ where: { campId } }),
            diary: await tx.diaryEntry.count({ where: { campId } }),
          }),
        );
        expect(serverCounts).toEqual({ doses: created.doses.size, diary: created.diary.size });
      }),
      { numRuns: RUNS },
    );
  });
});
