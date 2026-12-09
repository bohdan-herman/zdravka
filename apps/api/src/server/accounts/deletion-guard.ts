import type { Tx } from '../db/request-context.ts';
import type { AuthContext } from '../auth/session.ts';

/**
 * Open, non-demo camps where the caller is the only active medic (US-22).
 * Deleting the account would leave such a camp without anyone who can manage
 * children, plans or the team. Demo camps expire on their own.
 * Runs under RLS as the caller: they see their own camps and co-members only.
 */
export async function campsBlockingAccountDeletion(tx: Tx, ctx: AuthContext): Promise<string[]> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    select c.id::text as id
    from public.camps c
    join public.camp_members me
      on me.camp_id = c.id and me.user_id = ${ctx.userId}::uuid
     and me.role = 'medic' and me.revoked_at is null
    where c.closed_at is null
      and not c.is_demo
      and not exists (
        select 1 from public.camp_members other
        where other.camp_id = c.id and other.user_id <> me.user_id
          and other.role = 'medic' and other.revoked_at is null)`;
  return rows.map((row) => row.id);
}
