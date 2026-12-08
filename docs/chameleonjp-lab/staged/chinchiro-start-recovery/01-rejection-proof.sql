-- Staged only. Do not apply without separate production approval.
-- Changes only rejection metadata; no change to flags, ACLs, dates or counters.
begin;
set local lock_timeout='100ms';
do $guard$
begin
  perform 1 from private.lab_counted_start_modes_v1
    where game_slug='otoshidama_chinchiro' for update nowait;
  if not found then raise exception 'Chinchiro receipt mode not found'; end if;
  if not exists(select from private.chinchiro_batch_policy_v1 where singleton and not accepting) then
    raise exception 'Chinchiro batch reception must remain off during the upgrade';
  end if;
  if not exists(select from pg_catalog.pg_proc
    where oid=pg_catalog.to_regprocedure('public.chinchiro_start_batch_v1(uuid,bigint,uuid[],date[])')
      and pg_catalog.md5(prosrc)='89fa3308b5639558e8a24b37d529f956') then
    raise exception 'Unexpected Chinchiro receipt function baseline';
  end if;
end;
$guard$;

create or replace function public.chinchiro_start_batch_v1(p_producer_id uuid,p_from bigint,p_play_ids uuid[],p_play_days date[])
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
  rejected_ordinal bigint;
  rejection_kind text;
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
  select p_from + x.pos - 1,
         case when s.play_id is not null and s.game_slug <> slug then 'receipt_conflict'
              else 'before_rollout' end
  into rejected_ordinal,rejection_kind
  from unnest(p_play_ids,p_play_days) with ordinality as x(id,day,pos)
  left join private.lab_counted_starts_v1 s on s.play_id=x.id
  where p_from + x.pos - 1 > accepted and
        (x.day < first_day or (s.play_id is not null and s.game_slug <> slug))
  order by x.pos limit 1;
  if found then
    return jsonb_build_object('status','invalid','reason','receipt_conflict_or_day_before_rollout',
      'accepted_through',accepted,'rejected_ordinal',rejected_ordinal,'rejection_kind',rejection_kind);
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
commit;
