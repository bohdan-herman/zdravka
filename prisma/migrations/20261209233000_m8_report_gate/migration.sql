-- M8 fix H-2 — the report's birth-date gate counts failures per link.
-- The birth date is the second factor of the parent report (T-22). Rate
-- limits alone allowed a link holder to walk the calendar over a few days.
-- Now every wrong date is counted on the link and audited, and five wrong
-- dates within 24 hours lock the report for that link for good: the medic
-- sees the lock in the link status and sends a new link.
-- The counter is written only by app.check_report_birth_date() (SECURITY
-- DEFINER, scoped to the request's own valid link); zdravka_app has no grant
-- on these columns, so a request cannot reset them.

-- AlterEnum
ALTER TYPE "audit_action" ADD VALUE 'report_birth_date_failed';

-- AlterTable
ALTER TABLE "parent_links" ADD COLUMN     "report_failures" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "report_failures_since" TIMESTAMPTZ(6),
ADD COLUMN     "report_locked_at" TIMESTAMPTZ(6);

alter table public.parent_links
  add constraint parent_links_report_failures_ck check (report_failures between 0 and 5);

-- The medic's devices read the lock from the link row (sync); nothing else.
grant select (report_locked_at) on public.parent_links to zdravka_app;

-- Compares the birth date for the link in app.parent_scope() and records a
-- failure. Outcomes: 'ok', 'mismatch' (attempts_left > 0) or 'locked'. The row
-- lock serialises parallel guesses on one link.
create function app.check_report_birth_date(p_birth_date date)
returns table (outcome text, attempts_left integer)
language plpgsql volatile security definer set search_path = '' as $$
declare
  c_max_failures constant integer := 5;
  v_link     public.parent_links%rowtype;
  v_birth    date;
  v_failures integer;
  v_since    timestamptz;
begin
  select l.* into v_link
    from public.parent_links l
   where l.id = (select s.link_id from app.parent_scope() s)
     for update;
  if not found then
    raise exception 'no valid parent link in this request' using errcode = '42501';
  end if;

  if v_link.report_locked_at is not null then
    return query select 'locked'::text, 0;
    return;
  end if;

  select c.birth_date into v_birth
    from public.children c
   where c.camp_id = v_link.camp_id and c.id = v_link.child_id;
  if v_birth is not distinct from p_birth_date then
    return query select 'ok'::text, c_max_failures - v_link.report_failures;
    return;
  end if;

  if v_link.report_failures_since is null
     or v_link.report_failures_since <= now() - interval '24 hours' then
    v_failures := 1;
    v_since := now();
  else
    v_failures := v_link.report_failures + 1;
    v_since := v_link.report_failures_since;
  end if;

  update public.parent_links
     set report_failures = v_failures,
         report_failures_since = v_since,
         report_locked_at = case when v_failures >= c_max_failures then now() end,
         updated_at = now()
   where id = v_link.id;

  insert into public.audit_events (camp_id, action, actor_parent_link_id, target_id)
  values (v_link.camp_id, 'report_birth_date_failed', v_link.id, v_link.id);

  return query
    select case when v_failures >= c_max_failures then 'locked' else 'mismatch' end,
           greatest(c_max_failures - v_failures, 0);
end $$;

revoke execute on function app.check_report_birth_date(date) from public;
grant execute on function app.check_report_birth_date(date) to zdravka_app;
