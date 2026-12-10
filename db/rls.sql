-- =============================================================================
-- Zdravka — roles, constraints, helper functions, triggers and RLS policies
-- ARCHITECT DRAFT (2026-12-08). Not run as-is: in M0/M1 the engineer moves each
-- section into Prisma migrations (`prisma migrate dev --create-only`, ADR-0005),
-- tests every policy, then archives this file.
--
-- STATUS (M1, 2026-12-09): §§ 1–2 are migrated in 20261208144919_init
-- (app.camp_sync_counters is a Prisma model in schema "app"); §§ 3–5, 7a and 8
-- in 20261209090000_m1_rls_baseline (camps_creator_ck dropped, see ADR-0004 §
-- M1 outcome). Still to move: § 6 change capture (M2.2), § 7b
-- resolve_parent_link (M5.4), §§ 7c–e purge and housekeeping (M6.5), § 7f
-- provision_demo_camp (M7.1). The file is archived once all are migrated.
--
-- Target: Neon Postgres 18. Nothing here depends on 18-only features: it uses
-- gen_random_uuid() (core since 13), num_nonnulls(), cardinality(), SECURITY
-- DEFINER functions, RLS and plpgsql `#variable_conflict`, all available in
-- every supported major version.
--
-- Model (ADR-0004):
--   * The Worker connects through Hyperdrive as `zdravka_app` (LOGIN, NOBYPASSRLS,
--     owns nothing). Migrations run as the owner (`neondb_owner`).
--   * Each request runs in ONE transaction whose first statement is
--       select set_config('app.user_id', '<uuid>', true);          -- staff
--     or
--       select set_config('app.parent_link_id', '<uuid>', true);   -- parent link
--     `true` = transaction-local, safe with Hyperdrive's transaction pooling.
--   * Policies call SECURITY DEFINER helpers with an empty search_path, so every
--     object is schema-qualified and policies never recurse into each other.
--   * There is no service-role key. Privileged operations are narrow SECURITY
--     DEFINER functions in schema `app`, each with its own eligibility checks.
--     They are owned by the migration owner (neondb_owner, a member of
--     neon_superuser, which has BYPASSRLS), so they see across camps by design.
--   * Prisma must never RETURN columns the API role cannot select (token_hash):
--     configure the client with a global `omit` for CampInvite.tokenHash and
--     ParentLink.tokenHash.
--   * Supabase is not used: no auth.uid(), no storage.objects. Files live in R2
--     and are authorised by the Worker (ADR-0007) — see section 9.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Schemas, roles, base privileges
-- -----------------------------------------------------------------------------

create schema if not exists app;
create schema if not exists auth;        -- Better Auth tables (Prisma @@schema("auth"))

-- Runtime role. Created NOLOGIN by the migration; the author enables login and sets
-- the password by hand in the Neon SQL editor (the password never enters the repo):
--   alter role zdravka_app login password '<generated in a password manager>';
-- Created with SQL, so it is NOT a member of neon_superuser and has no BYPASSRLS
-- (https://neon.com/docs/manage/roles).
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'zdravka_app') then
    create role zdravka_app nologin nobypassrls nocreatedb nocreaterole noinherit;
  end if;
end $$;

revoke all on schema public, app, auth from public;
grant usage on schema public, app, auth to zdravka_app;

-- Functions are executable by PUBLIC by default; take that away everywhere.
alter default privileges in schema app revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from public;

-- Better Auth needs full DML on its own tables; nothing else touches them.
grant select, insert, update, delete on all tables in schema auth to zdravka_app;

-- Application tables: grant only what each table's policies allow (least privilege).
grant select, update            on public.profiles           to zdravka_app;
grant select, update            on public.camps              to zdravka_app;  -- insert via app.create_camp()
grant select                    on public.camp_members       to zdravka_app;
grant update (role, revoked_at, sync_epoch, updated_at)
                                on public.camp_members       to zdravka_app;
