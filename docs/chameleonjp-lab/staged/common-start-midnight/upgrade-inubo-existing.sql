-- Manual candidate for a matching already installed Inubo guest batch receiver.
-- No automatic execution, registration, permission or admission changes.
begin;
do $guard$
declare h text;
begin
 select md5(p.prosrc) into h from pg_catalog.pg_proc p
 where p.oid=pg_catalog.to_regprocedure('public.inubo_record_guest_batch_v1(uuid,date,bigint,bigint,uuid[])')
   and p.prosecdef and p.prorettype='jsonb'::regtype
   and p.proconfig @> array['search_path=""','lock_timeout=100ms'];
 if h is null or h not in ('a7371b0dcfa244e524c2d76eaf85aec9','8a187b394ee2794cc2a4bfe20c4ea691') then
  raise exception 'Inubo receiver signature, settings or source differs from the reviewed version';
 end if;
end
$guard$;
CREATE OR REPLACE FUNCTION public.inubo_record_guest_batch_v1(p_producer_id uuid,p_play_day date,p_from bigint,p_total bigint,p_receipts uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='100ms' AS $body$
DECLARE
 v_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
 v_control inubo_ranking_private.guest_batch_control_v1%ROWTYPE;
 v_n integer;
 v_now timestamptz;
 v_today date:=(statement_timestamp() AT TIME ZONE 'Asia/Tokyo')::date;
 v_minute timestamptz;
 v_v1_used bigint;
 v_old bigint;
 v_cursor bigint;
 v_used integer;
 v_id uuid;
 v_existing uuid;
 v_row record;
 v_credit integer := 0;
 v_slots integer := 0;
BEGIN
 -- postgres bounds also reject non-1-based and multidimensional SQL inputs.
 IF p_producer_id IS NULL OR p_producer_id::text !~ v_uuid OR p_play_day IS NULL OR NOT isfinite(p_play_day)
  OR p_from IS NULL OR p_from NOT BETWEEN 1 AND 2147483647 OR p_total IS NULL OR p_total NOT BETWEEN 1 AND 2147483647
  OR array_ndims(p_receipts) IS DISTINCT FROM 1 OR array_lower(p_receipts,1) IS DISTINCT FROM 1 THEN
  RETURN jsonb_build_object('status','invalid','reason','invalid_input');
 END IF;
 v_n:=cardinality(p_receipts);
 IF v_n NOT BETWEEN 1 AND 30 OR p_from+v_n-1>p_total OR EXISTS(
    SELECT 1 FROM unnest(p_receipts) id WHERE id IS NULL OR id::text !~ v_uuid) THEN
  RETURN jsonb_build_object('status','invalid','reason','invalid_receipts');
 END IF;
 -- Same admission fence as exact legacy guest_start(uuid) definition.
 IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('inubo_guest_starts:minute_cap',0::bigint)) THEN
  RETURN jsonb_build_object('status','retry','accepted_total',null,'retry_after_seconds',2);
 END IF;
 SELECT * INTO v_control FROM inubo_ranking_private.guest_batch_control_v1 WHERE singleton;
 SELECT coalesce((SELECT accepted_total FROM inubo_ranking_private.guest_batch_cursor_v1
 WHERE producer_id=p_producer_id AND play_day=p_play_day),0) INTO v_old;
 -- Previously accepted prefixes remain replayable after disabling new admissions.
 FOR v_row IN SELECT value AS id,p_from+ordinality-1 AS seq
  FROM unnest(p_receipts) WITH ORDINALITY AS u(value,ordinality) WHERE p_from+ordinality-1 <= v_old
 LOOP
  SELECT run_id INTO v_existing FROM inubo_ranking_private.guest_batch_receipts_v1
  WHERE producer_id=p_producer_id AND play_day=p_play_day AND ordinal=v_row.seq;
  IF v_existing IS DISTINCT FROM v_row.id THEN
   RETURN jsonb_build_object('status','conflict','reason','receipt_mismatch','ordinal',v_row.seq,'accepted_total',v_old);
  END IF;
 END LOOP;
 IF p_from+v_n-1<=v_old THEN
  RETURN jsonb_build_object('status','accepted','accepted_total',v_old,'retry_after_seconds',null);
 END IF;
 IF NOT coalesce(v_control.accepting,false) THEN
  RETURN jsonb_build_object('status','disabled','accepted_total',v_old,'retry_after_seconds',60);
 END IF;
 IF p_play_day<v_control.first_play_day THEN
  RETURN jsonb_build_object('status','invalid','reason','day_before_rollout','accepted_total',v_old);
 END IF;
 IF p_play_day>v_today THEN
  IF p_play_day>v_today+1 THEN
   RETURN jsonb_build_object('status','retry','reason','clock_skew','accepted_total',v_old,'retry_after_seconds',480);
  END IF;
  RETURN jsonb_build_object('status','retry','reason','day_pending','accepted_total',v_old,
   'retry_after_seconds',least(480,greatest(1,ceil(extract(epoch from (((v_today+1)::timestamp at time zone 'Asia/Tokyo')-statement_timestamp())))))::integer);
 END IF;
 IF p_from>v_old+1 THEN
  RETURN jsonb_build_object('status','retry','reason','missing_prefix','accepted_total',v_old,'retry_after_seconds',2);
 END IF;

 v_now:=clock_timestamp();
 v_minute:=greatest(date_trunc('minute',v_now),v_control.minute_at);
 v_used:=CASE WHEN v_control.minute_at=v_minute THEN v_control.credits ELSE 0 END;
 -- Existing V1 rate cap is never bypassed by a newer writer.
 SELECT count(*) INTO v_v1_used FROM inubo_ranking_private.guest_starts WHERE started_at>=v_now-interval '1 minute';
 v_cursor:=v_old;
 FOR v_row IN SELECT value AS id,p_from+ordinality-1 AS seq
  FROM unnest(p_receipts) WITH ORDINALITY AS u(value,ordinality) WHERE p_from+ordinality-1>v_old ORDER BY ordinality
 LOOP
  IF v_used+v_slots>=120 OR v_v1_used+v_credit>=10000 THEN EXIT; END IF;
  -- Existing named (or guest) receipt can consume its ordinal, but not another
  -- count. If a subsequent named START races, the existing NOT EXISTS union
  -- suppresses the anonymous counterpart, preserving named time proof and totals.
  IF NOT EXISTS(SELECT 1 FROM inubo_ranking_private.runs WHERE run_id=v_row.id) THEN
   INSERT INTO inubo_ranking_private.guest_starts(run_id) VALUES(v_row.id) ON CONFLICT DO NOTHING RETURNING run_id INTO v_id;
   IF FOUND THEN
    INSERT INTO inubo_ranking_private.guest_batch_start_days_v1 VALUES(v_id,p_play_day);
    v_credit:=v_credit+1;
   END IF;
  END IF;
  INSERT INTO inubo_ranking_private.guest_batch_receipts_v1 VALUES(p_producer_id,p_play_day,v_row.seq,v_row.id);
  v_cursor:=v_row.seq;
  v_slots:=v_slots+1;
 END LOOP;
 IF v_cursor>v_old THEN
  INSERT INTO inubo_ranking_private.guest_batch_cursor_v1 VALUES (p_producer_id,p_play_day,v_cursor)
    ON CONFLICT(producer_id,play_day) DO UPDATE SET accepted_total=excluded.accepted_total;
 END IF;
 -- Bound new ordinal writes even when every UUID is already an existing
 -- named/guest receipt. A replay of existing ordinals does not use the cap.
 IF v_slots>0 THEN
  UPDATE inubo_ranking_private.guest_batch_control_v1 SET minute_at=v_minute,credits=v_used+v_slots WHERE singleton;
 END IF;
 RETURN jsonb_build_object('status',CASE WHEN v_cursor=v_old THEN 'retry' ELSE 'accepted' END,
   'accepted_total',v_cursor,'retry_after_seconds',CASE WHEN v_cursor<p_from+v_n-1 THEN 60 ELSE null END);
EXCEPTION WHEN lock_not_available OR serialization_failure OR deadlock_detected THEN
 RETURN jsonb_build_object('status','retry','accepted_total',null,'retry_after_seconds',2);
END;
$body$;
commit;
