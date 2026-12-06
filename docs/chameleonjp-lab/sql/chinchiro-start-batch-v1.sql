-- Chinchiro receipt batching: run after the disabled-by-default Lab v1 batch foundation.
-- Existing lifetime count and score foreign keys use the canonical one-row-per-play ledger.
begin;
create table private.chinchiro_batch_policy_v1 (
  singleton boolean primary key default true check(singleton),
  accepting boolean not null default false,
  first_play_day date
);
insert into private.chinchiro_batch_policy_v1 values (true,false,null);
create table private.chinchiro_batch_cursor_v1 (
  producer_id uuid primary key,
  accepted_through bigint not null check (accepted_through between 1 and 2147483647)
);
create table private.chinchiro_batch_slots_v1 (
  producer_id uuid not null references private.chinchiro_batch_cursor_v1(producer_id),
  slot bigint not null check (slot between 1 and 2147483647),
  play_id uuid not null references private.lab_counted_starts_v1(play_id),
  play_day date not null,
  primary key (producer_id,slot)
);
create table private.chinchiro_batch_start_days_v1 (
  play_id uuid primary key references private.lab_counted_starts_v1(play_id),
  play_day date not null
);
create index chinchiro_batch_start_days_day on private.chinchiro_batch_start_days_v1(play_day);
alter table private.chinchiro_batch_policy_v1 enable row level security;
alter table private.chinchiro_batch_cursor_v1 enable row level security;
alter table private.chinchiro_batch_slots_v1 enable row level security;
alter table private.chinchiro_batch_start_days_v1 enable row level security;
revoke all on private.chinchiro_batch_policy_v1, private.chinchiro_batch_cursor_v1,
  private.chinchiro_batch_slots_v1, private.chinchiro_batch_start_days_v1 from public,anon,authenticated,service_role;

create function public.chinchiro_start_batch_v1(p_producer_id uuid,p_from bigint,p_play_ids uuid[],p_play_days date[])
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='100ms' as $f$
declare
  slug constant text := 'otoshidama_chinchiro';
  format constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
  today date := (statement_timestamp() at time zone 'Asia/Tokyo')::date;
  first_day date;
  accepted bigint;
  size integer := cardinality(p_play_ids);
  slot_no bigint;
  i integer;
  existing text;
  credits integer;
  inserted boolean;
begin
  if p_producer_id is null or p_producer_id::text !~ format or p_from is null
    or p_from not between 1 and 2147483647 or size is null or size not between 1 and 30
    or p_play_days is null or cardinality(p_play_days) <> size
    or array_ndims(p_play_ids) <> 1 or array_ndims(p_play_days) <> 1
    or array_lower(p_play_ids,1) <> 1 or array_lower(p_play_days,1) <> 1
    or p_from + size - 1 > 2147483647 then
    return jsonb_build_object('status','invalid','reason','invalid_input','accepted_through',null);
  end if;
  if exists(select from unnest(p_play_ids,p_play_days) as x(id,day)
        where id is null or id::text !~ format or day is null or not isfinite(day))
    or (select count(distinct id) from unnest(p_play_ids) as x(id)) <> size then
    return jsonb_build_object('status','invalid','reason','invalid_input','accepted_through',null);
  end if;

  -- A quick disabled outcome avoids contending during staged deployment or maintenance.
  if not exists(select from private.chinchiro_batch_policy_v1 where accepting and first_play_day is not null) then
    return jsonb_build_object('status','disabled','accepted_through',null,'retry_after_seconds',300);
  end if;
  -- The same row serialized by the pre-existing common and Chinchiro v1 writers.
  perform 1 from private.lab_counted_start_modes_v1 where game_slug=slug for update nowait;
  if not found then
    return jsonb_build_object('status','disabled','accepted_through',null,'retry_after_seconds',300);
  end if;
  select p.first_play_day into first_day from private.chinchiro_batch_policy_v1 p
  join public.games g on g.game_slug=slug and g.is_active
  where p.accepting;
  if first_day is null then
    return jsonb_build_object('status','disabled','accepted_through',null,'retry_after_seconds',300);
  end if;
  select c.accepted_through into accepted from private.chinchiro_batch_cursor_v1 c where c.producer_id=p_producer_id;
  accepted := coalesce(accepted,0);
  if p_from > accepted + 1 then
    return jsonb_build_object('status','retry','reason','missing_prefix','accepted_through',accepted,'retry_after_seconds',15);
  end if;
  if exists(select from unnest(p_play_ids,p_play_days) with ordinality as x(id,day,pos)
    left join private.chinchiro_batch_slots_v1 b on b.producer_id=p_producer_id and b.slot=p_from + x.pos - 1
    where p_from + x.pos - 1 <= accepted and (b.play_id is distinct from x.id or b.play_day is distinct from x.day)) then
    return jsonb_build_object('status','invalid','reason','slot_conflict','accepted_through',accepted);
  end if;
  if p_from + size - 1 <= accepted then
    return jsonb_build_object('status','accepted','accepted_through',accepted,'retry_after_seconds',null);
  end if;
  if exists(select from unnest(p_play_ids,p_play_days) with ordinality as x(id,day,pos)
    left join private.lab_counted_starts_v1 s on s.play_id=x.id
    where p_from + x.pos - 1 > accepted and
      (x.day < first_day or (s.play_id is not null and s.game_slug <> slug))) then
    return jsonb_build_object('status','invalid','reason','receipt_conflict_or_day_before_rollout','accepted_through',accepted);
  end if;
  if exists(select from unnest(p_play_days) with ordinality as x(day,pos)
      where p_from + x.pos - 1 > accepted and x.day > today) then
    return jsonb_build_object('status','retry','reason','future_day','accepted_through',accepted,'retry_after_seconds',300);
  end if;

  select greatest(0,120-count(*))::integer into credits from private.lab_counted_starts_v1 s
    where s.game_slug=slug and s.started_at >= now() - interval '1 minute';
  for i in greatest(1,(accepted-p_from+2)::integer)..size loop
    slot_no := p_from+i-1;
    select s.game_slug into existing from private.lab_counted_starts_v1 s where s.play_id=p_play_ids[i];
    if existing is null then
      if credits=0 then exit; end if;
      insert into private.lab_counted_starts_v1(play_id,game_slug) values(p_play_ids[i],slug)
        on conflict (play_id) do nothing;
      inserted := found;
      if inserted then
        insert into private.chinchiro_batch_start_days_v1 values(p_play_ids[i],p_play_days[i]);
        credits := credits - 1;
      else
        select s.game_slug into existing from private.lab_counted_starts_v1 s where s.play_id=p_play_ids[i];
        if existing is distinct from slug then
          return jsonb_build_object('status','invalid','reason','receipt_conflict','accepted_through',accepted);
        end if;
      end if;
    elsif existing <> slug then
      return jsonb_build_object('status','invalid','reason','receipt_conflict','accepted_through',accepted);
    end if;
    insert into private.chinchiro_batch_cursor_v1 values(p_producer_id,slot_no)
      on conflict (producer_id) do update set accepted_through=excluded.accepted_through;
    insert into private.chinchiro_batch_slots_v1 values(p_producer_id,slot_no,p_play_ids[i],p_play_days[i]);
    accepted := slot_no;
  end loop;
  return jsonb_build_object('status','accepted','accepted_through',accepted,
    'retry_after_seconds',case when accepted < p_from+size-1 then 60 else null end);