-- invites: the token hash is write-only for the API role (redeemed by a function)
grant insert                    on public.camp_invites       to zdravka_app;
grant select (id, camp_id, role, created_by_id, expires_at, max_uses, use_count,
              revoked_at, created_at, updated_at)
                                on public.camp_invites       to zdravka_app;
grant update (revoked_at, updated_at)
                                on public.camp_invites       to zdravka_app;
grant select, insert, update, delete on public.children      to zdravka_app;
grant select, insert, update    on public.medication_plans   to zdravka_app;
grant select, insert            on public.dose_events        to zdravka_app;  -- append-only
grant select, insert            on public.diary_entries      to zdravka_app;  -- append-only
grant insert                    on public.parent_links       to zdravka_app;
grant select (id, camp_id, child_id, created_by_id, expires_at, last_used_at,
              revoked_at, created_at, updated_at)
                                on public.parent_links       to zdravka_app;
grant update (revoked_at, updated_at)
                                on public.parent_links       to zdravka_app;
grant select, insert            on public.parent_submissions to zdravka_app;
grant select, insert            on public.submission_reviews to zdravka_app;  -- append-only
grant select, insert, update    on public.child_documents    to zdravka_app;
grant select, insert, update, delete on public.devices       to zdravka_app;
grant select, insert            on public.applied_mutations  to zdravka_app;
grant select                    on public.sync_changes       to zdravka_app;  -- written by trigger only
grant select, insert            on public.audit_events       to zdravka_app;
-- public.purge_log: no grant (owner only).


-- -----------------------------------------------------------------------------
-- 2. Constraints and indexes Prisma cannot express
-- -----------------------------------------------------------------------------

alter table public.camps
  add constraint camps_dates_ck        check (ends_on >= starts_on and ends_on - starts_on <= 60),
  add constraint camps_purge_after_ck  check (purge_after >= ends_on),
  add constraint camps_demo_ck         check (is_demo = (demo_expires_at is not null)),
  add constraint camps_creator_ck      check (is_demo or created_by_id is not null);

alter table public.medication_plans
  add constraint plans_schedule_ck     check (as_needed or cardinality(schedule_times) between 1 and 8),
  add constraint plans_dates_ck        check (ends_on is null or ends_on >= starts_on);

alter table public.diary_entries
  add constraint diary_body_point_ck   check (
    (body_view is null and body_x is null and body_y is null)
    or (body_view is not null and body_x between 0 and 1 and body_y between 0 and 1)),
  add constraint diary_tick_has_point_ck check (kind <> 'tick' or body_view is not null),
  add constraint diary_follow_up_ck    check (kind <> 'follow_up' or follow_up_of_id is not null),
  add constraint diary_dose_review_ck  check (kind <> 'dose_review' or resolves_dose_event_id is not null),
  add constraint diary_summary_len_ck  check (char_length(summary) between 1 and 140);

alter table public.parent_submissions
  add constraint submissions_declaration_ck
    check ((kind = 'declaration') = (declaration_date is not null));

alter table public.child_documents
  add constraint documents_size_ck     check (byte_size between 1 and 8388608),
  add constraint documents_type_ck     check (content_type in ('image/jpeg', 'image/png', 'application/pdf')),
  add constraint documents_sha_ck      check (octet_length(sha256) = 32),
  add constraint documents_uploader_ck check (num_nonnulls(uploaded_by_user_id, uploaded_by_parent_link_id) = 1);

alter table public.camp_invites
  add constraint invites_hash_ck       check (octet_length(token_hash) = 32),
  add constraint invites_uses_ck       check (use_count between 0 and max_uses);

alter table public.parent_links
  add constraint links_hash_ck         check (octet_length(token_hash) = 32);

-- One active parent link per child.
create unique index parent_links_one_active_per_child
  on public.parent_links (camp_id, child_id) where revoked_at is null;

-- Per-camp sequence for the change log (not modelled in Prisma; schema app).
create table app.camp_sync_counters (
  camp_id uuid primary key references public.camps (id) on delete cascade,
  seq     bigint not null default 0
);
revoke all on app.camp_sync_counters from public;   -- only SECURITY DEFINER code touches it


