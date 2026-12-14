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

-- The shared period function is SECURITY INVOKER. Its two production
-- wrappers read as their own SECURITY DEFINER owner, not as the installer or
-- the HTTP caller. Do not patch it if either owner cannot read the new RLS
-- table. With no row policy, require the known same-owner path; never grant
-- more access, change ownership, or rely on the OFF flag to hide read errors.
do $reader_owner$
declare
  days record;
  period_reader regprocedure := pg_catalog.to_regprocedure('lab_ranking_private.game_plays_between(timestamptz,timestamptz)');
begin
  select c.oid,c.relnamespace,c.relowner,c.relrowsecurity,c.relforcerowsecurity into strict days
  from pg_catalog.pg_class c
  where c.oid='private.chinchiro_batch_start_days_v1'::pg_catalog.regclass and c.relkind='r';
  if period_reader is null or not days.relrowsecurity or days.relforcerowsecurity or exists (
    select 1 from (values ('lab_ranking_private.play_summary_v1()'),
                          ('public.lab_monthly_game_plays_v1()')) as required(signature)
    left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure(required.signature)
    where p.oid is null or p.prokind<>'f' or not p.prosecdef or p.proowner<>days.relowner
      or not pg_catalog.has_schema_privilege(p.proowner,days.relnamespace,'usage')
      or not pg_catalog.has_table_privilege(p.proowner,days.oid,'select')
      or not pg_catalog.has_function_privilege(p.proowner,period_reader,'execute')
  ) then
    raise exception 'Reconcile Chinchiro period reader owners and permissions before adding the receipt source';
  end if;
end;
$reader_owner$;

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

  -- Only batch-first receipts prove their original day. A new producer or slot
  -- must not acknowledge a different day for the same play. Legacy rows stay unchanged.
  if exists(select from unnest(p_play_ids,p_play_days) with ordinality as x(id,day,pos)
    join private.chinchiro_batch_start_days_v1 d on d.play_id=x.id
    where p_from + x.pos - 1 > accepted and d.play_day <> x.day) then
    return jsonb_build_object('status','invalid','reason','receipt_conflict','accepted_through',accepted);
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

-- Add only the Chinchiro receipt source; don't reinstall older definitions
-- of the shared reader or remove branches introduced for other games.
do $patch$
declare
  reader regprocedure := pg_catalog.to_regprocedure('lab_ranking_private.game_plays_between(timestamptz,timestamptz)');
  body text;
  definition text;
  source_anchor constant text := $source$
    select m.slug, count(*) from modes m join private.lab_counted_starts_v1 s
      on s.game_slug = m.slug and s.started_at >= greatest(m.lo, m.legacy_end) and s.started_at < m.hi group by 1
$source$;
  source_patch constant text := $source$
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
$source$;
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
  -- Only the three known period readers after the common batch source was added.
  if body is null or pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(body,'UTF8')),'hex') not in (
    '62a801fb35525695cbfaa7bb8045823bb01f2486542644d8d860724b82905214',
    'a678a48c2c7cd00771fd8a0019d2d940324b8727e98f273e26848ccf364920e9',
    '1309f4902b322d3272246296172dff04d21ae81b2ada46b1e1b65193cad3dcae'
  )
    or pg_catalog.has_function_privilege('anon', reader, 'execute')
    or pg_catalog.has_function_privilege('authenticated', reader, 'execute')
    or pg_catalog.has_function_privilege('service_role', reader, 'execute')
    or to_regclass('private.lab_play_batch_days_v1') is null
    or pg_catalog.strpos(body,'private.lab_play_batch_days_v1')=0
    or pg_catalog.length(body)-pg_catalog.length(pg_catalog.replace(body,source_anchor,''))
      <> pg_catalog.length(source_anchor)
    or pg_catalog.length(definition)-pg_catalog.length(pg_catalog.replace(definition,source_anchor,''))
      <> pg_catalog.length(source_anchor) then
    raise exception 'Reconcile the changed play-period reader before installing Chinchiro receipts';
  end if;
  execute pg_catalog.replace(definition,source_anchor,source_patch);
  if (select prosrc from pg_catalog.pg_proc where oid=reader)
    is distinct from pg_catalog.replace(body,source_anchor,source_patch) then
    raise exception 'Unexpected play-period reader after adding Chinchiro receipts';
  end if;
end;
$patch$;

notify pgrst, 'reload schema';
commit;
