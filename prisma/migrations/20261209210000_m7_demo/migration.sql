-- M7.1 / M7.2b — demo provisioning (US-23, US-24; T-33, T-42).
-- Hand-written: one SECURITY DEFINER function writes a whole generated demo
-- camp in one statement batch, so the 5 s budget holds (~2,000 rows) and the
-- daily cap is checked under a lock (no race between two requests).

-- A web-only demo link is created by the system, not by a member: null means
-- "created by Zdravka for a demo". Member-created links keep their author.
alter table public.parent_links alter column created_by_id drop not null;
comment on column public.parent_links.created_by_id is
  'Member who created the link; null only for web-only demo links (app.provision_demo_camp).';

-- p_camp:     { id, name, starts_on, ends_on, timezone, purge_after, device_id, medic_name }
-- p_children, p_plans, p_doses, p_entries: arrays of snake_case rows from the
--             server's generator (packages/domain demo), never client input.
-- p_link:     null, or { id, child_id, token_hash (hex) } for the web-only demo.
-- Returns 'created' or 'cap_reached'. The current user (if any) becomes the
-- camp's medic through the a_camp_init trigger.
create function app.provision_demo_camp(p_camp jsonb, p_children jsonb, p_plans jsonb, p_doses jsonb,
                                        p_entries jsonb, p_link jsonb, p_expires_at timestamptz,
                                        p_daily_cap int)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := app.current_user_id();
  v_camp uuid := (p_camp->>'id')::uuid;
  v_device uuid := (p_camp->>'device_id')::uuid;
  v_medic text := p_camp->>'medic_name';
  v_recent int;
  v_pass int;
begin
  if p_expires_at > now() + interval '7 days' then
    raise exception 'demo camps live at most 7 days' using errcode = '22023';
  end if;

  -- Daily cap (T-42): serialised so two requests cannot both pass the count.
  perform pg_advisory_xact_lock(hashtext('app.provision_demo_camp'));
  select count(*) into v_recent from public.camps
   where is_demo and created_at > now() - interval '24 hours';
  if v_recent >= p_daily_cap then
    return 'cap_reached';
  end if;

  insert into public.camps (id, name, starts_on, ends_on, timezone, purge_after, is_demo,
                            demo_expires_at, created_by_id, created_at, updated_at)
  values (v_camp, p_camp->>'name', (p_camp->>'starts_on')::date, (p_camp->>'ends_on')::date,
          p_camp->>'timezone', (p_camp->>'purge_after')::date, true, p_expires_at, v_user, now(), now());

  insert into public.children (id, camp_id, first_name, last_name, birth_date, group_name, guardian_name,
                               guardian_phone, insurer_code, allergies, chronic_conditions, notes,
                               created_by_id, updated_by_id)
  select c.id, v_camp, c.first_name, c.last_name, c.birth_date, c.group_name, c.guardian_name,
         c.guardian_phone, c.insurer_code, c.allergies, c.chronic_conditions, c.notes, v_user, v_user
  from jsonb_to_recordset(p_children) as c(id uuid, first_name text, last_name text, birth_date date,
       group_name text, guardian_name text, guardian_phone text, insurer_code text, allergies text,
       chronic_conditions text, notes text);

  insert into public.medication_plans (id, camp_id, child_id, drug_name, dose_text, route, schedule_times,
                                       as_needed, starts_on, ends_on, instructions, created_by_id, updated_by_id)
  select p.id, v_camp, p.child_id, p.drug_name, p.dose_text, p.route::public.medication_route,
         p.schedule_times, p.as_needed, p.starts_on, p.ends_on, p.instructions, v_user, v_user
  from jsonb_to_recordset(p_plans) as p(id uuid, child_id uuid, drug_name text, dose_text text, route text,
       schedule_times text[], as_needed boolean, starts_on date, ends_on date, instructions text);

  insert into public.dose_events (id, camp_id, child_id, plan_id, slot_at, status, note, recorded_by_id,
                                  recorded_by_name, device_id, recorded_at)
  select d.id, v_camp, d.child_id, d.plan_id, d.slot_at, d.status::public.dose_status, d.note, v_user,
         v_medic, v_device, d.recorded_at
  from jsonb_to_recordset(p_doses) as d(id uuid, child_id uuid, plan_id uuid, slot_at timestamptz,
       status text, note text, recorded_at timestamptz);

  -- Two passes: entries first, then the tick checks, because the same-camp
  -- trigger looks the tick up and row order inside one statement is not promised.
  for v_pass in 1..2 loop
    insert into public.diary_entries (id, camp_id, child_id, kind, occurred_at, summary, details, body_view,
                                      body_x, body_y, body_region, data, follow_up_of_id, recorded_by_id,
                                      recorded_by_name, device_id, recorded_at)
    select e.id, v_camp, e.child_id, e.kind::public.diary_entry_kind, e.occurred_at, e.summary, e.details,
           e.body_view::public.body_view, e.body_x, e.body_y, e.body_region, e.data, e.follow_up_of_id,
           v_user, v_medic, v_device, e.recorded_at
    from jsonb_to_recordset(p_entries) as e(id uuid, child_id uuid, kind text, occurred_at timestamptz,
         summary text, details text, body_view text, body_x real, body_y real, body_region text, data jsonb,
         follow_up_of_id uuid, recorded_at timestamptz)
    where (e.follow_up_of_id is null) = (v_pass = 1);
  end loop;

  if p_link is not null then
    insert into public.parent_links (id, camp_id, child_id, token_hash, created_by_id, expires_at)
    values ((p_link->>'id')::uuid, v_camp, (p_link->>'child_id')::uuid,
            decode(p_link->>'token_hash', 'hex'), v_user, p_expires_at);
  end if;

  return 'created';
end $$;

revoke execute on function app.provision_demo_camp(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, timestamptz, int)
  from public;
grant execute on function app.provision_demo_camp(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, timestamptz, int)
  to zdravka_app;
