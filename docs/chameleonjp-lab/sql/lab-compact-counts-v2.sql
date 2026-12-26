-- Apply once in one transaction. Existing public signatures and ACLs stay in place.
set local lock_timeout = '2s';
create table private.lab_replay_blocks_v2 (
  game_slug text not null references private.lab_counted_start_modes_v1(game_slug),
  local_day date not null,
  shard smallint not null,
  ids uuid[] not null check(cardinality(ids)>0),
  moments timestamptz[],
  primary key (shard,game_slug,local_day),
  check (moments is null or cardinality(ids)=cardinality(moments))
);
alter table private.lab_replay_blocks_v2 enable row level security;
revoke all on private.lab_replay_blocks_v2 from public,anon,authenticated,service_role;

-- Resolve both sides in ONE snapshot so a compaction cannot hide a retry.
CREATE OR REPLACE FUNCTION public.lab_record_play_start_v1(p_play_id uuid, p_game_slug text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_recorded_game text;
begin
  if p_play_id is null or p_game_slug is null or p_game_slug='head_spinner' or length(p_game_slug) > 80 then
    return false;
  end if;
  if p_play_id::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    return false;
  end if;

  -- Serialize admissions within a mode so the write ceiling holds during a burst.
  perform 1 from private.lab_counted_start_modes_v1 m
    join public.games g on g.game_slug = m.game_slug
    where m.game_slug = p_game_slug and g.is_active is true for update of m;
  if not found then return false; end if;

  select q.game_slug into v_recorded_game from (
    select s.game_slug from private.lab_counted_starts_v1 s where s.play_id = p_play_id
    union all
    select b.game_slug from private.lab_replay_blocks_v2 b
      where b.shard = (get_byte(uuid_send(p_play_id),0) / 4)::smallint and p_play_id=any(b.ids)
  ) q limit 1;
  if found then return v_recorded_game = p_game_slug; end if;

  if (select count(*) from private.lab_counted_starts_v1 s
      where s.game_slug = p_game_slug
        and s.started_at >= pg_catalog.now() - interval '1 minute') +
      coalesce((select a.credit_used from private.lab_play_batch_admission_v1 a
        where a.game_slug=p_game_slug and a.minute_start=date_trunc('minute',now())),0) >= 120 then
    return false;
  end if;

  insert into private.lab_counted_starts_v1(play_id, game_slug)
    values (p_play_id, p_game_slug) on conflict (play_id) do nothing
    returning game_slug into v_recorded_game;
  if found then return true; end if;

  select s.game_slug into v_recorded_game
  from private.lab_counted_starts_v1 s where s.play_id = p_play_id;
  return coalesce(v_recorded_game = p_game_slug, false);
end;
$function$
;

-- No score or player APIs change. Only games without a result linked to a start
-- can accept cumulative credits. The original spinner projection stays separate.
CREATE OR REPLACE FUNCTION private.lab_record_play_start_batch_v1(p_producer_id uuid, p_game_slug text, p_play_day date, p_total bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '100ms'
AS $function$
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
  if auth.uid() is not null or (p_game_slug is distinct from 'head_spinner' and p_game_slug not in ('kubitori_hyakushou','usagi_no_hoshihiroi','irregular','santa_-flyingdisc','korenanda','inu_to_amayadori',
        'porch_pirate','liquid_reversi','rotation_reversi')) then
    return jsonb_build_object('status','disabled','accepted_total',null,'retry_after_seconds',60);
  end if;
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
  if p_game_slug <> 'head_spinner' then
    -- Honor the old rolling window on mixed-client deployments.
    perform 1 from private.lab_counted_start_modes_v1 where game_slug=p_game_slug for update;
  end if;
  if v_used >= 120 then
    return jsonb_build_object('status', 'retry', 'accepted_total', v_old, 'retry_after_seconds', 60);
  end if;
  -- Pilot budgets: partial acknowledgement is durable, and the client retains the rest.
  v_delta := least(p_total - v_old, 30, 120 - v_used)::integer;
  if p_game_slug <> 'head_spinner' then
    v_delta := least(v_delta,120-v_used-(select count(*) from private.lab_counted_starts_v1 s
      where s.game_slug=p_game_slug and s.started_at>=now()-interval '1 minute'));
    if v_delta<=0 then
      return jsonb_build_object('status','retry','accepted_total',v_old,'retry_after_seconds',90);
    end if;
  end if;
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
$function$
;

CREATE OR REPLACE FUNCTION public.get_game_play_stats(p_game_slug text)
 RETURNS TABLE(total_play_count bigint, player_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with game as (
    select pg_catalog.lower(pg_catalog.btrim(coalesce(p_game_slug, ''))) as slug
  ), named as (
    select coalesce(sum(pc.play_count), 0)::bigint as total, count(*)::bigint as players
    from private.get_game_player_counts_v1(p_game_slug) as pc
  )
  select coalesce(
    (select m.legacy_play_count + coalesce(c.accepted_count, 0)
       + coalesce((select sum(d.play_count)::bigint from private.lab_play_batch_days_v1 d
             where d.game_slug=m.game_slug and m.game_slug <> 'head_spinner'),0)
     from private.lab_counted_start_modes_v1 m
     left join private.lab_counted_start_totals_v1 c using (game_slug)
     where m.game_slug = game.slug),
    named.total + case game.slug
      when 'takkeu' then (select count(*) from private.takkeu_guest_plays_v1)
      when 'iroate' then (select count(*) from private.iroate_guest_plays_v1)
      when 'ironarabe' then (select count(*) from private.ironarabe_guest_plays_v1)
      else 0::bigint end), named.players
  from game cross join named;
$function$
;

-- Full JST days use the already-maintained day counters. Only the two boundary
-- days need timestamps. New cumulative credits have JST day precision.
CREATE OR REPLACE FUNCTION lab_ranking_private.game_plays_between(p_from timestamp with time zone, p_until timestamp with time zone)
 RETURNS TABLE(game_slug text, play_count bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with modes as (
    select g.game_slug as slug, p_from as lo, p_until as hi, least(p_until, m.enabled_at) as legacy_end
    from public.games g
    left join private.lab_counted_start_modes_v1 m on m.game_slug = g.game_slug
    where g.is_active and g.game_slug <> 'songen_wo_kakeyouka3'
  ), dedicated(slug, played_at) as (
    select 'ikagetto', started_at from ikagetto_ranking_private.runs where mode = 'fishing'
    union all select 'inubo', started_at from inubo_ranking_private.runs
    union all select 'inubo', g.started_at from inubo_ranking_private.guest_starts g
      where not exists (select from inubo_ranking_private.runs r where r.run_id = g.run_id)
    union all select 'chameleol', received_at from private.kamereoru_launches
    union all select 'junglegym_onigokko', started_at from jungle_gym_ranking.runs
    union all select 'medjedshin_ha_mamotteru', started_at from medjed_ranking_private.runs
    union all select 'songen_wo_kakeyouka3_online', to_timestamp(started_at_ms / 1000.0)
      from songen3_online_ranking.events where kind = 'start'
    union all select game_slug, started_at from private.sabasaba_run_sessions
    union all select game_slug, started_at from private.tomatoku_runs_v1
  ), common_modes as (
    select * from modes where slug not in ('ikagetto','inubo','chameleol','junglegym_onigokko',
      'medjedshin_ha_mamotteru','songen_wo_kakeyouka3_online','sabasaba_normal','sabasaba_endless','tomatoku_competition_v1')
  ), named_sources(slug, player, n) as (
    select m.slug, s.normalized_name, count(*) from common_modes m join private.game_play_sessions s
      on s.game_slug = m.slug and s.started_at >= m.lo and s.started_at < m.legacy_end
      group by 1, 2
    union all
    -- Some older games send only a score. Prefer the start timestamp for linked submissions.
    select m.slug, s.normalized_name, count(*) from common_modes m join public.score_runs s
      on s.game_slug = m.slug and s.created_at >= m.lo
      left join private.game_play_sessions r on r.play_id = s.play_id and r.game_slug = s.game_slug
      where coalesce(r.started_at, s.created_at) >= m.lo and coalesce(r.started_at, s.created_at) < m.legacy_end
      group by 1, 2
    union all
    -- Sainome creates its single event at start with a provisional retire result.
    select m.slug, e.normalized_name, count(*) from common_modes m join public.game_play_events e
      on e.game_slug = m.slug and e.created_at >= m.lo and e.created_at < m.legacy_end
      where e.result_type = 'play' or (m.slug = 'sainome_300_seconds' and e.play_id is not null)
      group by 1, 2
  ), guests(slug, played_at) as (
    select 'iroate', started_at from private.iroate_guest_plays_v1
    union all select 'ironarabe', started_at from private.ironarabe_guest_plays_v1
    union all select 'takkeu', started_at from private.takkeu_guest_plays_v1
    union all select game_slug, started_at from private.faitofuraito_guest_plays_v1
  ), totals(slug, n) as (
    -- The card includes this unmeasured quantity plus independently counted starts.
    -- Do not guess a daily split or charge all of it to the report date.
    select b.game_slug, b.quantity
    from private.lab_reported_play_baselines_v1 b
    join modes m on m.slug = b.game_slug
    where b.game_slug = 'liquid_reversi' and b.meaning = 'unmeasured_addition'
      -- Pin the original public release to this report even if the catalog is re-dated.
      and b.reported_on = date '2026-12-12'
      and p_from <= timestamptz '2026-12-05 00:00:00+09'
      and p_until >= b.created_at
      and (p_until at time zone 'Asia/Tokyo')::date >= b.reported_on
    union all
    -- The card includes this report plus subsequent, independently counted starts.
    -- Do not guess a daily split or charge all of it to the report date.
    select b.game_slug, b.quantity
    from private.lab_reported_play_baselines_v1 b
    join modes m on m.slug = b.game_slug
    where b.game_slug = 'rotation_reversi' and b.meaning = 'reported_total'
      -- Pin the original public release to this report even if the catalog is re-dated.
      and b.reported_on = date '2026-12-12'
      and p_from <= timestamptz '2026-12-10 00:00:00+09'
      and p_until >= b.created_at
      and (p_until at time zone 'Asia/Tokyo')::date >= b.reported_on
    union all
    select m.slug, d.accepted_count from modes m join private.lab_counted_start_days_v1 d
      on d.game_slug=m.slug and d.local_day >= (m.lo at time zone 'Asia/Tokyo')::date
        and d.local_day < (m.hi at time zone 'Asia/Tokyo')::date
        and (d.local_day::timestamp at time zone 'Asia/Tokyo') >= m.lo
    union all
    select m.slug, count(*) from modes m
      cross join lateral (
        select (m.lo at time zone 'Asia/Tokyo')::date as local_day
          where (m.lo at time zone 'Asia/Tokyo')::time <> time '00:00'
        union
        select (m.hi at time zone 'Asia/Tokyo')::date
          where (m.hi at time zone 'Asia/Tokyo')::time <> time '00:00'
      ) edge
      cross join lateral (
        select s.started_at from private.lab_counted_starts_v1 s
          where s.game_slug=m.slug
            and s.started_at >= (edge.local_day::timestamp at time zone 'Asia/Tokyo')
            and s.started_at < ((edge.local_day+1)::timestamp at time zone 'Asia/Tokyo')
        union all
        select unnest(b.moments) from private.lab_replay_blocks_v2 b
          where b.game_slug=m.slug and b.local_day=edge.local_day
      ) r
      where r.started_at >= greatest(m.lo,m.legacy_end) and r.started_at < m.hi group by 1
    union all
    select m.slug, b.play_count from modes m join private.lab_play_batch_days_v1 b
      on b.game_slug=m.slug and m.slug <> 'head_spinner'
      and b.play_day >= (m.lo at time zone 'Asia/Tokyo')::date
      and b.play_day <= ((m.hi - interval '1 microsecond') at time zone 'Asia/Tokyo')::date
      and m.hi>m.lo
    union all
    select m.slug, count(*) from modes m join dedicated d on m.slug = d.slug
      and d.played_at >= m.lo and d.played_at < m.legacy_end group by 1
    union all
    select m.slug, count(*) from common_modes m join guests g on m.slug = g.slug
      and g.played_at >= m.lo and g.played_at < m.legacy_end group by 1
    union all
    -- The legacy receipts and sessions overlap. Keep the existing per-player maximum rule.
    select s.slug, max(s.n) from named_sources s group by s.slug, s.player
  )
  select t.slug, sum(t.n)::bigint from totals t group by t.slug order by sum(t.n) desc, t.slug;
$function$
;

-- An admission is never counted again when compressed. Keep the exact UUID set
-- for offline retries. Time offsets are needed only for rolling month edges.
create function private.lab_compact_starts_v2()
returns bigint language plpgsql security invoker set search_path='' as $body$
declare
  today date := (now() at time zone 'Asia/Tokyo')::date;
  n bigint;
  packed bigint;
begin
  if not pg_try_advisory_xact_lock(711205221) then return 0; end if;
  -- A missing counter must fail closed. Include only games with no receipt FK.
  with moved as (
    delete from private.lab_counted_starts_v1 s
      where s.game_slug in ('kubitori_hyakushou','usagi_no_hoshihiroi','irregular','santa_-flyingdisc','korenanda','inu_to_amayadori',
        'porch_pirate','liquid_reversi','rotation_reversi','galaxy_shark','mojisu_mahou')
        and s.started_at < (today::timestamp at time zone 'Asia/Tokyo')
        and exists(select from private.lab_counted_start_modes_v1 m
          where m.game_slug=s.game_slug and m.enabled_at<=s.started_at)
    returning s.play_id,s.game_slug,s.started_at
  ), blocks as (
    insert into private.lab_replay_blocks_v2(game_slug,local_day,shard,ids,moments)
      select game_slug,(started_at at time zone 'Asia/Tokyo')::date,
        (get_byte(uuid_send(play_id),0)/4)::smallint,
        array_agg(play_id order by play_id),array_agg(started_at order by play_id)
      from moved group by 1,2,3
      returning game_slug,local_day,cardinality(ids) as amount
  )
  select (select count(*) from moved),coalesce(sum(amount),0) into n,packed from blocks;
  if n<>packed then raise exception 'Start packing mismatch'; end if;
  if n>0 and exists(
    with packed_days as (
      select game_slug,local_day,sum(cardinality(ids)) as qty
      from private.lab_replay_blocks_v2 group by 1,2
    ), aggregate_check as (
      select game_slug,sum(accepted_count) as qty from private.lab_counted_start_days_v1 group by 1
    )
    select 1 from packed_days p left join private.lab_counted_start_days_v1 d using(game_slug,local_day)
      left join private.lab_counted_start_totals_v1 t using(game_slug)
      left join aggregate_check a using(game_slug)
    where p.qty is distinct from d.accepted_count or a.qty is distinct from t.accepted_count
  ) then raise exception 'Daily/lifetime counters differ from receipts'; end if;
  update private.lab_replay_blocks_v2 set moments=null
    where local_day < today-35 and moments is not null;
  return n;
end
$body$;
revoke all on function private.lab_compact_starts_v2() from public,anon,authenticated,service_role;
create index lab_replay_blocks_v2_game_day on private.lab_replay_blocks_v2(game_slug,local_day);
