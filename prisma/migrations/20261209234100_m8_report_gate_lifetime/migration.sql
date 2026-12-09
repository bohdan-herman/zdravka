-- M8 fix N-3 — a lifetime ceiling on wrong birth dates for the report.
-- The H-2 counter restarts when its first failure is older than 24 hours,
-- so four guesses a day never locked the report: someone holding a
-- forwarded link and the birth year could walk the 365 dates in weeks.
-- Now the report also locks at 10 wrong dates in total, whatever the window.
-- The decision is a pure function, so its timing can be tested in SQL.

-- AlterTable
ALTER TABLE "parent_links" ADD COLUMN     "report_failures_total" INTEGER NOT NULL DEFAULT 0;

alter table public.parent_links
  add constraint parent_links_report_failures_total_ck check (report_failures_total between 0 and 10);

-- The next counter state after one wrong date at p_now: a window of at most 5
-- failures in 24 hours, and at most 10 in total.
create function app.report_gate_step(p_failures integer, p_since timestamptz, p_total integer,
                                     p_now timestamptz)
returns table (failures integer, since timestamptz, total integer, locked boolean, attempts_left integer)
language sql immutable set search_path = '' as $$
  with w as (
    select case when p_since is null or p_since <= p_now - interval '24 hours' then 1
                else p_failures + 1 end as failures,
           case when p_since is null or p_since <= p_now - interval '24 hours' then p_now
                else p_since end as since,
           p_total + 1 as total
  )
  select w.failures, w.since, w.total,
         w.failures >= 5 or w.total >= 10,
         greatest(least(5 - w.failures, 10 - w.total), 0)
    from w
$$;

create or replace function app.check_report_birth_date(p_birth_date date)
returns table (outcome text, attempts_left integer)
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_link  public.parent_links%rowtype;
  v_birth date;
  v_step  record;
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
    return query select 'ok'::text,
      least(5 - case when v_link.report_failures_since is null
                       or v_link.report_failures_since <= now() - interval '24 hours' then 0
                     else v_link.report_failures end,
            10 - v_link.report_failures_total);
    return;
  end if;

  select * into v_step
    from app.report_gate_step(v_link.report_failures, v_link.report_failures_since,
                              v_link.report_failures_total, now());

  update public.parent_links
     set report_failures = v_step.failures,
         report_failures_since = v_step.since,
         report_failures_total = v_step.total,
         report_locked_at = case when v_step.locked then now() end,
         updated_at = now()
   where id = v_link.id;

  insert into public.audit_events (camp_id, action, actor_parent_link_id, target_id)
  values (v_link.camp_id, 'report_birth_date_failed', v_link.id, v_link.id);

  return query
    select case when v_step.locked then 'locked' else 'mismatch' end, v_step.attempts_left;
end $$;

revoke execute on function app.report_gate_step(integer, timestamptz, integer, timestamptz) from public;
grant execute on function app.report_gate_step(integer, timestamptz, integer, timestamptz) to zdravka_app;