exception when lock_not_available or serialization_failure or deadlock_detected then
  return jsonb_build_object('status','retry','accepted_through',null,'retry_after_seconds',2);
end;
$f$;
revoke all on function public.chinchiro_start_batch_v1(uuid,bigint,uuid[],date[]) from public,anon,authenticated,service_role;
grant execute on function public.chinchiro_start_batch_v1(uuid,bigint,uuid[],date[]) to anon;

-- Serialize owner-controlled transition with every old/new receipt writer.
create function private.set_chinchiro_batch_v1(p_accepting boolean)
returns boolean language plpgsql set search_path='' set lock_timeout='100ms' as $f$
begin
  if p_accepting is null then return false; end if;
  perform 1 from private.lab_counted_start_modes_v1 where game_slug='otoshidama_chinchiro' for update nowait;
  if not found then return false; end if;
  if p_accepting and not exists(select from public.games where game_slug='otoshidama_chinchiro' and is_active) then
    return false;
  end if;
  update private.chinchiro_batch_policy_v1 set accepting=p_accepting,
    first_play_day=case when p_accepting then coalesce(first_play_day,(statement_timestamp() at time zone 'Asia/Tokyo')::date)
                        else first_play_day end;
  return found;
exception when lock_not_available then return false;
end;
$f$;
revoke all on function private.set_chinchiro_batch_v1(boolean) from public,anon,authenticated,service_role;

-- Preserve shared Lab batch counters and count these receipt-owned starts by their immutable day only once.
do $guard$
begin
 if to_regclass('private.lab_play_batch_days_v1') is null
   or position('private.lab_play_batch_days_v1' in pg_get_functiondef(
     'lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure))=0 then
   raise exception 'Requires verified Lab batch foundation dated reader';
 end if;
end;
$guard$;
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
      on s.game_slug = m.slug and s.started_at >= greatest(m.lo, m.legacy_end) and s.started_at < m.hi
      where m.slug <> 'otoshidama_chinchiro' or not exists (
        select 1 from private.chinchiro_batch_start_days_v1 c where c.play_id=s.play_id
      ) group by 1
    union all
    select m.slug, count(*) from modes m
    join private.chinchiro_batch_start_days_v1 c
      on m.slug='otoshidama_chinchiro' and c.play_day >= (m.lo at time zone 'Asia/Tokyo')::date
      and c.play_day < (m.hi at time zone 'Asia/Tokyo')::date
          + case when (m.hi at time zone 'Asia/Tokyo')::time > time '00:00' then 1 else 0 end
    where m.lo < m.hi group by 1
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
commit;
