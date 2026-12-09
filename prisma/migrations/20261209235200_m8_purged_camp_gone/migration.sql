-- G-5 — a purged camp answers pull with 410 Gone (architecture § 8.4), not
-- 403. The camp and its members are gone, so RLS can no longer tell a purged
-- camp from a stranger's camp; the purge log can. The answer is one boolean
-- about a camp id the caller already holds (random UUID) — no camp data.

create function app.camp_purged(p_camp uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.current_user_id() is not null
     and exists (select 1 from public.purge_log p where p.camp_id = p_camp)
$$;

revoke execute on function app.camp_purged(uuid) from public;
grant execute on function app.camp_purged(uuid) to zdravka_app;
