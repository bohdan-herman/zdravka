-- M8 fix N-2 (residual of M-2) — quotas per network, not only per user.
-- Throw-away anonymous accounts made the per-user quotas cheap to bypass:
-- one network could sign in again and again and take app demos and camps
-- with each new user. Now every expensive step is also counted per network
-- (a keyed HMAC of the IPv4 address or the IPv6 /64, computed by the Worker
-- with a key derived from the auth secret) over a rolling 24 hours:
--   * demos (app and web together): 5 per network (app.claim_demo_quota);
--   * camp creations: 10 per network (the API, app.claim_network_quota);
--   * anonymous sign-ups: 30 per network (the API, app.claim_network_quota).
-- The per-user quotas and the global demo cap stay. The old table held a
-- daily hash under the raw secret, so its rows cannot be carried over; they
-- were at most 24 hours old and only counted demos.

-- DropTable
DROP TABLE "app"."demo_requests";

-- CreateTable
CREATE TABLE "app"."network_claims" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "kind" TEXT NOT NULL,
    "requester_hash" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "network_claims_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "network_claims_kind_requester_hash_created_at_idx" ON "app"."network_claims"("kind", "requester_hash", "created_at");

-- CreateIndex
CREATE INDEX "network_claims_created_at_idx" ON "app"."network_claims"("created_at");

alter table app.network_claims
  add constraint network_claims_kind_ck check (kind in ('demo', 'camp', 'sign_up')),
  add constraint network_claims_hash_ck check (octet_length(requester_hash) = 32);

-- Claims one unit of p_kind for the network p_requester, or raises ZQ001 when
-- the network has used its quota in the last 24 hours. Serialised per kind
-- and network, so parallel requests cannot all pass the count. Runs in the
-- caller's transaction: a later failure rolls the claim back.
create function app.claim_network_quota(p_kind text, p_requester bytea)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_limit integer := case p_kind when 'demo' then 5 when 'camp' then 10 when 'sign_up' then 30 end;
  v_count integer;
begin
  if v_limit is null or p_requester is null then
    raise exception 'unknown quota or no network' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('app.claim_network_quota'),
                                hashtext(p_kind || ':' || encode(p_requester, 'hex')));
  delete from app.network_claims where created_at <= now() - interval '24 hours';
  select count(*) into v_count from app.network_claims
   where kind = p_kind and requester_hash = p_requester;
  if v_count >= v_limit then
    raise exception 'network quota reached' using errcode = 'ZQ001';
  end if;
  insert into app.network_claims (kind, requester_hash) values (p_kind, p_requester);
end $$;

-- Claims one demo: for the current user (app demo, at most 3 in 24 hours)
-- and always for the network (app and web demos alike). Runs in the
-- provisioning transaction, under the demo lock.
create or replace function app.claim_demo_quota(p_requester bytea)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  c_per_user constant integer := 3;
  v_user  uuid := app.current_user_id();
  v_count integer;
begin
  if p_requester is null then
    raise exception 'no network' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('app.provision_demo_camp'));

  if v_user is not null then
    select count(*) into v_count from public.camps
     where created_by_id = v_user and is_demo and created_at > now() - interval '24 hours';
    if v_count >= c_per_user then
      raise exception 'demo quota reached' using errcode = 'ZQ001';
    end if;
  end if;

  perform app.claim_network_quota('demo', p_requester);
end $$;

revoke execute on function app.claim_network_quota(text, bytea) from public;
grant execute on function app.claim_network_quota(text, bytea) to zdravka_app;
