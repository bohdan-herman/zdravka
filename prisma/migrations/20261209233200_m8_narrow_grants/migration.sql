-- M8 fix L-5, L-15 — narrower grants.
-- L-5: zdravka_app had table-wide UPDATE on camps and child_documents. No
-- route writes is_demo, purge_after, demo_expires_at or object_key, but any
-- future path could, and readDocument serves whatever object_key a row
-- names (T-35 assumes keys are always derived). Column grants now list only
-- what the API writes, and a CHECK ties every object key to its row.
-- L-15: the SECURITY DEFINER trigger functions kept the default PUBLIC
-- EXECUTE. They cannot be called outside a trigger; revoking it makes the
-- catalog match the "narrow grants" rule.

revoke update on public.camps from zdravka_app;
grant update (name, closed_at, reports_published_at, version, updated_at)
  on public.camps to zdravka_app;

revoke update on public.child_documents from zdravka_app;
grant update (status, stored_at, deleted_at, version, updated_at)
  on public.child_documents to zdravka_app;

-- The R2 key is derived from the row (ADR-0007): camps/{camp}/children/{child}/{document}.
alter table public.child_documents
  add constraint child_documents_object_key_ck
  check (object_key = 'camps/' || camp_id || '/children/' || child_id || '/' || id);

revoke execute on function app.on_auth_user_created(), app.on_profile_renamed(),
  app.assert_same_camp(), app.on_camp_created(), app.capture_change(),
  app.forbid_update_delete() from public;
