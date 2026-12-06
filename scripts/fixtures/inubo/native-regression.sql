-- Source inputs are exact pinned migrations, installed by the guarded fixture.
DO $test$
DECLARE
 src constant uuid:='00ba7c00-0000-4000-8000-000000000001';
 a constant uuid:='00ba7c00-0000-4000-8000-000000000011';
 b constant uuid:='00ba7c00-0000-4000-8000-000000000012';
 c constant uuid:='00ba7c00-0000-4000-8000-000000000013';
 named constant uuid:='00ba7c00-0000-4000-8000-000000000014';
 participant constant uuid:='00ba7c00-0000-4000-8000-000000000015';
 t date:=(statement_timestamp() AT TIME ZONE 'Asia/Tokyo')::date;
 j jsonb;
 started timestamptz;
 n bigint;
BEGIN
 IF current_database()<>'inubo_batch_fixture' OR inet_server_addr() IS NOT NULL OR
 current_setting('server_version_num')::integer/10000<>17 THEN
 RAISE EXCEPTION 'use disposable isolated PostgreSQL 17 only'; END IF;
 j:=public.inubo_record_guest_batch_v1(src,t,1,1,array[a]);
 IF j->>'status' IS DISTINCT FROM 'disabled' THEN RAISE EXCEPTION 'default off: %',j; END IF;
 IF NOT inubo_ranking_private.set_guest_batch_v1(true) THEN RAISE EXCEPTION 'activation fixture'; END IF;
 -- Synthetic test clock: no reliance on midnight or changing production dates.
 UPDATE inubo_ranking_private.guest_batch_control_v1 SET first_play_day=t-1;
 IF public.start_inubo_guest_play_v1(a) <> 'accepted' THEN RAISE EXCEPTION 'legacy v1 failed'; END IF;
 IF public.inubo_ranking_start(named,participant,'park','park-1','rules-1','shiba','fixture',true) <> 'accepted'
 THEN RAISE EXCEPTION 'named start failed'; END IF;
 j:=public.inubo_record_guest_batch_v1(src,t-1,2,4,array[a]);
 IF j->>'reason' IS DISTINCT FROM 'missing_prefix' THEN RAISE EXCEPTION 'out-of-order accepted: %',j; END IF;
 j:=public.inubo_record_guest_batch_v1(src,t-1,1,4,array[a,b,named,c]);
 IF (j->>'accepted_total')::bigint IS DISTINCT FROM 4 THEN RAISE EXCEPTION 'prefix: %',j; END IF;
 IF (SELECT count(*) FROM inubo_ranking_private.guest_starts) <> 3
  OR (SELECT count(*) FROM inubo_ranking_private.guest_batch_start_days_v1) <> 2 THEN
  RAISE EXCEPTION 'legacy/named counted as new'; END IF;
 IF public.start_inubo_guest_play_v1(b) <> 'duplicate' THEN RAISE EXCEPTION 'v1 after batch must dedupe'; END IF;
 IF (SELECT total_play_count FROM inubo_ranking_private.play_days_v1() WHERE play_day=t-1) IS DISTINCT FROM 2::bigint
 OR (SELECT total_play_count FROM inubo_ranking_private.play_days_v1() WHERE play_day=t) IS DISTINCT FROM 2::bigint
 OR (SELECT total_play_count FROM public.get_inubo_play_stats_v1()) IS DISTINCT FROM 4::bigint
 THEN RAISE EXCEPTION 'original V1 and batch JST days/counts did not agree'; END IF;
 SELECT started_at INTO started FROM inubo_ranking_private.guest_starts WHERE run_id=b;
 IF (started AT TIME ZONE 'Asia/Tokyo')::date IS DISTINCT FROM t THEN
  RAISE EXCEPTION 'original admission timestamp was rewritten'; END IF;
 IF public.inubo_ranking_start(b,participant,'park','park-1','rules-1','shiba','fixture',true) <> 'accepted'
 THEN RAISE EXCEPTION 'named START behavior changed'; END IF;
 IF (SELECT total_play_count FROM inubo_ranking_private.play_days_v1() WHERE play_day=t-1) IS DISTINCT FROM 1::bigint
 OR (SELECT total_play_count FROM inubo_ranking_private.play_days_v1() WHERE play_day=t) IS DISTINCT FROM 3::bigint
 OR (SELECT total_play_count FROM public.get_inubo_play_stats_v1()) IS DISTINCT FROM 4::bigint THEN
 RAISE EXCEPTION 'late named START resurrected duplicate count'; END IF;
 j:=public.inubo_record_guest_batch_v1(src,t-1,1,4,array[a,b,named,c]);
 IF (j->>'accepted_total')::bigint IS DISTINCT FROM 4 THEN RAISE EXCEPTION 'replay changed cursor: %',j; END IF;
 j:=public.inubo_record_guest_batch_v1(src,t-1,1,4,array[b,a,named,c]);
 IF j->>'status' IS DISTINCT FROM 'conflict' THEN RAISE EXCEPTION 'replaced historical ordinal'; END IF;
 UPDATE inubo_ranking_private.guest_batch_control_v1 SET minute_at=date_trunc('minute',clock_timestamp())+interval '1 minute',credits=120;
 j:=public.inubo_record_guest_batch_v1(src,t-1,5,5,array['00ba7c00-0000-4000-8000-000000000016'::uuid]);
 IF j->>'status' IS DISTINCT FROM 'retry' OR (j->>'accepted_total')::bigint IS DISTINCT FROM 4 THEN
 RAISE EXCEPTION 'cap was not retryable: %',j; END IF;
 PERFORM inubo_ranking_private.set_guest_batch_v1(false);
 j:=public.inubo_record_guest_batch_v1(src,t-1,1,4,array[a,b,named,c]);
 IF j->>'status' IS DISTINCT FROM 'accepted' OR (j->>'accepted_total')::bigint IS DISTINCT FROM 4 THEN
 RAISE EXCEPTION 'known prefix is not readable under rollback: %',j; END IF;
 IF has_table_privilege('anon','inubo_ranking_private.guest_batch_start_days_v1','SELECT')
 OR has_function_privilege('anon','inubo_ranking_private.set_guest_batch_v1(boolean)','EXECUTE') THEN
 RAISE EXCEPTION 'private access exposed'; END IF;
END;
$test$;
