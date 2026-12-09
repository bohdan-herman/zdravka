-- M5 — parent links, submissions and Android push (db/rls.sql § 7b; ADR-0004, ADR-0009).
-- Hand-written: SECURITY DEFINER functions and change-capture triggers only;
-- the tables, grants and policies exist since the init and M1 migrations.

-- 7b. Resolve a parent link by token hash, before app.parent_link_id is set.
--     Returns no row for unknown, revoked or expired links (no oracle) and
--     stamps last_used_at for the medic's link status.
create function app.resolve_parent_link(p_token_hash bytea)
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

-- Push targets for a new submission (ADR-0009): Android push tokens of the
-- camp's active medics. Callable only inside the camp's own context — the
-- parent link that just submitted, or a member — so it is no token oracle.
create function app.camp_medic_push_tokens(p_camp uuid)
returns table (push_token text)
language sql stable security definer set search_path = '' as $$
  select d.push_token
  from public.devices d
  join public.camp_members m on m.user_id = d.user_id
  where m.camp_id = p_camp
    and m.role = 'medic'
    and m.revoked_at is null
    and d.platform = 'android'
    and d.push_enabled
    and d.push_token is not null
    and (p_camp in (select s.camp_id from app.parent_scope() s)
         or p_camp in (select app.member_camp_ids()))
$$;

-- Expo answered DeviceNotRegistered: the token is dead whoever owns it.
-- Clears exactly that token; reveals nothing.
create function app.clear_push_token(p_token text)
returns void
language sql security definer set search_path = '' as $$
  update public.devices set push_token = null, updated_at = now() where push_token = p_token
$$;

revoke execute on function app.resolve_parent_link(bytea), app.camp_medic_push_tokens(uuid),
  app.clear_push_token(text) from public;
grant execute on function app.resolve_parent_link(bytea), app.camp_medic_push_tokens(uuid),
  app.clear_push_token(text) to zdravka_app;

-- Change capture (ADR-0008): the inbox and link status reach medic devices only.
create trigger z_capture after insert or update on public.parent_links
  for each row execute function app.capture_change('parent_link', 'medic');
create trigger z_capture after insert on public.parent_submissions
  for each row execute function app.capture_change('parent_submission', 'medic');
create trigger z_capture after insert on public.submission_reviews
  for each row execute function app.capture_change('submission_review', 'medic');
