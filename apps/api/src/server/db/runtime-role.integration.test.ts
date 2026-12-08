import { afterAll, describe, expect, it } from 'vitest';
import { testPrisma } from '../../test/db.ts';

/** Threat model T-29: the runtime role cannot bypass RLS, own objects or run DDL. */
describe('runtime role zdravka_app', () => {
  const prisma = testPrisma();
  afterAll(() => prisma.$disconnect());

  it('is the connected role, without superuser or BYPASSRLS', async () => {
    const [role] = await prisma.$queryRaw<{ name: string; superuser: boolean; bypassrls: boolean }[]>`
      select rolname as name, rolsuper as superuser, rolbypassrls as bypassrls
      from pg_roles where rolname = current_user`;
    expect(role).toEqual({ name: 'zdravka_app', superuser: false, bypassrls: false });
  });

  it('owns no tables', async () => {
    const [row] = await prisma.$queryRaw<{ owned: bigint }[]>`
      select count(*) as owned from pg_tables where tableowner = current_user`;
    expect(row?.owned).toBe(0n);
  });

  it('cannot create tables', async () => {
    await expect(prisma.$executeRaw`create table public.not_allowed (id int)`).rejects.toThrow(
      /permission denied/,
    );
  });

  it('cannot read token hashes or the sync counters', async () => {
    await expect(prisma.$queryRaw`select token_hash from public.parent_links`).rejects.toThrow(
      /permission denied/,
    );
    await expect(prisma.$queryRaw`select token_hash from public.camp_invites`).rejects.toThrow(
      /permission denied/,
    );
    await expect(prisma.$queryRaw`select seq from app.camp_sync_counters`).rejects.toThrow(
      /permission denied/,
    );
  });

  it('cannot write the purge log', async () => {
    await expect(prisma.$queryRaw`select count(*) from public.purge_log`).rejects.toThrow(
      /permission denied/,
    );
  });
});
