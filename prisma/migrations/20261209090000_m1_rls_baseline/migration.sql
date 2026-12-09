-- =============================================================================
-- Migration 2 (M1.2) — request-context helpers, identity triggers, integrity
-- triggers, camp creation and invite redemption, Row Level Security on every
-- public table (db/rls.sql §§ 3, 4, 5, 7a, 8; ADR-0004, ADR-0005).
--
-- Change capture (§ 6) follows with the sync engine (M2.2); the parent-link,
-- purge, housekeeping and demo functions (§ 7b–7f) follow with the milestones
-- that call them, so no function exists before code and tests use it.
-- Every function is owned by the migration owner and schema-qualifies every
-- object (search_path = '').
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Constraint fix
--    camps.created_by_id is ON DELETE SET NULL (an account may be deleted once
--    another medic holds the camp, US-22). A check that the creator is never
--    null would make that deletion fail, so it goes; app.create_camp() always
--    sets the creator.
-- -----------------------------------------------------------------------------

alter table public.camps drop constraint camps_creator_ck;

-- -----------------------------------------------------------------------------
-- 1. Request context helpers (used by every policy)
-- -----------------------------------------------------------------------------

create function app.current_user_id() returns uuid
language sql stable set search_path = '' as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

create function app.current_parent_link_id() returns uuid
language sql stable set search_path = '' as $$
  select nullif(current_setting('app.parent_link_id', true), '')::uuid
$$;

-- Camps the current user is an active member of. SECURITY DEFINER so policies
-- on camp_members do not recurse into themselves.
create function app.member_camp_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.camp_id
  from public.camp_members m
  where m.user_id = app.current_user_id()
    and m.revoked_at is null
$$;

create function app.medic_camp_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.camp_id
  from public.camp_members m
  where m.user_id = app.current_user_id()
    and m.revoked_at is null
    and m.role = 'medic'
$$;

-- The parent link's scope, only while the link is valid.
create function app.parent_scope()
returns table (link_id uuid, camp_id uuid, child_id uuid)
language sql stable security definer set search_path = '' as $$
  select l.id, l.camp_id, l.child_id
  from public.parent_links l
  where l.id = app.current_parent_link_id()
    and l.revoked_at is null
    and l.expires_at > now()
$$;

-- Profiles the current user may see: self and co-members.
create function app.visible_profile_ids() returns setof uuid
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
-- 2. Identity: a profile for every Better Auth user; renames reach memberships
-- -----------------------------------------------------------------------------

create function app.on_auth_user_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, locale, created_at, updated_at)
  values (new.id, '', 'cs', now(), now())
  on conflict (id) do nothing;
  return null;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.on_auth_user_created();

create function app.on_profile_renamed() returns trigger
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
-- 3. Integrity triggers
-- -----------------------------------------------------------------------------

-- 3a. Append-only medical records: never UPDATE; DELETE only inside the
--     retention purge, which sets app.purging for its own transaction.
create function app.forbid_update_delete() returns trigger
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

-- 3b. Same-camp rule for optional references (composite FKs cover required ones).
create function app.assert_same_camp() returns trigger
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

-- 3c. Camp initialisation: sync counter row + the creator becomes the medic.
--     Named a_* so it runs before the change-capture trigger z_capture (M2).
create function app.on_camp_created() returns trigger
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
-- 4. Narrow privileged operations
-- -----------------------------------------------------------------------------

-- 4a. Create a camp for the current user. A function rather than a direct
--     INSERT: the creator's membership is added by an AFTER trigger, so an
--     INSERT … RETURNING would fail the SELECT policy before the trigger runs.
--     p_is_demo: Expo Go may only hold demo camps (ADR-0012 § 1a); they expire
--     after 7 days.
create function app.create_camp(p_id uuid, p_name text, p_starts_on date, p_ends_on date,
                                p_timezone text, p_purge_after date, p_is_demo boolean)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := app.current_user_id();
begin
  if v_user is null then
    raise exception 'no actor' using errcode = '42501';
  end if;
  insert into public.camps (id, name, starts_on, ends_on, timezone, purge_after, is_demo,
                            demo_expires_at, created_by_id, created_at, updated_at)
  values (p_id, p_name, p_starts_on, p_ends_on, p_timezone, p_purge_after, p_is_demo,
          case when p_is_demo then now() + interval '7 days' end, v_user, now(), now());
  return p_id;
