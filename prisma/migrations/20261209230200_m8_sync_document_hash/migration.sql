-- M8 fix — documents sync with their SHA-256 (M6.1, ADR-0007/0008).
-- The M2 capture function dropped every `sha256` column from sync payloads,
-- but the only such column is child_documents.sha256 and the M6 sync contract
-- (ChildDocumentRow) carries it and the device's child_documents row requires
-- it. Every pull that reached a document failed validation and answered 500. The hash is integrity metadata, not a secret; the token
-- hash, R2 object key and demo expiry stay on the server.

create or replace function app.capture_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row  jsonb;
  v_camp uuid;
  v_seq  bigint;
  v_op   public.sync_op;
begin
  -- The retention purge deletes whole camps; their change log goes with them.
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
