-- M2.2 — change capture for sync (ADR-0008; db/rls.sql § 6).
-- Every synced table appends its new state to public.sync_changes with a
-- per-camp sequence taken from app.camp_sync_counters under a row lock, so
-- seq order equals commit order inside a camp. The tables of M5/M6
-- (parent links, submissions, reviews, documents) get their triggers with
-- the endpoints that write them.

-- tg_argv[0] = sync_entity, tg_argv[1] = audience ('all' | 'medic').
create function app.capture_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row  jsonb;
  v_camp uuid;
  v_seq  bigint;
  v_op   public.sync_op;
begin
  -- The retention purge deletes whole camps; their change log goes with them.
  if tg_op = 'DELETE' and coalesce(current_setting('app.purging', true), '') = 'on' then
    return null;
  end if;

  if tg_op = 'DELETE' then
    v_row := to_jsonb(old);
    v_op  := 'delete';
  else
    v_row := to_jsonb(new);
    v_op  := 'upsert';
  end if;

  v_camp := case when tg_table_name = 'camps' then (v_row ->> 'id')::uuid
                 else (v_row ->> 'camp_id')::uuid end;

  -- Server-only columns never leave the server.
  v_row := v_row - 'token_hash' - 'object_key' - 'demo_expires_at' - 'sha256';

  update app.camp_sync_counters
     set seq = seq + 1
   where camp_id = v_camp
  returning seq into v_seq;
  if not found then
    raise exception 'no sync counter for camp %', v_camp using errcode = 'P0001';
  end if;

  insert into public.sync_changes (camp_id, seq, entity, row_id, op, audience, payload, created_at)
  values (v_camp, v_seq, tg_argv[0]::public.sync_entity, (v_row ->> 'id')::uuid, v_op,
          tg_argv[1]::public.sync_audience,
          case when v_op = 'delete' then null else v_row end,
          now());
  return null;
end $$;

create trigger z_capture after insert or update or delete on public.camps
  for each row execute function app.capture_change('camp', 'all');
create trigger z_capture after insert or update or delete on public.camp_members
  for each row execute function app.capture_change('camp_member', 'all');
create trigger z_capture after insert or update or delete on public.children
  for each row execute function app.capture_change('child', 'all');
create trigger z_capture after insert or update or delete on public.medication_plans
  for each row execute function app.capture_change('medication_plan', 'all');
create trigger z_capture after insert on public.dose_events
  for each row execute function app.capture_change('dose_event', 'all');
create trigger z_capture after insert on public.diary_entries
  for each row execute function app.capture_change('diary_entry', 'all');

-- Camps created before this migration start their log with their current state,
-- so a device joining them later still receives the camp, its members and children.
-- (Local and preview data only; production has no camps yet.)
update public.camps set updated_at = updated_at;
update public.camp_members set updated_at = updated_at;
update public.children set updated_at = updated_at;
update public.medication_plans set updated_at = updated_at;