end $$;

-- 4b. Redeem a QR invite for the current user. Returns an outcome instead of
--     raising, so the API maps it without parsing error text:
--       joined          membership created, or a revoked member re-admitted
--                       with the invite's role and a new sync epoch;
--       already_member  an active member keeps their role; the invite is not used up;
--       invalid         unknown, revoked, expired, used up or closed camp — one
--                       answer for all of them (no oracle);
--       not_demo        p_demo_only (the Expo Go guard, ADR-0012 § 1a) and the
--                       camp is not a demo camp; nothing changes.
create function app.redeem_invite(p_token_hash bytea, p_demo_only boolean)
returns table (outcome text, camp_id uuid, role public.member_role)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user     uuid := app.current_user_id();
  v_inv      public.camp_invites;
  v_camp     public.camps;
  v_existing public.camp_members;
begin
  if v_user is null then
    raise exception 'no actor' using errcode = '42501';
  end if;

  select * into v_inv from public.camp_invites i where i.token_hash = p_token_hash for update;
  if found then
    select * into v_camp from public.camps c where c.id = v_inv.camp_id;
  end if;
  if v_inv.id is null or v_inv.revoked_at is not null or v_inv.expires_at <= now()
     or v_inv.use_count >= v_inv.max_uses or v_camp.closed_at is not null then
    return query select 'invalid'::text, null::uuid, null::public.member_role;
    return;
  end if;
  if p_demo_only and not v_camp.is_demo then
    return query select 'not_demo'::text, null::uuid, null::public.member_role;
    return;
  end if;

  select * into v_existing from public.camp_members m
   where m.camp_id = v_inv.camp_id and m.user_id = v_user for update;
  if v_existing.id is not null and v_existing.revoked_at is null then
    return query select 'already_member'::text, v_existing.camp_id, v_existing.role;
    return;
  end if;

  if v_existing.id is not null then
    update public.camp_members m
       set revoked_at = null, role = v_inv.role, sync_epoch = m.sync_epoch + 1,
           invited_by_id = v_inv.created_by_id, joined_at = now(), updated_at = now()
     where m.id = v_existing.id;
  else
    insert into public.camp_members (camp_id, user_id, role, display_name, invited_by_id,
                                     joined_at, created_at, updated_at)
    values (v_inv.camp_id, v_user, v_inv.role,
            coalesce((select p.display_name from public.profiles p where p.id = v_user), ''),
            v_inv.created_by_id, now(), now(), now());
  end if;

  update public.camp_invites set use_count = use_count + 1, updated_at = now() where id = v_inv.id;
  insert into public.audit_events (camp_id, action, actor_user_id, target_id)
  values (v_inv.camp_id, 'member_joined', v_user, v_inv.id);

  return query select 'joined'::text, v_inv.camp_id, v_inv.role;
end $$;

revoke execute on function app.create_camp(uuid, text, date, date, text, date, boolean),
  app.redeem_invite(bytea, boolean) from public;
grant execute on function app.create_camp(uuid, text, date, date, text, date, boolean),
  app.redeem_invite(bytea, boolean) to zdravka_app;

-- -----------------------------------------------------------------------------
-- 5. Row Level Security — ENABLE + FORCE on every application table in public.
--    No policy = denied. Policies are written TO zdravka_app (the only runtime
--    role). public._prisma_migrations belongs to Prisma Migrate (owner only,
--    no grant to zdravka_app) and is not application data.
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
-- insert: app.create_camp() · delete: the retention purge only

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

-- sync_changes (written only by the capture trigger, M2) ---------------------
create policy changes_select on public.sync_changes for select to zdravka_app
  using (camp_id in (select app.member_camp_ids())
         and (audience = 'all' or camp_id in (select app.medic_camp_ids())));

-- audit_events --------------------------------------------------------------
create policy audit_select on public.audit_events for select to zdravka_app
  using (camp_id in (select app.medic_camp_ids())
         or actor_user_id = app.current_user_id()
         or actor_parent_link_id in (select s.link_id from app.parent_scope() s));
create policy audit_insert on public.audit_events for insert to zdravka_app
  with check ((actor_user_id = app.current_user_id()
               and (camp_id is null or camp_id in (select app.member_camp_ids())))
              or (actor_parent_link_id in (select s.link_id from app.parent_scope() s)));

-- purge_log: RLS forced, no policies, no grants → invisible to zdravka_app.