-- -----------------------------------------------------------------------------
-- 3. Request context helpers (used by every policy)
-- -----------------------------------------------------------------------------

create or replace function app.current_user_id() returns uuid
language sql stable set search_path = '' as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

create or replace function app.current_parent_link_id() returns uuid
language sql stable set search_path = '' as $$
  select nullif(current_setting('app.parent_link_id', true), '')::uuid
$$;

-- Camps the current user is an active member of. Evaluated once per statement
-- when used as `camp_id in (select app.member_camp_ids())`.
create or replace function app.member_camp_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.camp_id
  from public.camp_members m
  where m.user_id = app.current_user_id()
    and m.revoked_at is null
$$;

create or replace function app.medic_camp_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.camp_id
  from public.camp_members m
  where m.user_id = app.current_user_id()
    and m.revoked_at is null
    and m.role = 'medic'
$$;

-- The parent link's scope, only while the link is valid.
create or replace function app.parent_scope()
returns table (link_id uuid, camp_id uuid, child_id uuid)
language sql stable security definer set search_path = '' as $$
  select l.id, l.camp_id, l.child_id
  from public.parent_links l
  where l.id = app.current_parent_link_id()
    and l.revoked_at is null
    and l.expires_at > now()
$$;

-- Profiles the current user may see: self and co-members.
create or replace function app.visible_profile_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select app.current_user_id()
  union
  select m.user_id
  from public.camp_members m
  where m.camp_id in (select app.member_camp_ids())
$$;

revoke execute on function app.current_user_id(), app.current_parent_link_id(),
  app.member_camp_ids(), app.medic_camp_ids(), app.parent_scope(),
  app.visible_profile_ids() from public;
grant execute on function app.current_user_id(), app.current_parent_link_id(),
  app.member_camp_ids(), app.medic_camp_ids(), app.parent_scope(),
  app.visible_profile_ids() to zdravka_app;


-- -----------------------------------------------------------------------------
-- 4. Identity: profile on sign-up
--    (auth.users is Better Auth's table; the FK profiles.id -> auth.users.id with
--     ON DELETE CASCADE comes from the Prisma schema.)
-- -----------------------------------------------------------------------------

create or replace function app.on_auth_user_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, locale, created_at, updated_at)
  values (new.id, '', 'cs', now(), now())
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.on_auth_user_created();

-- Display names reach devices as a snapshot on camp_members (captured by the sync
-- trigger), so a rename is propagated here.
create or replace function app.on_profile_renamed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.camp_members
     set display_name = new.display_name, updated_at = now()
   where user_id = new.id and display_name is distinct from new.display_name;
  return null;
end $$;

create trigger on_profile_renamed
  after update of display_name on public.profiles
  for each row execute function app.on_profile_renamed();


-- -----------------------------------------------------------------------------
-- 5. Integrity triggers
-- -----------------------------------------------------------------------------

-- 5a. Append-only tables: never UPDATE; DELETE only inside app.purge_camp().
--     (zdravka_app also lacks UPDATE/DELETE grants on these tables.)
create or replace function app.forbid_update_delete() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'table %.% is append-only', tg_table_schema, tg_table_name
      using errcode = 'P0001';
  end if;
  if coalesce(current_setting('app.purging', true), '') <> 'on' then
    raise exception 'rows of %.% are deleted only by the retention purge', tg_table_schema, tg_table_name
      using errcode = 'P0001';
  end if;
  return old;
end $$;

create trigger dose_events_append_only before update or delete on public.dose_events
  for each row execute function app.forbid_update_delete();
create trigger diary_entries_append_only before update or delete on public.diary_entries
  for each row execute function app.forbid_update_delete();
create trigger submission_reviews_append_only before update or delete on public.submission_reviews
  for each row execute function app.forbid_update_delete();

