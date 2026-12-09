import { CampDto, CampListResponse, InviteDto } from '@zdravka/contracts';
import { env, SELF } from 'cloudflare:test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Prisma } from '../generated/prisma/client.ts';
import { api, campWithTeam, newStaff, type Staff } from '../test/api.ts';
import { BASE } from '../test/auth.ts';
import { testPrisma } from '../test/db.ts';
import {
  childInput,
  childUpsert,
  doseInput,
  doseRecord,
  planInput,
  planUpsert,
  pull,
  push,
} from '../test/sync.ts';
import { withRequestContext, type Actor, type Tx } from './db/request-context.ts';
import { sha256 } from './security/tokens.ts';

/**
 * M1.4 — tenant-isolation suite (threat model T-12, T-13, T-32).
 *
 * Two camps, A and B, each with a medic and a leader, and a record in every
 * camp-scoped table of camp B. Then, for every table:
 *   1. directly in Postgres as zdravka_app (RLS only, no application code):
 *      A's medic, A's leader, a parent link of camp A and a transaction
 *      without an actor see none of B's rows and cannot write into B;
 *   2. leaders see no medic-only rows of their own camp;
 *   3. through the API: A cannot list, read or change B's data.
 * Later milestones add their endpoints to the API part.
 */

const CAMP_TABLES = [
  'camps',
  'camp_members',
  'camp_invites',
  'children',
  'medication_plans',
  'dose_events',
  'diary_entries',
  'parent_links',
  'parent_submissions',
  'submission_reviews',
  'child_documents',
  'applied_mutations',
  'sync_changes',
  'audit_events',
] as const;
type CampTable = (typeof CAMP_TABLES)[number];

/** Rows a leader must never see, even in their own camp (T-13). */
const MEDIC_ONLY_TABLES: CampTable[] = [
  'camp_invites',
  'parent_links',
  'parent_submissions',
  'submission_reviews',
  'child_documents',
];

const campColumn = (table: CampTable) => (table === 'camps' ? 'id' : 'camp_id');

async function countInCamp(tx: Tx, table: CampTable, campId: string): Promise<number> {
  // Table and column names come from the constant list above, never from input.
  const rows = await tx.$queryRaw<{ n: number }[]>(
    Prisma.sql`select count(*)::int as n from ${Prisma.raw(`public.${table}`)}
               where ${Prisma.raw(campColumn(table))} = ${campId}::uuid`,
  );
  return rows[0]?.n ?? -1;
}

type Seeded = {
  campId: string;
  medic: Staff;
  leader: Staff;
  childId: string;
  planId: string;
  linkId: string;
  submissionId: string;
};

