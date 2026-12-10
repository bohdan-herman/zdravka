-- QA-API-7/8 — the parent report needs two facts about entries that RLS
-- hides from the parent link (`parent_visible = false`), without their text:
--   * which of the child's entries a later entry corrects. A correction the
--     medic keeps internal must still retire the original, or the family
--     sees the record the medic corrected (*Zlomená ruka* instead of nothing);
--   * the outcome of each dose review, so a possible double dose the medic
--     resolved as "one dose given" is counted once.
-- Both functions read only the child of the request's valid parent link.

create function app.report_superseded_entry_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select e.supersedes_id
    from public.diary_entries e
    join app.parent_scope() s on s.camp_id = e.camp_id and s.child_id = e.child_id
   where e.supersedes_id is not null
$$;

create function app.report_dose_reviews()
returns table (dose_event_id uuid, outcome text, recorded_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.resolves_dose_event_id, e.data ->> 'outcome', e.recorded_at
    from public.diary_entries e
    join app.parent_scope() s on s.camp_id = e.camp_id and s.child_id = e.child_id
   where e.kind = 'dose_review' and e.resolves_dose_event_id is not null
$$;

revoke execute on function app.report_superseded_entry_ids(), app.report_dose_reviews() from public;
grant execute on function app.report_superseded_entry_ids(), app.report_dose_reviews() to zdravka_app;