-- 5b. Same-camp rule for optional references (composite FKs cover required ones).
create or replace function app.assert_same_camp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'diary_entries' then
    if new.supersedes_id is not null and not exists (
         select 1 from public.diary_entries e where e.id = new.supersedes_id and e.camp_id = new.camp_id) then
      raise exception 'supersedes_id must reference an entry of the same camp' using errcode = '23503';
    end if;
    if new.follow_up_of_id is not null and not exists (
         select 1 from public.diary_entries e
         where e.id = new.follow_up_of_id and e.camp_id = new.camp_id and e.kind = 'tick') then
      raise exception 'follow_up_of_id must reference a tick entry of the same camp' using errcode = '23503';
    end if;
    if new.resolves_dose_event_id is not null and not exists (
         select 1 from public.dose_events d where d.id = new.resolves_dose_event_id and d.camp_id = new.camp_id) then
      raise exception 'resolves_dose_event_id must reference a dose of the same camp' using errcode = '23503';
    end if;
  elsif tg_table_name = 'child_documents' then
    if new.uploaded_by_parent_link_id is not null and not exists (
         select 1 from public.parent_links l
         where l.id = new.uploaded_by_parent_link_id and l.camp_id = new.camp_id and l.child_id = new.child_id) then
      raise exception 'uploading link must belong to the same camp and child' using errcode = '23503';
    end if;
  end if;
  return new;
end $$;

create trigger diary_entries_same_camp before insert on public.diary_entries
  for each row execute function app.assert_same_camp();
create trigger child_documents_same_camp before insert or update on public.child_documents
  for each row execute function app.assert_same_camp();

-- 5c. Camp initialisation: counter row + creator becomes medic.
--     Trigger names are ordered alphabetically: a_* runs before z_capture.
create or replace function app.on_camp_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into app.camp_sync_counters (camp_id, seq) values (new.id, 0);
  if new.created_by_id is not null then
    insert into public.camp_members (camp_id, user_id, role, display_name, joined_at, created_at, updated_at)
    values (new.id, new.created_by_id, 'medic',
            coalesce((select p.display_name from public.profiles p where p.id = new.created_by_id), ''),
            now(), now(), now());
  end if;
  return null;
end $$;

create trigger a_camp_init after insert on public.camps
  for each row execute function app.on_camp_created();


-- -----------------------------------------------------------------------------
-- 6. Change capture for sync (ADR-0008)
--    tg_argv[0] = sync_entity, tg_argv[1] = audience ('all' | 'medic').
--    The counter row lock is held until commit, so seq order = commit order per camp.
-- -----------------------------------------------------------------------------

create or replace function app.capture_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row      jsonb;
  v_camp     uuid;
  v_seq      bigint;
  v_op       public.sync_op;
begin
  -- The retention purge deletes whole camps; capturing those deletes is pointless
  -- (the change log is deleted with the camp). Only DELETEs are skipped, and the API
  -- role cannot DELETE append-only rows at all.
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
  v_row := v_row - 'token_hash' - 'object_key' - 'demo_expires_at';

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
create trigger z_capture after insert or update or delete on public.parent_links
  for each row execute function app.capture_change('parent_link', 'medic');
create trigger z_capture after insert or delete on public.parent_submissions
  for each row execute function app.capture_change('parent_submission', 'medic');
create trigger z_capture after insert on public.submission_reviews
  for each row execute function app.capture_change('submission_review', 'medic');
create trigger z_capture after insert or update or delete on public.child_documents
  for each row execute function app.capture_change('child_document', 'medic');
-- Deletes of children happen only before records exist (FKs), and cascade to plans,
-- links, submissions and documents; each cascaded delete is captured as op = delete.


-- -----------------------------------------------------------------------------
-- 7. Narrow privileged operations (SECURITY DEFINER, EXECUTE granted to zdravka_app)
-- -----------------------------------------------------------------------------

-- 7a. Create a camp for the current user. A function rather than a direct INSERT:
--     the creator's membership is added by an AFTER trigger, so a plain
--     INSERT ... RETURNING would fail the SELECT policy before the trigger runs.
create or replace function app.create_camp(p_id uuid, p_name text, p_starts_on date,
                                           p_ends_on date, p_timezone text, p_purge_after date)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := app.current_user_id();
