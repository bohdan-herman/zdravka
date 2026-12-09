-- M8 fix — the parent API reads its camp through a narrow function (US-13,
-- US-19; T-23).
-- The parent form and report show the camp's name and dates and apply the
-- declaration date rule, but camps_select admits members only (a parent link
-- must not see the camp row, M1.4), so every parent request answered 410.
-- This function returns only what the parent pages need, only for the camp of
-- a valid link (app.parent_scope), and nothing for anyone else.

create function app.parent_camp()
returns table (name text, starts_on date, ends_on date, timezone text, is_demo boolean,
               closed_at timestamptz, reports_published_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.name, c.starts_on, c.ends_on, c.timezone, c.is_demo, c.closed_at, c.reports_published_at
  from public.camps c
  where c.id = (select s.camp_id from app.parent_scope() s)
$$;

revoke execute on function app.parent_camp() from public;
grant execute on function app.parent_camp() to zdravka_app;
