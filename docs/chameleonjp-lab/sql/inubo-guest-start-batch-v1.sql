-- Candidate only. Apply after the existing inubo ranking and Lab integration migrations.
-- Separate server/reader review and explicit activation required.
BEGIN;
CREATE TABLE inubo_ranking_private.guest_batch_control_v1 (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 accepting boolean NOT NULL DEFAULT false,
 first_play_day date,
 minute_at timestamptz,
 credits integer NOT NULL DEFAULT 0 CHECK (credits BETWEEN 0 AND 120)
);
INSERT INTO inubo_ranking_private.guest_batch_control_v1 DEFAULT VALUES;
CREATE TABLE inubo_ranking_private.guest_batch_cursor_v1 (
 producer_id uuid NOT NULL, play_day date NOT NULL,
 accepted_total bigint NOT NULL CHECK(accepted_total BETWEEN 1 AND 2147483647),
 PRIMARY KEY(producer_id,play_day)
);
CREATE TABLE inubo_ranking_private.guest_batch_receipts_v1 (
 producer_id uuid NOT NULL, play_day date NOT NULL, ordinal bigint NOT NULL,
 run_id uuid NOT NULL, PRIMARY KEY(producer_id,play_day,ordinal)
);
CREATE TABLE inubo_ranking_private.guest_batch_start_days_v1 (
 run_id uuid PRIMARY KEY REFERENCES inubo_ranking_private.guest_starts(run_id),
 play_day date NOT NULL CHECK(isfinite(play_day))
);
CREATE INDEX inubo_guest_batch_play_day_v1 ON inubo_ranking_private.guest_batch_start_days_v1(play_day);
ALTER TABLE inubo_ranking_private.guest_batch_control_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE inubo_ranking_private.guest_batch_cursor_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE inubo_ranking_private.guest_batch_receipts_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE inubo_ranking_private.guest_batch_start_days_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON inubo_ranking_private.guest_batch_control_v1,inubo_ranking_private.guest_batch_cursor_v1,
 inubo_ranking_private.guest_batch_receipts_v1,inubo_ranking_private.guest_batch_start_days_v1
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION inubo_ranking_private.set_guest_batch_v1(p_accepting boolean)
RETURNS boolean LANGUAGE plpgsql SET search_path='' SET lock_timeout='100ms' AS $body$
BEGIN
 IF p_accepting IS NULL OR NOT pg_catalog.pg_try_advisory_xact_lock(
  pg_catalog.hashtextextended('inubo_guest_starts:minute_cap',0::bigint)) THEN RETURN false; END IF;
 UPDATE inubo_ranking_private.guest_batch_control_v1 SET accepting=p_accepting,
 first_play_day=CASE WHEN p_accepting THEN coalesce(first_play_day,(statement_timestamp() AT TIME ZONE 'Asia/Tokyo')::date) ELSE first_play_day END;
 RETURN FOUND;
END;
$body$;
REVOKE ALL ON FUNCTION inubo_ranking_private.set_guest_batch_v1(boolean) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.inubo_record_guest_batch_v1(p_producer_id uuid,p_play_day date,p_from bigint,p_total bigint,p_receipts uuid[])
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
REVOKE ALL ON FUNCTION public.inubo_record_guest_batch_v1(uuid,date,bigint,bigint,uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inubo_record_guest_batch_v1(uuid,date,bigint,bigint,uuid[]) TO anon,authenticated;

-- No duplicate run_id and no rewrite of actual V1/named acceptance timestamps.
-- Only the reader's day uses the saved occurrence day of a fresh batch receipt.
CREATE FUNCTION inubo_ranking_private.play_days_v1()
RETURNS TABLE(play_day date,total_play_count bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $body$
 SELECT p.play_day,count(*) FROM (
  SELECT (r.started_at AT TIME ZONE 'Asia/Tokyo')::date AS play_day
  FROM inubo_ranking_private.runs r
  UNION ALL
  SELECT coalesce(d.play_day,(g.started_at AT TIME ZONE 'Asia/Tokyo')::date)
  FROM inubo_ranking_private.guest_starts g
  LEFT JOIN inubo_ranking_private.guest_batch_start_days_v1 d USING (run_id)
  WHERE NOT EXISTS (SELECT 1 FROM inubo_ranking_private.runs r WHERE r.run_id=g.run_id)
 ) p GROUP BY p.play_day
$body$;
REVOKE ALL ON FUNCTION inubo_ranking_private.play_days_v1() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