begin
  if v_user is null then
    raise exception 'no actor' using errcode = '42501';
  end if;
  insert into public.camps (id, name, starts_on, ends_on, timezone, purge_after,
                            created_by_id, created_at, updated_at)
  values (p_id, p_name, p_starts_on, p_ends_on, p_timezone, p_purge_after, v_user, now(), now());
  return p_id;
end $$;

-- 7a'. Redeem a QR invite for the current user.
create or replace function app.redeem_invite(p_token_hash bytea)
returns table (camp_id uuid, role public.member_role)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := app.current_user_id();
  v_inv  public.camp_invites;
begin
  if v_user is null then
    raise exception 'no actor' using errcode = '42501';
  end if;
  select * into v_inv from public.camp_invites i where i.token_hash = p_token_hash for update;
  if not found or v_inv.revoked_at is not null or v_inv.expires_at <= now()
     or v_inv.use_count >= v_inv.max_uses then
    raise exception 'invalid_invite' using errcode = 'P0002';   -- same error for every case
  end if;

  insert into public.camp_members as m (camp_id, user_id, role, display_name, invited_by_id,
                                        joined_at, created_at, updated_at)
  values (v_inv.camp_id, v_user, v_inv.role,
          coalesce((select p.display_name from public.profiles p where p.id = v_user), ''),
          v_inv.created_by_id, now(), now(), now())
  on conflict (camp_id, user_id) do update
     set revoked_at = null, role = excluded.role, sync_epoch = m.sync_epoch + 1, updated_at = now();

  update public.camp_invites set use_count = use_count + 1, updated_at = now() where id = v_inv.id;
  insert into public.audit_events (camp_id, action, actor_user_id, target_id)
  values (v_inv.camp_id, 'member_joined', v_user, v_inv.id);

  return query select v_inv.camp_id, v_inv.role;
end $$;

-- 7b. Resolve a parent link by token hash (before app.parent_link_id is set).
--     Returns no row for unknown, revoked or expired links (no oracle).
create or replace function app.resolve_parent_link(p_token_hash bytea)
returns table (link_id uuid, camp_id uuid, child_id uuid)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  update public.parent_links l
     set last_used_at = now()
   where l.token_hash = p_token_hash
     and l.revoked_at is null
     and l.expires_at > now()
  returning l.id, l.camp_id, l.child_id;
end $$;

-- 7c. Retention / demo purge of ONE camp. Refuses camps that are not due, so a bug
--     in the Worker cannot purge a live camp. R2 objects are deleted by the Worker
--     BEFORE calling this (idempotent prefix delete), and the count is passed in.
create or replace function app.purge_camp(p_camp uuid, p_objects_deleted int)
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

  perform set_config('app.purging', 'on', true);
  delete from public.camps where id = p_camp;      -- ON DELETE CASCADE does the rest
  perform set_config('app.purging', 'off', true);

  insert into public.purge_log (camp_id, reason, row_counts, objects_deleted)
  values (p_camp, v_reason, v_counts, p_objects_deleted);
  return true;
end $$;

-- 7d. Camps due for purge (the API role cannot see other users' camps through RLS).
create or replace function app.camps_due_for_purge(p_limit int)
returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.camps c
  where (c.is_demo and c.demo_expires_at <= now()) or c.purge_after <= current_date
  order by c.purge_after
  limit least(p_limit, 50)
$$;

-- 7e. Housekeeping: compaction of mutable rows' history, idempotency records,
--     expired invites and sessions. Bounded per run.
create or replace function app.housekeeping(p_batch int default 5000)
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
    limit p_batch)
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

