-- M6 — documents, reports and retention (db/rls.sql §§ 7c–7e; ADR-0004, ADR-0007).
-- Hand-written: enum values, change capture of documents, and the purge and
-- housekeeping functions. Tables, grants and policies exist since init and M1.

-- Audit: uploads join reads (T-34).
alter type public.audit_action add value if not exists 'document_uploaded';

-- Change capture (ADR-0008): document metadata reaches medic devices only;
-- leaders never receive documents (US-18, T-06).
create trigger z_capture after insert or update on public.child_documents
  for each row execute function app.capture_change('child_document', 'medic');

-- 7c. Retention / demo purge of ONE camp. Refuses camps that are not due, so a
--     bug in the Worker cannot purge a live camp. The Worker deletes the R2
--     prefix BEFORE calling this (idempotent) and passes the count in.
create function app.purge_camp(p_camp uuid, p_objects_deleted int)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_camp   public.camps;
  v_reason public.purge_reason;
  v_counts jsonb;
begin
  select * into v_camp from public.camps c where c.id = p_camp for update;
  if not found then
    return false;                                   -- already purged: idempotent
  end if;
  if v_camp.is_demo and v_camp.demo_expires_at <= now() then
    v_reason := 'demo_expired';
  elsif v_camp.purge_after <= current_date then
    v_reason := 'retention';
  else
    raise exception 'camp % is not due for purge', p_camp using errcode = 'P0001';
  end if;

  select jsonb_build_object(
           'children',           (select count(*) from public.children           where camp_id = p_camp),
           'medication_plans',   (select count(*) from public.medication_plans   where camp_id = p_camp),
           'dose_events',        (select count(*) from public.dose_events        where camp_id = p_camp),
           'diary_entries',      (select count(*) from public.diary_entries      where camp_id = p_camp),
           'parent_submissions', (select count(*) from public.parent_submissions where camp_id = p_camp),
           'child_documents',    (select count(*) from public.child_documents    where camp_id = p_camp))
    into v_counts;

  -- The append-only guards and change capture let deletes through only here.
  perform set_config('app.purging', 'on', true);
  delete from public.camps where id = p_camp;      -- ON DELETE CASCADE does the rest
  perform set_config('app.purging', 'off', true);

  insert into public.purge_log (camp_id, reason, row_counts, objects_deleted)
  values (p_camp, v_reason, v_counts, p_objects_deleted);
  return true;
end $$;

-- 7d. Camps due for purge (the API role cannot see other users' camps through RLS).
create function app.camps_due_for_purge(p_limit int)
returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.camps c
  where (c.is_demo and c.demo_expires_at <= now()) or c.purge_after <= current_date
  order by c.purge_after
  limit least(greatest(p_limit, 0), 50)
$$;

-- 7e. Housekeeping: compaction of mutable rows' history, idempotency records,
--     expired invites and sessions. Bounded per run. Append-only entities
--     (doses, diary, submissions, reviews) are never compacted.
create function app.housekeeping(p_batch int default 5000)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_compacted int; v_mutations int; v_invites int; v_sessions int;
begin
  with stale as (
    select s.camp_id, s.seq
    from public.sync_changes s
    where s.entity in ('camp', 'camp_member', 'child', 'medication_plan', 'parent_link', 'child_document')
      and exists (select 1 from public.sync_changes n
                  where n.camp_id = s.camp_id and n.entity = s.entity
                    and n.row_id = s.row_id and n.seq > s.seq)
    limit least(greatest(p_batch, 0), 20000))
  delete from public.sync_changes s using stale
   where s.camp_id = stale.camp_id and s.seq = stale.seq;
  get diagnostics v_compacted = row_count;

  delete from public.applied_mutations where created_at < now() - interval '30 days';
  get diagnostics v_mutations = row_count;
  delete from public.camp_invites where expires_at < now() - interval '7 days';
  get diagnostics v_invites = row_count;
  delete from auth.sessions where expires_at < now();
  get diagnostics v_sessions = row_count;

  return jsonb_build_object('compacted', v_compacted, 'mutations', v_mutations,
                            'invites', v_invites, 'sessions', v_sessions);
end $$;

revoke execute on function app.purge_camp(uuid, int), app.camps_due_for_purge(int), app.housekeeping(int)
  from public;
grant execute on function app.purge_camp(uuid, int), app.camps_due_for_purge(int), app.housekeeping(int)
  to zdravka_app;
