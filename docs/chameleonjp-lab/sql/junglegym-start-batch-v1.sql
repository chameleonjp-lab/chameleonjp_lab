-- Lab #122 integrated; exact reader pinned from main 0c11b970f3c6048a188c407dbedd8cc60d6ed9c0.
-- Apply once, after original Jungle ranking and Lab shared JST migrations, with flags OFF.
begin;
do $guard$
begin
  if (select md5(prosrc) from pg_catalog.pg_proc
      where oid='lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure)
       is distinct from '9e01fea42afec2ed774b41c8c5f1c256' then
    raise exception 'Expected the verified post-Lab-122 period reader; rebase instead of replacing';
  end if;
  if to_regclass('jungle_gym_ranking.batch_policy_v1') is not null then
    raise exception 'Candidate was previously deployed: reconcile receipts without backfill before applying';
  end if;
end
$guard$;

create table jungle_gym_ranking.batch_start_days_v1 (
  run_id uuid primary key references jungle_gym_ranking.runs(run_id),
  play_day date not null check (isfinite(play_day))
);
create index junglegym_batch_start_day on jungle_gym_ranking.batch_start_days_v1(play_day);
alter table jungle_gym_ranking.batch_start_days_v1 enable row level security;
revoke all on jungle_gym_ranking.batch_start_days_v1 from public,anon,authenticated,service_role;

-- An extension adds a new namespaced source row and a matching exact exclusion
-- in that source leg. Do not reuse a namespace or trust UUID uniqueness across ledgers.
create view private.lab_dedicated_receipt_jst_v1 with (security_invoker=true) as
  select 'jungle_gym_ranking.runs'::text as source,
         'junglegym_onigokko'::text as game_slug,
         d.run_id as receipt_id,d.play_day
  from jungle_gym_ranking.batch_start_days_v1 d;
revoke all on private.lab_dedicated_receipt_jst_v1 from public,anon,authenticated,service_role;

create table jungle_gym_ranking.batch_policy_v1 (
  mode text primary key check (mode in ('normal','hard','oni_hard')),
  accepting boolean not null default false,
  first_play_day date,
  bucket_start timestamptz not null default '-infinity',
  used integer not null default 0 check (used between 0 and 120)
);
insert into jungle_gym_ranking.batch_policy_v1(mode) values ('normal'),('hard'),('oni_hard');
create table jungle_gym_ranking.batch_cursor_v1 (
  mode text not null references jungle_gym_ranking.batch_policy_v1(mode),
  producer_id uuid not null,
  accepted_through bigint not null check (accepted_through between 1 and 2147483647),
  primary key(mode,producer_id)
);
create table jungle_gym_ranking.batch_slots_v1 (
  mode text not null,
  producer_id uuid not null,
  slot bigint not null check (slot between 1 and 2147483647),
  run_id uuid not null references jungle_gym_ranking.runs(run_id),
  play_day date not null check (isfinite(play_day)),
  primary key(mode,producer_id,slot),
  foreign key(mode,producer_id) references jungle_gym_ranking.batch_cursor_v1(mode,producer_id)
);
alter table jungle_gym_ranking.batch_policy_v1 enable row level security;
alter table jungle_gym_ranking.batch_cursor_v1 enable row level security;
alter table jungle_gym_ranking.batch_slots_v1 enable row level security;
revoke all on jungle_gym_ranking.batch_policy_v1,jungle_gym_ranking.batch_cursor_v1,
 jungle_gym_ranking.batch_slots_v1 from public,anon,authenticated,service_role;

create function public.junglegym_start_batch_v1(p_producer_id uuid,p_mode text,p_from bigint,
 p_run_ids uuid[],p_player_keys uuid[],p_names text[],p_days date[])
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='100ms'
as $batch$
declare
  format constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
  today date := (statement_timestamp() at time zone 'Asia/Tokyo')::date;
  minute_start timestamptz := date_trunc('minute',statement_timestamp());
  size integer := cardinality(p_run_ids);
  policy jungle_gym_ranking.batch_policy_v1%rowtype;
  canonical jungle_gym_ranking.runs%rowtype;
  accepted bigint := 0;
  i integer;
  slot_no bigint;
  n text;
  spent integer := 0;
begin
  if p_mode is null or p_mode not in ('normal','hard','oni_hard')
    or p_producer_id is null or p_producer_id::text !~ format
    or p_from is null or p_from not between 1 and 2147483647
    or size is null or size not between 1 and 30 or p_from + size - 1 > 2147483647
    or cardinality(p_player_keys) is distinct from size
    or cardinality(p_names) is distinct from size or cardinality(p_days) is distinct from size
    or array_ndims(p_run_ids)<>1 or array_ndims(p_player_keys)<>1 or array_ndims(p_names)<>1 or array_ndims(p_days)<>1
    or array_lower(p_run_ids,1)<>1 or array_lower(p_player_keys,1)<>1 or array_lower(p_names,1)<>1 or array_lower(p_days,1)<>1 then
    return jsonb_build_object('status','invalid','reason','invalid_input','accepted_through',null);
  end if;
  if exists(select from unnest(p_run_ids,p_player_keys,p_names,p_days) as a(id,player,name,day)
    where id is null or id::text !~ format or player is null or day is null or not isfinite(day)
       or char_length(name)>256 or char_length(btrim(name))>24 or btrim(name) ~ '[[:cntrl:]]')
    or (select count(distinct id) from unnest(p_run_ids) as a(id)) <> size then
    return jsonb_build_object('status','invalid','reason','invalid_receipt','accepted_through',null);
  end if;
  if not exists(select from public.games where game_slug='junglegym_onigokko' and is_active)
    or not exists(select from jungle_gym_ranking.batch_policy_v1 p where p.mode=p_mode and p.accepting) then
    return jsonb_build_object('status','disabled','retry_after_seconds',300);
  end if;
  select * into policy from jungle_gym_ranking.batch_policy_v1 p where p.mode=p_mode for update nowait;
  if not policy.accepting or policy.first_play_day is null
    or exists(select from private.lab_counted_start_modes_v1 where game_slug='junglegym_onigokko')
    or exists(select from private.lab_play_batch_modes_v1 where game_slug='junglegym_onigokko') then
    return jsonb_build_object('status','disabled','retry_after_seconds',300);
  end if;
  select coalesce((select b.accepted_through from jungle_gym_ranking.batch_cursor_v1 b
    where b.mode=p_mode and b.producer_id=p_producer_id),0) into accepted;
  if p_from>accepted+1 then
    return jsonb_build_object('status','retry','reason','missing_prefix','accepted_through',accepted,'retry_after_seconds',15);
  end if;
  if exists(select from unnest(p_run_ids,p_player_keys,p_names,p_days) with ordinality a(id,player,name,day,pos)
    left join jungle_gym_ranking.batch_slots_v1 s on s.mode=p_mode and s.producer_id=p_producer_id and s.slot=p_from+a.pos-1
    left join jungle_gym_ranking.runs r on r.run_id=a.id
    where (p_from+a.pos-1<=accepted and (s.run_id is distinct from a.id or s.play_day is distinct from a.day))
      or (r.run_id is not null and (r.mode<>p_mode or r.player_key<>a.player
          or r.display_name is distinct from nullif(btrim(a.name),'')))) then
    return jsonb_build_object('status','invalid','reason','receipt_conflict','accepted_through',accepted);
  end if;
  if exists(select from unnest(p_days) with ordinality a(day,pos)
     where p_from+a.pos-1>accepted and a.day<policy.first_play_day) then
    return jsonb_build_object('status','invalid','reason','before_rollout','accepted_through',accepted);
  end if;
  if exists(select from unnest(p_days) with ordinality a(day,pos)
     where p_from+a.pos-1>accepted and a.day>today) then
    return jsonb_build_object('status','retry','reason','future_day','accepted_through',accepted,'retry_after_seconds',300);
  end if;
  if policy.bucket_start=minute_start then spent := policy.used; end if;
  for i in greatest(1,(accepted-p_from+2)::integer)..size loop
    slot_no:=p_from+i-1;
    n:=nullif(btrim(p_names[i]),'');
    select * into canonical from jungle_gym_ranking.runs where run_id=p_run_ids[i];
    if not found then
      if spent>=120 then exit; end if;
      -- Preserve canonical server receipt timestamp and link the supplied JST date
      -- only for the winning first batch INSERT, in the same transaction.
      insert into jungle_gym_ranking.runs(run_id,player_key,mode,display_name)
        values(p_run_ids[i],p_player_keys[i],p_mode,n)
        on conflict(run_id) do nothing returning * into canonical;
      if found then
        insert into jungle_gym_ranking.batch_start_days_v1(run_id,play_day) values(canonical.run_id,p_days[i]);
        spent:=spent+1;
      else
        select * into strict canonical from jungle_gym_ranking.runs where run_id=p_run_ids[i];
      end if;
    end if;
    if canonical.mode<>p_mode or canonical.player_key<>p_player_keys[i] or canonical.display_name is distinct from n then
      -- If a legacy writer won the concurrent INSERT race, roll back this transaction,
      -- including any suffix already visited, and respond with retry; next call sees conflict.
      raise serialization_failure;
    end if;
    insert into jungle_gym_ranking.batch_cursor_v1 values(p_mode,p_producer_id,slot_no)
      on conflict(mode,producer_id) do update set accepted_through=excluded.accepted_through;
    insert into jungle_gym_ranking.batch_slots_v1 values(p_mode,p_producer_id,slot_no,p_run_ids[i],p_days[i]);
    accepted:=slot_no;
  end loop;
  if spent>0 then
    update jungle_gym_ranking.batch_policy_v1 p set bucket_start=minute_start,used=spent where p.mode=p_mode;
  end if;
  return jsonb_build_object('status','accepted','accepted_through',accepted,
    'retry_after_seconds',case when accepted<p_from+size-1 then 60 else null end);
exception when lock_not_available or serialization_failure or deadlock_detected or no_data_found then
  return jsonb_build_object('status','retry','accepted_through',null,'retry_after_seconds',2);
end;
$batch$;
revoke all on function public.junglegym_start_batch_v1(uuid,text,bigint,uuid[],uuid[],text[],date[])
  from public,anon,authenticated,service_role;
grant execute on function public.junglegym_start_batch_v1(uuid,text,bigint,uuid[],uuid[],text[],date[]) to anon,authenticated;

create function jungle_gym_ranking.set_batch_accepting_v1(p_mode text,p_accepting boolean)
returns boolean language plpgsql set search_path='' set lock_timeout='100ms' as $$
begin
  if p_accepting is null or (p_accepting and (
    not exists(select from public.games where game_slug='junglegym_onigokko' and is_active)
    or exists(select from private.lab_counted_start_modes_v1 where game_slug='junglegym_onigokko')
    or exists(select from private.lab_play_batch_modes_v1 where game_slug='junglegym_onigokko'))) then
    return false;
  end if;
  perform 1 from jungle_gym_ranking.batch_policy_v1 p where p.mode=p_mode for update nowait;
  if not found then return false; end if;
  update jungle_gym_ranking.batch_policy_v1 p set accepting=p_accepting,
    first_play_day=case when p_accepting then coalesce(p.first_play_day,(statement_timestamp() at time zone 'Asia/Tokyo')::date) else p.first_play_day end
    where p.mode=p_mode;
  return found;
exception when lock_not_available then return false;
end;
$$;
revoke all on function jungle_gym_ranking.set_batch_accepting_v1(text,boolean) from public,anon,authenticated,service_role;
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
    union all select 'junglegym_onigokko', r.started_at from jungle_gym_ranking.runs r
      where not exists (select 1 from jungle_gym_ranking.batch_start_days_v1 d where d.run_id=r.run_id)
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
      where not exists (
        select 1 from private.lab_start_receipt_jst_all_v1 c where c.play_id=s.play_id and c.game_slug=m.slug
      ) group by 1
    union all
    select m.slug, count(*) from modes m
    join private.lab_start_receipt_jst_all_v1 c
      on m.slug=c.game_slug and c.play_day >= (m.lo at time zone 'Asia/Tokyo')::date
      and c.play_day < (m.hi at time zone 'Asia/Tokyo')::date
          + case when (m.hi at time zone 'Asia/Tokyo')::time > time '00:00' then 1 else 0 end
    where m.lo < m.hi group by 1
    union all
    select m.slug, count(*) from modes m join dedicated d on m.slug = d.slug
      and d.played_at >= m.lo and d.played_at < m.legacy_end group by 1
    union all
    -- Dedicated ledgers have separate identities; their original-day subset does
    -- not enter the generic canonical receipt table or any lifetime counter.
    select m.slug, count(*) from modes m
    join private.lab_dedicated_receipt_jst_v1 d
      on m.slug=d.game_slug and d.play_day >= (m.lo at time zone 'Asia/Tokyo')::date
      and d.play_day < (m.legacy_end at time zone 'Asia/Tokyo')::date
          + case when (m.legacy_end at time zone 'Asia/Tokyo')::time > time '00:00' then 1 else 0 end
    where m.lo < m.legacy_end group by 1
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

notify pgrst,'reload schema';
commit;
