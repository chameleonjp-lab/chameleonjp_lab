-- Owner-only read query, not a migration/approval to switch.
-- A nonempty shared ledger, a shared enrollment, or unverifiable pre-release
-- live writes requires an independently reviewed reconciliation plan.
with slugs(slug) as (values ('tomatoku'::text),('tomatoku_competition_v1'::text))
select slug,
  (select count(*) from private.game_play_sessions q where q.game_slug=s.slug) common_sessions,
  (select count(*) from public.score_runs q where q.game_slug=s.slug) common_score_runs_review_separately,
  (select count(*) from public.game_play_events q where q.game_slug=s.slug) common_events,
  (select count(*) from private.lab_counted_starts_v1 q where q.game_slug=s.slug) exact_starts,
  (select count(*) from private.lab_counted_start_modes_v1 q where q.game_slug=s.slug) exact_modes,
  (select count(*) from private.lab_start_receipt_jst_all_v1 q where q.game_slug=s.slug) exact_day_rows,
  (select count(*) from private.lab_play_batch_modes_v1 q where q.game_slug=s.slug) scalar_modes,
  (select count(*) from private.lab_play_batch_days_v1 q where q.game_slug=s.slug) scalar_days,
  (select count(*) from private.lab_play_batch_highwater_v1 q where q.game_slug=s.slug) scalar_highwaters,
  (select count(*) from private.lab_dedicated_receipt_jst_v1 q where q.game_slug=s.slug) dedicated_day_rows,
  (select count(*) from private.tomatoku_runs_v1 q where q.game_slug=s.slug and q.started_at is not null) live_verified_starts
from slugs s;

-- Catalog visibility and effective privileges; report only, never GRANT.
select proname,pg_get_userbyid(proowner) as wrapper_owner,
 pg_catalog.has_schema_privilege(proowner,'private','USAGE') as private_usage,
 pg_catalog.has_schema_privilege(proowner,'lab_ranking_private','USAGE') as lab_usage,
 pg_catalog.has_table_privilege(proowner,'private.tomatoku_canonical_start_evidence_v1','SELECT') as evidence_read,
 pg_catalog.has_table_privilege(proowner,'lab_ranking_private.tomatoku_reader_control_v1','SELECT') as control_read,
 pg_catalog.has_function_privilege(proowner,'lab_ranking_private.tomatoku_dedicated_reader_active_v1()','EXECUTE') as getter_use
from pg_catalog.pg_proc where oid in (
 pg_catalog.to_regprocedure('public.lab_monthly_game_plays_v1()'),
 pg_catalog.to_regprocedure('lab_ranking_private.play_summary_v1()')
);
