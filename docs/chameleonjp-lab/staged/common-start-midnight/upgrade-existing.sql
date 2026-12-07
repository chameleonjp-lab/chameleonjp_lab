-- Manual upgrade candidate for an already installed exact v1.
-- Not a migration, no automatic run. Do not use while service is unavailable.
begin;
do $guard$
declare h text;
begin
 select md5(p.prosrc) into h from pg_catalog.pg_proc p
 where p.oid=pg_catalog.to_regprocedure('public.lab_record_play_start_batch_v1(uuid,text,date,bigint)')
   and p.prosecdef and p.prorettype='jsonb'::regtype
   and p.proconfig @> array['search_path=""','lock_timeout=100ms'];
 if h is null or h not in ('8eb7fdee6a8dbcc6e30e54ce543e0d39','0cf486925c463b4a47367159d198e92e') then
  raise exception 'Batch receiver signature, settings or source differs from the reviewed version';
 end if;
end
$guard$;
create or replace function public.lab_record_play_start_batch_v1(p_producer_id uuid, p_game_slug text, p_play_day date, p_total bigint)
returns jsonb
language plpgsql security definer
set search_path = ''
set lock_timeout = '100ms'
as $function$
declare
  v_today date := (statement_timestamp() at time zone 'Asia/Tokyo')::date;
  v_minute timestamptz;
  v_previous_minute timestamptz;
  v_first_day date;
  v_old bigint;
  v_used integer;
  v_delta integer;
  v_accepted bigint;
begin
  if p_producer_id is null or p_producer_id::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
     or p_game_slug is null or length(p_game_slug) > 80 or p_game_slug !~ '^[a-z0-9][a-z0-9_-]*$'
     or p_play_day is null or not isfinite(p_play_day) or p_total is null or p_total not between 1 and 2147483647 then
    return jsonb_build_object('status', 'invalid', 'reason', 'invalid_input', 'accepted_total', null, 'retry_after_seconds', null);
  end if;
  select m.first_play_day into v_first_day from private.lab_play_batch_modes_v1 m
  join public.games g on g.game_slug = m.game_slug
  where m.game_slug = p_game_slug and m.accepting and g.is_active is true;
  if not found then
    return jsonb_build_object('status', 'disabled', 'accepted_total', null, 'retry_after_seconds', 60);
  end if;
  if p_play_day < v_first_day then
    -- Keep a diagnostic, but do not credit dates before the agreed cutover.
    return jsonb_build_object('status', 'invalid', 'reason', 'day_before_rollout', 'accepted_total', null, 'retry_after_seconds', null);
  end if;
  if p_play_day > v_today then
    -- A browser a few seconds ahead near JST midnight must not lose its
    -- whole producer/day backlog. No counters are changed before retry.
    if p_play_day > v_today + 1 then
      return jsonb_build_object('status','retry','reason','clock_skew','accepted_total',null,'retry_after_seconds',480);
    end if;
    return jsonb_build_object('status','retry','reason','day_pending','accepted_total',null,
      'retry_after_seconds',least(480,greatest(1,ceil(extract(epoch from (((v_today+1)::timestamp at time zone 'Asia/Tokyo')-statement_timestamp())))))::integer);
  end if;
  select h.accepted_total into v_old from private.lab_play_batch_highwater_v1 h
  where h.game_slug = p_game_slug and h.play_day = p_play_day and h.producer_id = p_producer_id;
  if v_old is not null and p_total <= v_old then
    return jsonb_build_object('status', 'accepted', 'accepted_total', v_old, 'retry_after_seconds', null);
  end if;
  if not pg_try_advisory_xact_lock(hashtextextended('lab-play-batch-v1:' || p_game_slug, 0)) then
    return jsonb_build_object('status', 'retry', 'accepted_total', null, 'retry_after_seconds', 2);
  end if;
  -- Re-read after locking, including the owner's reversible activation flag.
  select m.first_play_day into v_first_day from private.lab_play_batch_modes_v1 m
  join public.games g on g.game_slug = m.game_slug
  where m.game_slug = p_game_slug and m.accepting and g.is_active is true;
  if not found then
    return jsonb_build_object('status', 'disabled', 'accepted_total', null, 'retry_after_seconds', 60);
  end if;
  select h.accepted_total into v_old from private.lab_play_batch_highwater_v1 h
  where h.game_slug = p_game_slug and h.play_day = p_play_day and h.producer_id = p_producer_id;
  v_old := coalesce(v_old, 0);
  if p_total <= v_old then
    return jsonb_build_object('status', 'accepted', 'accepted_total', v_old, 'retry_after_seconds', null);
  end if;
  select a.minute_start, a.credit_used into v_previous_minute, v_used
  from private.lab_play_batch_admission_v1 a where a.game_slug = p_game_slug;
  v_minute := greatest(date_trunc('minute', clock_timestamp()), v_previous_minute);
  v_used := case when v_previous_minute = v_minute then coalesce(v_used, 0) else 0 end;
  if v_used >= 120 then
    return jsonb_build_object('status', 'retry', 'accepted_total', v_old, 'retry_after_seconds', 60);
  end if;
  -- Pilot budgets: partial acknowledgement is durable, and the client retains the rest.
  v_delta := least(p_total - v_old, 30, 120 - v_used)::integer;
  v_accepted := v_old + v_delta;
  insert into private.lab_play_batch_admission_v1 (game_slug, minute_start, credit_used)
    values (p_game_slug, v_minute, v_used + v_delta)
    on conflict (game_slug) do update set minute_start = excluded.minute_start, credit_used = excluded.credit_used;
  insert into private.lab_play_batch_highwater_v1 (game_slug, play_day, producer_id, accepted_total)
    values (p_game_slug, p_play_day, p_producer_id, v_accepted)
    on conflict (game_slug, play_day, producer_id) do update set accepted_total = excluded.accepted_total;
  insert into private.lab_play_batch_days_v1 as d(game_slug, play_day, play_count)
    values (p_game_slug, p_play_day, v_delta)
    on conflict (game_slug, play_day) do update set play_count = d.play_count + excluded.play_count;
  return jsonb_build_object('status', 'accepted', 'accepted_total', v_accepted,
    'retry_after_seconds', case when v_accepted < p_total then 60 else null end);
exception when lock_not_available or serialization_failure or deadlock_detected then
  -- This exception block rolls back every high-water/admission/aggregate update together.
  return jsonb_build_object('status', 'retry', 'accepted_total', null, 'retry_after_seconds', 2);
end;
$function$;
commit;