-- 7f. Demo provisioning (sketch). Inserts a private copy of the fictional camp from
--     a JSON template produced by packages/domain (relative day offsets), owned by
--     p_owner (or by nobody for the web-only demo), and enforces the daily cap.
--     All inserts go through the normal tables, so triggers create the change log.
create or replace function app.provision_demo_camp(p_owner uuid, p_template jsonb, p_today date, p_daily_cap int)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_camp uuid := gen_random_uuid();
begin
  if (select count(*) from public.camps
       where is_demo and created_at > now() - interval '1 day') >= p_daily_cap then
    raise exception 'demo_cap_reached' using errcode = 'P0001';
  end if;
  if p_owner is not null and p_owner <> app.current_user_id() then
    raise exception 'owner must be the current user' using errcode = '42501';
  end if;

  insert into public.camps (id, name, starts_on, ends_on, timezone, purge_after, is_demo,
                            demo_expires_at, created_by_id, created_at, updated_at)
  values (v_camp, p_template ->> 'name',
          p_today + (p_template ->> 'startOffsetDays')::int,
          p_today + (p_template ->> 'endOffsetDays')::int,
          'Europe/Prague',
          p_today + (p_template ->> 'endOffsetDays')::int,   -- demo: purge by demo_expires_at
          true,
          now() + case when p_owner is null then interval '1 day' else interval '7 days' end,
          p_owner, now(), now());

  -- children / medication_plans / dose_events / diary_entries / parent_links:
  --   insert ... select ... from jsonb_to_recordset(p_template -> 'children') as t(...)
  --   with ids remapped (template id -> gen_random_uuid()) through a temp mapping table,
  --   timestamps = p_today + offsets at camp-local times. (Engineer: M7.)
  return v_camp;
end $$;

revoke execute on function app.create_camp(uuid, text, date, date, text, date),
  app.redeem_invite(bytea), app.resolve_parent_link(bytea),
  app.purge_camp(uuid, int), app.camps_due_for_purge(int), app.housekeeping(int),
  app.provision_demo_camp(uuid, jsonb, date, int) from public;
grant execute on function app.create_camp(uuid, text, date, date, text, date),
  app.redeem_invite(bytea), app.resolve_parent_link(bytea),
  app.purge_camp(uuid, int), app.camps_due_for_purge(int), app.housekeeping(int),
  app.provision_demo_camp(uuid, jsonb, date, int) to zdravka_app;


-- -----------------------------------------------------------------------------
-- 8. Row Level Security — ENABLE + FORCE on every public table, policies per op.
--    No policy = denied. Policies are written TO zdravka_app (the only runtime role).
-- -----------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'camps', 'camp_members', 'camp_invites', 'children', 'medication_plans',
    'dose_events', 'diary_entries', 'parent_links', 'parent_submissions',
    'submission_reviews', 'child_documents', 'devices', 'applied_mutations',
    'sync_changes', 'audit_events', 'purge_log']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- profiles ------------------------------------------------------------------
create policy profiles_select on public.profiles for select to zdravka_app
  using (id in (select app.visible_profile_ids()));
create policy profiles_update on public.profiles for update to zdravka_app
  using (id = app.current_user_id())
  with check (id = app.current_user_id());
-- insert: trigger only · delete: cascade from auth.users only

-- camps ---------------------------------------------------------------------
create policy camps_select on public.camps for select to zdravka_app
  using (id in (select app.member_camp_ids()));
create policy camps_update on public.camps for update to zdravka_app
  using (id in (select app.medic_camp_ids()))
  with check (id in (select app.medic_camp_ids()));
-- insert: app.create_camp() / app.provision_demo_camp() · delete: app.purge_camp() only

-- camp_members --------------------------------------------------------------
create policy members_select on public.camp_members for select to zdravka_app
  using (camp_id in (select app.member_camp_ids()));
create policy members_update on public.camp_members for update to zdravka_app
  using (camp_id in (select app.medic_camp_ids()))
  with check (camp_id in (select app.medic_camp_ids()));
-- insert: app.on_camp_created() / app.redeem_invite() · delete: never (revoked_at)

