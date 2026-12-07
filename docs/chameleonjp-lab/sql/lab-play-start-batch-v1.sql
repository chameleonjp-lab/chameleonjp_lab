-- Candidate only; apply only after reviewing the isolated test and activation order.
BEGIN;

create table private.lab_play_batch_modes_v1 (
  game_slug text primary key references private.lab_counted_start_modes_v1(game_slug),
  first_play_day date not null default ((statement_timestamp() at time zone 'Asia/Tokyo')::date),
  accepting boolean not null default false
);
create table private.lab_play_batch_highwater_v1 (
  game_slug text not null references private.lab_play_batch_modes_v1(game_slug),
  play_day date not null,
  producer_id uuid not null,
  accepted_total bigint not null check (accepted_total between 1 and 2147483647),
  primary key(game_slug, play_day, producer_id)
);
create table private.lab_play_batch_days_v1 (
  game_slug text not null references private.lab_play_batch_modes_v1(game_slug),
  play_day date not null,
  play_count bigint not null check (play_count > 0),
  primary key(game_slug, play_day)
);
create table private.lab_play_batch_admission_v1 (
  game_slug text primary key references private.lab_play_batch_modes_v1(game_slug),
  minute_start timestamptz not null,
  credit_used integer not null check (credit_used between 1 and 120)
);
alter table private.lab_play_batch_modes_v1 enable row level security;
alter table private.lab_play_batch_highwater_v1 enable row level security;
alter table private.lab_play_batch_days_v1 enable row level security;
alter table private.lab_play_batch_admission_v1 enable row level security;
revoke all on private.lab_play_batch_modes_v1, private.lab_play_batch_highwater_v1,
  private.lab_play_batch_days_v1, private.lab_play_batch_admission_v1 from public, anon, authenticated, service_role;

-- Existing reader function owners are not changed by CREATE OR REPLACE. Fail
-- the migration rather than silently breaking those definer readers.
do $guard$
begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in ('get_game_play_stats','lab_monthly_game_plays_v1')
       or n.nspname = 'lab_ranking_private' and p.proname = 'play_summary_v1')
      and p.prosecdef and p.proowner <> (select oid from pg_roles where rolname = current_user)
  ) then
    raise exception 'Batch table owner does not match existing SECURITY DEFINER readers';
  end if;
end
$guard$;

create function public.lab_record_play_start_batch_v1(p_producer_id uuid, p_game_slug text, p_play_day date, p_total bigint)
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
revoke all on function public.lab_record_play_start_batch_v1(uuid,text,date,bigint) from public, anon, authenticated, service_role;
grant execute on function public.lab_record_play_start_batch_v1(uuid,text,date,bigint) to anon;

-- Manual owner-only control. Disable, never delete: existing high-water and
-- date rows survive reactivation and no compromised producer can reset them.
create function private.set_lab_play_batch_v1(p_game_slug text, p_accepting boolean)
returns boolean
language plpgsql security invoker set search_path = ''
set lock_timeout = '100ms'
as $control$
begin
  if p_game_slug is null or p_accepting is null or
     not pg_try_advisory_xact_lock(hashtextextended('lab-play-batch-v1:' || p_game_slug, 0)) then return false; end if;
  if not p_accepting then
    update private.lab_play_batch_modes_v1 set accepting=false where game_slug=p_game_slug;
    return found;
  end if;
  insert into private.lab_play_batch_modes_v1(game_slug, accepting)
  select m.game_slug, true from private.lab_counted_start_modes_v1 m
  join public.games g on g.game_slug=m.game_slug
  where m.game_slug=p_game_slug and g.is_active is true
  on conflict (game_slug) do update set accepting=true;
  return found;
end
$control$;
revoke all on function private.set_lab_play_batch_v1(text,boolean) from public, anon, authenticated, service_role;

-- These two exact existing readers are extended additively (Lab 1d740d7).
create or replace function public.get_game_play_stats(p_game_slug text)
returns table(total_play_count bigint, player_count bigint)
language sql
stable
security definer
set search_path = ''
as $function$
  with game as (
    select pg_catalog.lower(pg_catalog.btrim(coalesce(p_game_slug, ''))) as slug
  ), named as (
    select coalesce(sum(pc.play_count), 0)::bigint as total, count(*)::bigint as players
    from private.get_game_player_counts_v1(p_game_slug) as pc
  )
  select coalesce(
    (select m.legacy_play_count + (select count(*) from private.lab_counted_starts_v1 s
                                  where s.game_slug = m.game_slug)
     from private.lab_counted_start_modes_v1 m where m.game_slug = game.slug),
    named.total + case game.slug
      when 'takkeu' then (select count(*) from private.takkeu_guest_plays_v1)
      when 'iroate' then (select count(*) from private.iroate_guest_plays_v1)
      when 'ironarabe' then (select count(*) from private.ironarabe_guest_plays_v1)
      else 0::bigint end)
    + coalesce((select sum(b.play_count)::bigint from private.lab_play_batch_days_v1 b
                where b.game_slug = game.slug), 0::bigint),
    named.players
  from game cross join named;
$function$;

create or replace function lab_ranking_private.game_plays_between(p_from timestamptz, p_until timestamptz)
returns table (game_slug text, play_count bigint)
language sql stable security invoker set search_path = ''
as $body$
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
    select m.slug, count(*) from modes m join private.lab_counted_starts_v1 s
      on s.game_slug = m.slug and s.started_at >= greatest(m.lo, m.legacy_end) and s.started_at < m.hi group by 1
    union all
    select m.slug, count(*) from modes m join dedicated d on m.slug = d.slug
      and d.played_at >= m.lo and d.played_at < m.legacy_end group by 1
    union all
    select m.slug, count(*) from common_modes m join guests g on m.slug = g.slug
      and g.played_at >= m.lo and g.played_at < m.legacy_end group by 1
    union all
    -- Batch counts are intentionally day-granular. Include a whole JST day
    -- when it overlaps the window; existing event-level logic is unchanged.
    select m.slug, sum(b.play_count)::bigint from modes m join private.lab_play_batch_days_v1 b
      on b.game_slug=m.slug and b.play_day >= (m.lo at time zone 'Asia/Tokyo')::date
      and b.play_day < (m.hi at time zone 'Asia/Tokyo')::date
          + case when (m.hi at time zone 'Asia/Tokyo')::time > time '00:00' then 1 else 0 end
      where m.lo < m.hi group by m.slug
    union all
    -- The legacy receipts and sessions overlap. Keep the existing per-player maximum rule.
    select s.slug, max(s.n) from named_sources s group by s.slug, s.player
  )
  select t.slug, sum(t.n)::bigint from totals t group by t.slug order by sum(t.n) desc, t.slug;
$body$;
notify pgrst, 'reload schema';
COMMIT;
