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

-- Extend only a known lifetime reader, keeping either its original receipt
-- count or the archived accepted_count. Reported baselines are added by the
-- snapshot, not by this reader. Fingerprints are from the pinned SQL files.
do $lifetime_patch$
declare
  reader regprocedure := pg_catalog.to_regprocedure('public.get_game_play_stats(text)');
  body text;
  definition text;
  anchor constant text := 'else 0::bigint end)';
  addition constant text := $counts$
    + coalesce((select sum(b.play_count)::bigint from private.lab_play_batch_days_v1 b
                where b.game_slug = game.slug), 0::bigint)$counts$;
begin
  select p.prosrc into body from pg_catalog.pg_proc p where p.oid=reader and p.prokind='f' and p.proretset and p.prorettype='pg_catalog.record'::regtype
    and p.prolang=(select oid from pg_catalog.pg_language where lanname='sql')
    and p.prosqlbody is null and p.provolatile='s' and p.proparallel='u'
    and p.prosecdef and not p.proisstrict and not p.proleakproof and p.pronargdefaults=0
    and p.proconfig=array['search_path=""']
    and p.proargnames=array['p_game_slug','total_play_count','player_count']
    and p.proargmodes='{i,t,t}'::pg_catalog."char"[]
    and p.proallargtypes=array['pg_catalog.text'::regtype::oid,'pg_catalog.int8'::regtype::oid,'pg_catalog.int8'::regtype::oid];
  -- lab-counted-starts-v1.sql and lab-counted-totals-v1.sql respectively.
  if body is null or pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(body,'UTF8')),'hex') not in (
    '24e9e6b09eab89065f34c38b1ad69d9cbfcdd3bf5dc2a37167ed6d8b5e7c35de',
    '560bc7a597229cc14e22db6d38409c08465e503dceb3c655fe2aebebb2efd5a2'
  ) then
    raise exception 'Reconcile the changed lifetime reader before installing shared batch starts';
  end if;
  definition := pg_catalog.pg_get_functiondef(reader);
  if pg_catalog.length(body)-pg_catalog.length(pg_catalog.replace(body,anchor,'')) <> pg_catalog.length(anchor)
    or pg_catalog.length(definition)-pg_catalog.length(pg_catalog.replace(definition,anchor,'')) <> pg_catalog.length(anchor) then
    raise exception 'Reconcile the changed lifetime reader before installing shared batch starts';
  end if;
  execute pg_catalog.replace(definition,anchor,anchor || addition);
  if (select prosrc from pg_catalog.pg_proc where oid=reader)
    is distinct from pg_catalog.replace(body,anchor,anchor || addition) then
    raise exception 'Unexpected lifetime reader after adding shared batch starts';
  end if;
end;
$lifetime_patch$;

-- Preserve any previously applied reported-game branches and other dated sources.
do $period_patch$
declare
  reader regprocedure := pg_catalog.to_regprocedure('lab_ranking_private.game_plays_between(timestamptz,timestamptz)');
  body text;
  definition text;
  insertion constant text := $anchor$
    -- The legacy receipts and sessions overlap. Keep the existing per-player maximum rule.
    select s.slug, max(s.n) from named_sources s group by s.slug, s.player
$anchor$;
  source_branch constant text := $source$
    -- Batch counts are intentionally day-granular. Include a whole JST day
    -- when it overlaps the window; existing event-level logic is unchanged.
    select m.slug, sum(b.play_count)::bigint from modes m join private.lab_play_batch_days_v1 b
      on b.game_slug=m.slug and b.play_day >= (m.lo at time zone 'Asia/Tokyo')::date
      and b.play_day < (m.hi at time zone 'Asia/Tokyo')::date
          + case when (m.hi at time zone 'Asia/Tokyo')::time > time '00:00' then 1 else 0 end
      where m.lo < m.hi group by m.slug
    union all$source$;
begin
  select p.prosrc into body from pg_catalog.pg_proc p where p.oid=reader and p.prokind='f' and p.proretset and p.prorettype='pg_catalog.record'::regtype
    and p.prolang=(select oid from pg_catalog.pg_language where lanname='sql')
    and p.prosqlbody is null and p.provolatile='s' and p.proparallel='u'
    and not p.prosecdef and not p.proisstrict and not p.proleakproof and p.pronargdefaults=0
    and p.proconfig=array['search_path=""']
    and p.proargnames=array['p_from','p_until','game_slug','play_count']
    and p.proargmodes='{i,i,t,t}'::pg_catalog."char"[]
    and p.proallargtypes=array['pg_catalog.timestamptz'::regtype::oid,'pg_catalog.timestamptz'::regtype::oid,'pg_catalog.text'::regtype::oid,'pg_catalog.int8'::regtype::oid];
  definition := pg_catalog.pg_get_functiondef(reader);
  -- 20261130 reader, then its Rotation-only and Rotation+Liquid report variants.
  if body is null or pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(body,'UTF8')),'hex') not in (
    '1d8372a54a426b7edd50112b2c7f653588c8b2157b438a1fbcf9e17d21cb8ed3',
    '4bcbe79dc8a9f47850ed72dfd26612156468d5f30ce7c6ccbe3dd02d67cdff02',
    'f782896f1cf2a46cc4137f4bf80161c3d3be1f1f7f935f4570422c61d21d4170'
  )
    or pg_catalog.has_function_privilege('anon', reader, 'execute')
    or pg_catalog.has_function_privilege('authenticated', reader, 'execute')
    or pg_catalog.has_function_privilege('service_role', reader, 'execute')
    or pg_catalog.strpos(body,'private.lab_play_batch_days_v1')<>0
    or pg_catalog.length(body)-pg_catalog.length(pg_catalog.replace(body,insertion,''))
      <> pg_catalog.length(insertion)
    or pg_catalog.length(definition)-pg_catalog.length(pg_catalog.replace(definition,insertion,''))
      <> pg_catalog.length(insertion) then
    raise exception 'Reconcile the changed play-period reader before installing shared batch starts';
  end if;
  execute pg_catalog.replace(definition,insertion,source_branch || insertion);
  if (select prosrc from pg_catalog.pg_proc where oid=reader)
    is distinct from pg_catalog.replace(body,insertion,source_branch || insertion) then
    raise exception 'Unexpected play-period reader after adding shared batch starts';
  end if;
end;
$period_patch$;

notify pgrst, 'reload schema';
COMMIT;