-- camp_invites --------------------------------------------------------------
create policy invites_select on public.camp_invites for select to zdravka_app
  using (camp_id in (select app.medic_camp_ids()));
create policy invites_insert on public.camp_invites for insert to zdravka_app
  with check (camp_id in (select app.medic_camp_ids()) and created_by_id = app.current_user_id());
create policy invites_update on public.camp_invites for update to zdravka_app
  using (camp_id in (select app.medic_camp_ids()))
  with check (camp_id in (select app.medic_camp_ids()));

-- children ------------------------------------------------------------------
create policy children_select on public.children for select to zdravka_app
  using (camp_id in (select app.member_camp_ids())
         or (camp_id, id) in (select s.camp_id, s.child_id from app.parent_scope() s));
create policy children_insert on public.children for insert to zdravka_app
  with check (camp_id in (select app.medic_camp_ids()));
create policy children_update on public.children for update to zdravka_app
  using (camp_id in (select app.medic_camp_ids()))
  with check (camp_id in (select app.medic_camp_ids()));
create policy children_delete on public.children for delete to zdravka_app
  using (camp_id in (select app.medic_camp_ids()));   -- FKs block it once records exist

-- medication_plans ----------------------------------------------------------
create policy plans_select on public.medication_plans for select to zdravka_app
  using (camp_id in (select app.member_camp_ids())
         or (camp_id, child_id) in (select s.camp_id, s.child_id from app.parent_scope() s));
create policy plans_insert on public.medication_plans for insert to zdravka_app
  with check (camp_id in (select app.medic_camp_ids()));
create policy plans_update on public.medication_plans for update to zdravka_app
  using (camp_id in (select app.medic_camp_ids()))
  with check (camp_id in (select app.medic_camp_ids()));

-- dose_events (append-only) -------------------------------------------------
create policy doses_select on public.dose_events for select to zdravka_app
  using (camp_id in (select app.member_camp_ids())
         or (camp_id, child_id) in (select s.camp_id, s.child_id from app.parent_scope() s));
create policy doses_insert on public.dose_events for insert to zdravka_app
  with check (camp_id in (select app.member_camp_ids())
              and recorded_by_id = app.current_user_id());

-- diary_entries (append-only) -----------------------------------------------
create policy diary_select on public.diary_entries for select to zdravka_app
  using (camp_id in (select app.member_camp_ids())
         or (parent_visible
             and (camp_id, child_id) in (select s.camp_id, s.child_id from app.parent_scope() s)));
create policy diary_insert on public.diary_entries for insert to zdravka_app
  with check (camp_id in (select app.member_camp_ids())
              and recorded_by_id = app.current_user_id());

-- parent_links --------------------------------------------------------------
create policy links_select on public.parent_links for select to zdravka_app
  using (camp_id in (select app.medic_camp_ids()));
create policy links_insert on public.parent_links for insert to zdravka_app
  with check (camp_id in (select app.medic_camp_ids()) and created_by_id = app.current_user_id());
create policy links_update on public.parent_links for update to zdravka_app
  using (camp_id in (select app.medic_camp_ids()))
  with check (camp_id in (select app.medic_camp_ids()));

-- parent_submissions --------------------------------------------------------
create policy submissions_select on public.parent_submissions for select to zdravka_app
  using (camp_id in (select app.medic_camp_ids())
         or parent_link_id in (select s.link_id from app.parent_scope() s));
create policy submissions_insert on public.parent_submissions for insert to zdravka_app
  with check ((camp_id, child_id, parent_link_id) in
              (select s.camp_id, s.child_id, s.link_id from app.parent_scope() s));

-- submission_reviews (append-only) ------------------------------------------
create policy reviews_select on public.submission_reviews for select to zdravka_app
  using (camp_id in (select app.medic_camp_ids()));
create policy reviews_insert on public.submission_reviews for insert to zdravka_app
  with check (camp_id in (select app.medic_camp_ids()) and reviewed_by_id = app.current_user_id());

