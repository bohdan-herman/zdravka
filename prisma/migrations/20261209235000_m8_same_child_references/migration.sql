-- QA-API-1/2/3 — optional references of a diary entry must point at the SAME
-- CHILD, not only the same camp. Before, a correction of Tomáš's entry could
-- supersede Anna's entry, a follow-up could check another child's tick, and a
-- dose review could resolve another child's dose: Anna's record then showed
-- as corrected or resolved by a record in someone else's file.
-- The API refuses these first (`sync/push.ts`); this trigger is the second line.

create or replace function app.assert_same_camp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'diary_entries' then
    if new.supersedes_id is not null and not exists (
         select 1 from public.diary_entries e
         where e.id = new.supersedes_id and e.camp_id = new.camp_id and e.child_id = new.child_id) then
      raise exception 'supersedes_id must reference an entry of the same child' using errcode = '23503';
    end if;
    if new.follow_up_of_id is not null and not exists (
         select 1 from public.diary_entries e
         where e.id = new.follow_up_of_id and e.camp_id = new.camp_id and e.child_id = new.child_id
           and e.kind = 'tick') then
      raise exception 'follow_up_of_id must reference a tick entry of the same child' using errcode = '23503';
    end if;
    if new.resolves_dose_event_id is not null and not exists (
         select 1 from public.dose_events d
         where d.id = new.resolves_dose_event_id and d.camp_id = new.camp_id and d.child_id = new.child_id) then
      raise exception 'resolves_dose_event_id must reference a dose of the same child' using errcode = '23503';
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
