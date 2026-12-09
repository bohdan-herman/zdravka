-- M8 fix M-2 — per-actor quotas on camp creation and demos.
-- The demo's daily cap was global only, so one script could take all of it
-- and lock real visitors out, and POST /camps had no bound beyond the rate
-- limit. Now, under the existing advisory locks:
--   * a user creates at most 10 camps in 24 hours (app.create_camp);
--   * a user provisions at most 3 app demos in 24 hours, and one network
--     (a keyed daily HMAC of the IP, computed by the Worker) at most 5 web
--     demos in 24 hours (app.claim_demo_quota).
-- The global cap in app.provision_demo_camp stays. Quota refusals raise
-- SQLSTATE ZQ001, which the API answers as 429 quota_exceeded.

-- CreateTable
CREATE TABLE "app"."demo_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "requester_hash" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "demo_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "demo_requests_requester_hash_created_at_idx" ON "app"."demo_requests"("requester_hash", "created_at");

alter table app.demo_requests
  add constraint demo_requests_hash_ck check (octet_length(requester_hash) = 32);

-- Same signature and behaviour as in the M1 baseline, plus the per-user quota.
create or replace function app.create_camp(p_id uuid, p_name text, p_starts_on date, p_ends_on date,
                                           p_timezone text, p_purge_after date, p_is_demo boolean)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c_per_user constant integer := 10;
  v_user   uuid := app.current_user_id();
  v_recent integer;
begin
  if v_user is null then
    raise exception 'no actor' using errcode = '42501';
  end if;

  -- Serialised per user so parallel requests cannot all pass the count.
  perform pg_advisory_xact_lock(hashtext('app.create_camp'), hashtext(v_user::text));
  select count(*) into v_recent from public.camps
   where created_by_id = v_user and created_at > now() - interval '24 hours';
  if v_recent >= c_per_user then
    raise exception 'camp quota reached' using errcode = 'ZQ001';
  end if;

  insert into public.camps (id, name, starts_on, ends_on, timezone, purge_after, is_demo,
                            demo_expires_at, created_by_id, created_at, updated_at)
  values (p_id, p_name, p_starts_on, p_ends_on, p_timezone, p_purge_after, p_is_demo,
          case when p_is_demo then now() + interval '7 days' end, v_user, now(), now());
  return p_id;
end $$;

-- Claims one demo for the current user (app demo) or for p_requester (web
-- demo, no user). Runs in the provisioning transaction, under the demo lock,
-- so a later failure rolls the claim back with the camp.
create function app.claim_demo_quota(p_requester bytea)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  c_per_user      constant integer := 3;
  c_per_requester constant integer := 5;
  v_user  uuid := app.current_user_id();
  v_count integer;
begin
  if v_user is null and p_requester is null then
    raise exception 'no actor' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('app.provision_demo_camp'));

  if v_user is not null then
    select count(*) into v_count from public.camps
     where created_by_id = v_user and is_demo and created_at > now() - interval '24 hours';
    if v_count >= c_per_user then
      raise exception 'demo quota reached' using errcode = 'ZQ001';
    end if;
  end if;

  if p_requester is not null then
    delete from app.demo_requests where created_at <= now() - interval '24 hours';
    select count(*) into v_count from app.demo_requests where requester_hash = p_requester;
    if v_count >= c_per_requester then
      raise exception 'demo quota reached' using errcode = 'ZQ001';
    end if;
    insert into app.demo_requests (requester_hash) values (p_requester);
  end if;
end $$;

revoke execute on function app.claim_demo_quota(bytea) from public;
grant execute on function app.claim_demo_quota(bytea) to zdravka_app;