/** One row in every camp-scoped table, written under RLS as the camp's own actors. */
async function seedCamp(prisma: ReturnType<typeof testPrisma>): Promise<Seeded> {
  const { camp, medic, leader } = await campWithTeam();
  const asMedic: Actor = { kind: 'member', userId: medic.userId };
  const ids = {
    child: crypto.randomUUID(),
    plan: crypto.randomUUID(),
    link: crypto.randomUUID(),
    submission: crypto.randomUUID(),
    device: crypto.randomUUID(),
    document: crypto.randomUUID(),
  };

  await withRequestContext(prisma, asMedic, async (tx) => {
    await tx.$executeRaw`
      insert into public.children (id, camp_id, first_name, last_name, birth_date, created_by_id)
      values (${ids.child}::uuid, ${camp.id}::uuid, 'Tomáš', 'Novák', '2015-03-02', ${medic.userId}::uuid)`;
    await tx.$executeRaw`
      insert into public.medication_plans (id, camp_id, child_id, drug_name, dose_text, route, schedule_times, starts_on)
      values (${ids.plan}::uuid, ${camp.id}::uuid, ${ids.child}::uuid, 'Zyrtec', '1 tableta', 'oral', array['07:30'], '2026-07-11')`;
    await tx.$executeRaw`
      insert into public.dose_events (id, camp_id, child_id, plan_id, slot_at, status, recorded_by_id, recorded_by_name, device_id, recorded_at)
      values (gen_random_uuid(), ${camp.id}::uuid, ${ids.child}::uuid, ${ids.plan}::uuid, now(), 'given',
              ${medic.userId}::uuid, 'Tereza', ${ids.device}::uuid, now())`;
    await tx.$executeRaw`
      insert into public.diary_entries (id, camp_id, child_id, kind, occurred_at, summary, recorded_by_id, recorded_by_name, device_id, recorded_at, parent_visible)
      values (gen_random_uuid(), ${camp.id}::uuid, ${ids.child}::uuid, 'observation', now(), 'Bolí ho břicho',
              ${medic.userId}::uuid, 'Tereza', ${ids.device}::uuid, now(), false)`;
    await tx.$executeRaw`
      insert into public.parent_links (id, camp_id, child_id, token_hash, created_by_id, expires_at)
      values (${ids.link}::uuid, ${camp.id}::uuid, ${ids.child}::uuid, ${await sha256(crypto.randomUUID())},
              ${medic.userId}::uuid, now() + interval '30 days')`;
    await tx.$executeRaw`
      insert into public.child_documents (id, camp_id, child_id, kind, object_key, content_type, byte_size, sha256, uploaded_by_user_id)
      values (${ids.document}::uuid, ${camp.id}::uuid, ${ids.child}::uuid, 'health_certificate',
              ${`camps/${camp.id}/children/${ids.child}/${ids.document}`}, 'image/jpeg', 1000,
              ${await sha256('file')}, ${medic.userId}::uuid)`;
    await tx.$executeRaw`
      insert into public.devices (id, user_id, platform, app_version) values (${ids.device}::uuid, ${medic.userId}::uuid, 'android', '0.1.0')`;
    await tx.$executeRaw`
      insert into public.applied_mutations (mutation_id, camp_id, user_id, device_id, result)
      values (gen_random_uuid(), ${camp.id}::uuid, ${medic.userId}::uuid, ${ids.device}::uuid, '{"status":"applied"}')`;
  });
  await withRequestContext(
    prisma,
    { kind: 'parent', parentLinkId: ids.link },
    (tx) =>
      tx.$executeRaw`
      insert into public.parent_submissions (id, camp_id, child_id, parent_link_id, kind, payload, client_submission_id)
      values (${ids.submission}::uuid, ${camp.id}::uuid, ${ids.child}::uuid, ${ids.link}::uuid, 'update', '{}', gen_random_uuid())`,
  );
  await withRequestContext(
    prisma,
    asMedic,
    (tx) =>
      tx.$executeRaw`
      insert into public.submission_reviews (id, camp_id, submission_id, outcome, reviewed_by_id, reviewed_by_name, device_id, recorded_at)
      values (gen_random_uuid(), ${camp.id}::uuid, ${ids.submission}::uuid, 'accepted', ${medic.userId}::uuid, 'Tereza',
              ${ids.device}::uuid, now())`,
  );

  return {
    campId: camp.id,
    medic,
    leader,
    childId: ids.child,
    planId: ids.plan,
    linkId: ids.link,
    submissionId: ids.submission,
  };
}

/** Audit rows of camp B, as B's medic sees them: an attack from camp A must add none. */
async function auditCount(camp: Seeded): Promise<number> {
  const prisma = testPrisma();
  try {
    return await withRequestContext(prisma, { kind: 'member', userId: camp.medic.userId }, (tx) =>
      tx.auditEvent.count({ where: { campId: camp.campId } }),
    );
  } finally {
    await prisma.$disconnect();
  }
}