-- child_documents -----------------------------------------------------------
create policy documents_select on public.child_documents for select to zdravka_app
  using (camp_id in (select app.medic_camp_ids())
         or uploaded_by_parent_link_id in (select s.link_id from app.parent_scope() s));
create policy documents_insert on public.child_documents for insert to zdravka_app
  with check ((camp_id in (select app.medic_camp_ids()) and uploaded_by_user_id = app.current_user_id())
              or ((camp_id, child_id, uploaded_by_parent_link_id) in
                  (select s.camp_id, s.child_id, s.link_id from app.parent_scope() s)));
create policy documents_update on public.child_documents for update to zdravka_app
  using (camp_id in (select app.medic_camp_ids())
         or (status = 'pending_upload'
             and uploaded_by_parent_link_id in (select s.link_id from app.parent_scope() s)))
  with check (camp_id in (select app.medic_camp_ids())
              or uploaded_by_parent_link_id in (select s.link_id from app.parent_scope() s));

-- devices -------------------------------------------------------------------
create policy devices_all on public.devices for all to zdravka_app
  using (user_id = app.current_user_id())
  with check (user_id = app.current_user_id());

-- applied_mutations ---------------------------------------------------------
create policy mutations_select on public.applied_mutations for select to zdravka_app
  using (user_id = app.current_user_id());
create policy mutations_insert on public.applied_mutations for insert to zdravka_app
  with check (user_id = app.current_user_id() and camp_id in (select app.member_camp_ids()));

-- sync_changes (insert only via app.capture_change) -------------------------
create policy changes_select on public.sync_changes for select to zdravka_app
  using (camp_id in (select app.member_camp_ids())
         and (audience = 'all' or camp_id in (select app.medic_camp_ids())));

-- audit_events --------------------------------------------------------------
create policy audit_select on public.audit_events for select to zdravka_app
  using (camp_id in (select app.medic_camp_ids())
         or actor_user_id = app.current_user_id()          -- own events (INSERT ... RETURNING)
         or actor_parent_link_id in (select s.link_id from app.parent_scope() s));
create policy audit_insert on public.audit_events for insert to zdravka_app
  with check ((actor_user_id = app.current_user_id()
               and (camp_id is null or camp_id in (select app.member_camp_ids())))
              or (actor_parent_link_id in (select s.link_id from app.parent_scope() s)));

-- purge_log: RLS forced, no policies, no grants → invisible to zdravka_app.


-- -----------------------------------------------------------------------------
-- 9. File storage policies
--    Not applicable in SQL: files are in a private R2 bucket (EU jurisdiction)
--    reached only through the Worker's R2 binding (ADR-0007). The equivalent of
--    "storage bucket policies" is:
--      * the object key is derived server-side from child_documents
--        (camps/{camp_id}/children/{child_id}/{document_id}); clients never send keys;
--      * PUT /api/v1/files/{id}: allowed iff the child_documents row is visible and
--        updatable to the actor under the policies above and status = pending_upload;
--      * GET /api/v1/files/{id}: allowed iff the row is visible (medic of the camp,
--        or the parent link that uploaded it) and status = stored; an audit_events
--        row is written in the same transaction;
--      * no public bucket access, no r2.dev URL, no presigned URLs, no S3 keys exist.
-- -----------------------------------------------------------------------------


-- -----------------------------------------------------------------------------
-- 10. How the tests exercise this (sketch for the engineer)
--   set role zdravka_app;
--   begin; select set_config('app.user_id', '<medic A>', true);
--     select count(*) from public.children where camp_id = '<camp B>';   -- expect 0
--     insert into public.diary_entries (... camp_id = '<camp B>' ...);   -- expect RLS error
--   rollback;
--   begin; select set_config('app.parent_link_id', '<link of child X>', true);
--     select count(*) from public.children;                              -- expect 1
--     select count(*) from public.diary_entries where not parent_visible; -- expect 0
--   rollback;
--   begin;                                                               -- no actor
--     select count(*) from public.camps;                                 -- expect 0
--   rollback;
-- -----------------------------------------------------------------------------