describe('tenant isolation (M1.4)', () => {
  const prisma = testPrisma(2);
  let a: Seeded;
  let b: Seeded;

  beforeAll(async () => {
    a = await seedCamp(prisma);
    b = await seedCamp(prisma);
  });
  afterAll(() => prisma.$disconnect());

  describe('in Postgres as zdravka_app (RLS alone)', () => {
    const actors = (): [string, Actor][] => [
      ["camp A's medic", { kind: 'member', userId: a.medic.userId }],
      ["camp A's leader", { kind: 'member', userId: a.leader.userId }],
      ['a parent link of camp A', { kind: 'parent', parentLinkId: a.linkId }],
    ];

    it("every seeded table has rows in camp B for B's medic", async () => {
      // sync_changes is filled by the capture triggers (M2.2).
      for (const table of CAMP_TABLES) {
        const n = await withRequestContext(prisma, { kind: 'member', userId: b.medic.userId }, (tx) =>
          countInCamp(tx, table, b.campId),
        );
        expect(n, table).toBeGreaterThan(0);
      }
    });

    it.each(CAMP_TABLES)("no other actor sees camp B's %s", async (table) => {
      for (const [name, actor] of actors()) {
        const n = await withRequestContext(prisma, actor, (tx) => countInCamp(tx, table, b.campId));
        expect(n, name).toBe(0);
      }
    });

    it('a transaction without an actor sees nothing at all', async () => {
      await prisma.$transaction(async (tx) => {
        for (const table of [...CAMP_TABLES, 'profiles', 'devices', 'purge_log'] as const) {
          if (table === 'purge_log') {
            await expect(tx.$queryRaw`select count(*) from public.purge_log`).rejects.toThrow(
              /permission denied/,
            );
            continue;
          }
          const rows = await tx.$queryRaw<{ n: number }[]>(
            Prisma.sql`select count(*)::int as n from ${Prisma.raw(`public.${table}`)}`,
          );
          expect(rows[0]?.n, table).toBe(0);
        }
      });
    });

    it.each(MEDIC_ONLY_TABLES)("a leader does not see their own camp's %s", async (table) => {
      const n = await withRequestContext(prisma, { kind: 'member', userId: a.leader.userId }, (tx) =>
        countInCamp(tx, table, a.campId),
      );
      expect(n).toBe(0);
    });

    it("a parent link sees only its own child's records, never hidden diary entries", async () => {
      await withRequestContext(prisma, { kind: 'parent', parentLinkId: a.linkId }, async (tx) => {
        expect(await countInCamp(tx, 'children', a.campId)).toBe(1);
        expect(await countInCamp(tx, 'diary_entries', a.campId)).toBe(0); // seeded with parent_visible = false
        expect(await countInCamp(tx, 'camps', a.campId)).toBe(0);
        expect(await countInCamp(tx, 'camp_members', a.campId)).toBe(0);
      });
    });

    it('app.parent_camp() answers only for a valid link of this request (M-4)', async () => {
      const campName = (tx: Tx) => tx.$queryRaw<{ name: string }[]>`select name from app.parent_camp()`;
      await prisma.$transaction(async (tx) => expect(await campName(tx)).toEqual([]));
      const own = await withRequestContext(prisma, { kind: 'parent', parentLinkId: a.linkId }, campName);
      expect(own).toHaveLength(1);

      // A revoked link of camp A gets nothing, although the row still names the camp.
      const revoked = crypto.randomUUID();
      await withRequestContext(prisma, { kind: 'member', userId: a.medic.userId }, async (tx) => {
        await tx.$executeRaw`
          insert into public.parent_links (id, camp_id, child_id, token_hash, created_by_id, expires_at, revoked_at)
          values (${revoked}::uuid, ${a.campId}::uuid, ${a.childId}::uuid, ${await sha256(crypto.randomUUID())},
                  ${a.medic.userId}::uuid, now() + interval '30 days', now())`;
      });
      expect(await withRequestContext(prisma, { kind: 'parent', parentLinkId: revoked }, campName)).toEqual(
        [],
      );

      // Camp B's link sees camp B only: the two answers differ.
      const other = await withRequestContext(
        prisma,
        { kind: 'parent', parentLinkId: b.linkId },
        (tx) =>
          tx.$queryRaw<{ starts_on: Date; name: string }[]>`select name, starts_on from app.parent_camp()`,
      );
      expect(other).toHaveLength(1);
    });

    it("camp B's medic push tokens are out of reach from camp A (M-4)", async () => {
      await withRequestContext(
        prisma,
        { kind: 'member', userId: b.medic.userId },
        (tx) =>
          tx.$executeRaw`update public.devices set push_token = ${`ExponentPushToken[${b.campId}]`}, push_enabled = true
                       where user_id = ${b.medic.userId}::uuid`,
      );
      const tokens = (tx: Tx) =>
        tx.$queryRaw<
          { push_token: string }[]
        >`select push_token from app.camp_medic_push_tokens(${b.campId}::uuid)`;
      expect(
        await withRequestContext(prisma, { kind: 'parent', parentLinkId: b.linkId }, tokens),
      ).toHaveLength(1);
      for (const [, actor] of actors()) {
        expect(await withRequestContext(prisma, actor, tokens)).toEqual([]);
      }
      await prisma.$transaction(async (tx) => expect(await tokens(tx)).toEqual([]));
    });

    it("profiles of camp B's team are invisible to camp A", async () => {
      const visible = await withRequestContext(prisma, { kind: 'member', userId: a.medic.userId }, (tx) =>
        tx.profile.findMany({
          where: { id: { in: [b.medic.userId, b.leader.userId] } },
          select: { id: true },
        }),
      );
      expect(visible).toEqual([]);
    });

    it('devices of another user are invisible, even in the same camp', async () => {
      const n = await withRequestContext(prisma, { kind: 'member', userId: a.leader.userId }, (tx) =>
        tx.device.count({ where: { userId: a.medic.userId } }),
      );
      expect(n).toBe(0);
    });

    const writes: [string, (tx: Tx) => Promise<unknown>][] = [
      [
        'insert a child into camp B',
        (tx) => tx.$executeRaw`
          insert into public.children (id, camp_id, first_name, last_name, birth_date)
          values (gen_random_uuid(), ${b.campId}::uuid, 'X', 'Y', '2015-01-01')`,
      ],
      [
        'record a dose in camp B',
        (tx) => tx.$executeRaw`
          insert into public.dose_events (id, camp_id, child_id, plan_id, status, recorded_by_id, recorded_by_name, device_id, recorded_at)
          values (gen_random_uuid(), ${b.campId}::uuid, ${b.childId}::uuid, ${b.planId}::uuid, 'given',
                  ${a.medic.userId}::uuid, 'X', gen_random_uuid(), now())`,
      ],
      [
        'append a diary entry in camp B',
        (tx) => tx.$executeRaw`
          insert into public.diary_entries (id, camp_id, child_id, kind, occurred_at, summary, recorded_by_id, recorded_by_name, device_id, recorded_at)
          values (gen_random_uuid(), ${b.campId}::uuid, ${b.childId}::uuid, 'observation', now(), 'x',
                  ${a.medic.userId}::uuid, 'X', gen_random_uuid(), now())`,
      ],
      [
        'create an invite to camp B',
        (tx) => tx.$executeRaw`
          insert into public.camp_invites (camp_id, role, token_hash, created_by_id, expires_at)
          values (${b.campId}::uuid, 'medic', ${new Uint8Array(32)}, ${a.medic.userId}::uuid, now() + interval '1 day')`,
      ],
      [
        'write an audit event into camp B',
        (tx) => tx.$executeRaw`
          insert into public.audit_events (camp_id, action, actor_user_id)
          values (${b.campId}::uuid, 'member_invited', ${a.medic.userId}::uuid)`,
      ],
    ];

    it.each(writes)('camp A cannot %s', async (_, write) => {
      await expect(
        withRequestContext(prisma, { kind: 'member', userId: a.medic.userId }, write),
      ).rejects.toThrow();
    });

    it("updates and deletes of camp B's rows touch nothing", async () => {
      const changed = await withRequestContext(
        prisma,
        { kind: 'member', userId: a.medic.userId },
        async (tx) => [
          await tx.$executeRaw`update public.camps set name = 'x' where id = ${b.campId}::uuid`,
          await tx.$executeRaw`update public.children set first_name = 'x' where camp_id = ${b.campId}::uuid`,
          await tx.$executeRaw`delete from public.children where camp_id = ${b.campId}::uuid`,
          await tx.$executeRaw`update public.camp_members set role = 'leader' where camp_id = ${b.campId}::uuid`,
          await tx.$executeRaw`update public.parent_links set revoked_at = now() where camp_id = ${b.campId}::uuid`,
        ],
      );
      expect(changed).toEqual([0, 0, 0, 0, 0]);
    });

    it('a leader cannot change medic-only rows of their own camp', async () => {
      const changed = await withRequestContext(
        prisma,
        { kind: 'member', userId: a.leader.userId },
        async (tx) => [
          await tx.$executeRaw`update public.camps set name = 'x' where id = ${a.campId}::uuid`,
          await tx.$executeRaw`update public.children set first_name = 'x' where camp_id = ${a.campId}::uuid`,
          await tx.$executeRaw`update public.camp_members set role = 'medic' where camp_id = ${a.campId}::uuid`,
        ],
      );
      expect(changed).toEqual([0, 0, 0]);
    });

    it('a medic cannot rewrite server-owned columns of their own camp (L-5)', async () => {
      for (const statement of [
        Prisma.sql`update public.camps set is_demo = true where id = ${a.campId}::uuid`,
        Prisma.sql`update public.camps set purge_after = '9999-01-01' where id = ${a.campId}::uuid`,
        Prisma.sql`update public.child_documents set object_key = 'camps/x' where camp_id = ${a.campId}::uuid`,
      ]) {
        await expect(
          withRequestContext(prisma, { kind: 'member', userId: a.medic.userId }, (tx) =>
            tx.$executeRaw(statement),
          ),
        ).rejects.toThrow(/permission denied/);
      }
      // An object key that is not derived from its row is refused even on insert.
      await expect(
        withRequestContext(
          prisma,
          { kind: 'member', userId: a.medic.userId },
          async (tx) =>
            tx.$executeRaw`
            insert into public.child_documents (id, camp_id, child_id, kind, object_key, content_type, byte_size, sha256, uploaded_by_user_id)
            values (gen_random_uuid(), ${a.campId}::uuid, ${a.childId}::uuid, 'other',
                    ${`camps/${b.campId}/children/${b.childId}/x`}, 'image/jpeg', 10,
                    ${await sha256('x')}, ${a.medic.userId}::uuid)`,
        ),
      ).rejects.toThrow(/child_documents_object_key_ck|check constraint/);
    });

    it('append-only records cannot be updated or deleted, not even by their medic', async () => {
      for (const statement of [
        Prisma.sql`update public.dose_events set note = 'x' where camp_id = ${a.campId}::uuid`,
        Prisma.sql`delete from public.diary_entries where camp_id = ${a.campId}::uuid`,
      ]) {
        await expect(
          withRequestContext(prisma, { kind: 'member', userId: a.medic.userId }, (tx) =>
            tx.$executeRaw(statement),
          ),
        ).rejects.toThrow();
      }
    });
  });

  describe('through the API', () => {
    it("camp A's medic can neither list nor read camp B", async () => {
      const list = await api(a.medic, 'GET', '/camps');
      expect(CampListResponse.parse(await list.json()).camps.map((c) => c.id)).not.toContain(b.campId);
      for (const path of [`/camps/${b.campId}`, `/camps/${b.campId}/members`]) {
        expect((await api(a.medic, 'GET', path)).status, path).toBe(403);
      }
    });

    it("camp A's medic cannot invite to, or manage the team of, camp B", async () => {
      expect((await api(a.medic, 'POST', `/camps/${b.campId}/invites`, { role: 'medic' })).status).toBe(403);
      const memberId = await withRequestContext(
        prisma,
        { kind: 'member', userId: b.medic.userId },
        async (tx) => {
          const member = await tx.campMember.findFirstOrThrow({
            where: { campId: b.campId, userId: b.medic.userId },
          });
          return member.id;
        },
      );
      expect(
        (await api(a.medic, 'PATCH', `/camps/${b.campId}/members/${memberId}`, { revoked: true })).status,
      ).toBe(403);
      expect(
        (await api(a.medic, 'PATCH', `/camps/${a.campId}/members/${memberId}`, { revoked: true })).status,
      ).toBe(404);
    });

    it('a stranger without a camp is refused everywhere', async () => {
      const stranger = await newStaff();
      expect((await api(stranger, 'GET', `/camps/${a.campId}`)).status).toBe(403);
      expect((await api(stranger, 'GET', `/camps/${a.campId}/members`)).status).toBe(403);
      expect((await api(stranger, 'GET', `/sync/pull?campId=${a.campId}&cursor=0&epoch=0`)).status).toBe(403);
    });

    it("camp A's members can neither pull nor push camp B (M2)", async () => {
      for (const who of [a.medic, a.leader]) {
        expect((await api(who, 'GET', `/sync/pull?campId=${b.campId}&cursor=0&epoch=0`)).status).toBe(403);
        const res = await api(who, 'POST', '/sync/push', {
          campId: b.campId,
          deviceId: crypto.randomUUID(),
          mutations: [childUpsert(childInput(b.campId))],
        });
        expect(res.status).toBe(403);
      }
    });

    it("camp A's medic cannot write into camp B through camp A's push", async () => {
      const plan = { ...planInput(a.campId, b.childId), id: crypto.randomUUID() };
      const results = await push(a.medic, a.campId, [
        planUpsert(plan),
        doseRecord(doseInput({ ...plan, id: b.planId })),
        childUpsert({ ...childInput(a.campId), id: b.childId }),
      ]);
      expect(results.map((r) => (r.status === 'rejected' ? r.code : r.status))).toEqual([
        'not_found',
        'not_found',
        'id_taken',
      ]);
    });

    it("camp A's medic can neither read, upload nor announce camp B's documents (M6, M-4)", async () => {
      const docB = await withRequestContext(prisma, { kind: 'member', userId: b.medic.userId }, (tx) =>
        tx.childDocument.findFirstOrThrow({
          where: { campId: b.campId },
          select: { id: true, objectKey: true, status: true },
        }),
      );
      const auditBefore = await auditCount(b);

      expect((await api(a.medic, 'GET', `/files/${docB.id}`)).status).toBe(404);
      const put = await SELF.fetch(`${BASE}/api/v1/files/${docB.id}`, {
        method: 'PUT',
        headers: {
          authorization: `Bearer ${a.medic.token}`,
          'cf-connecting-ip': a.medic.ip,
          'content-type': 'image/jpeg',
          'x-content-sha256': '0'.repeat(64),
        },
        body: new Uint8Array(1000),
      });
      expect(put.status).toBe(404);
      const announce = await api(a.medic, 'POST', `/camps/${b.campId}/documents`, {
        id: crypto.randomUUID(),
        childId: b.childId,
        kind: 'other',
        contentType: 'image/jpeg',
        byteSize: 10,
        sha256: 'a'.repeat(64),
      });
      expect(announce.status).toBe(403);

      expect(await env.FILES.head(docB.objectKey)).toBeNull();
      const after = await withRequestContext(prisma, { kind: 'member', userId: b.medic.userId }, (tx) =>
        tx.childDocument.count({ where: { campId: b.campId } }),
      );
      expect(after).toBe(1);
      expect(await auditCount(b)).toBe(auditBefore);
    });

    it("camp A's medic can neither publish camp B's reports nor revoke its invites (M5, M6, M-4)", async () => {
      const created = await api(b.medic, 'POST', `/camps/${b.campId}/invites`, { role: 'leader' });
      const inviteB = InviteDto.parse(await created.json());
      const auditBefore = await auditCount(b);

      expect((await api(a.medic, 'POST', `/camps/${b.campId}/reports/publish`, {})).status).toBe(403);
      expect((await api(a.medic, 'POST', `/camps/${b.campId}/invites/${inviteB.id}/revoke`, {})).status).toBe(
        403,
      );
      expect((await api(a.medic, 'POST', `/camps/${a.campId}/invites/${inviteB.id}/revoke`, {})).status).toBe(
        404,
      );

      const campB = CampDto.parse(await (await api(b.medic, 'GET', `/camps/${b.campId}`)).json());
      expect(campB.reportsPublishedAt).toBeNull();
      const invite = await withRequestContext(prisma, { kind: 'member', userId: b.medic.userId }, (tx) =>
        tx.campInvite.findUniqueOrThrow({ where: { id: inviteB.id }, select: { revokedAt: true } }),
      );
      expect(invite.revokedAt).toBeNull();
      expect(await auditCount(b)).toBe(auditBefore);
    });

    it("a leader's pull never carries medic-only changes", async () => {
      const medicOnly: string[] = ['parent_link', 'parent_submission', 'submission_review', 'child_document'];
      const page = await pull(a.leader, a.campId);
      expect(page.role).toBe('leader');
      expect(page.changes.filter((c) => medicOnly.includes(c.entity))).toEqual([]);
    });
  });
});
