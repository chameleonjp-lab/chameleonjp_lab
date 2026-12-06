-- Apply only after isolated testing, separately from deployment of the default-off client.
begin;
create table medjed_ranking_private.batch_policy_v1 (
 singleton boolean primary key default true check(singleton),
 accepting boolean not null default false, first_day date
);
insert into medjed_ranking_private.batch_policy_v1 values(true,false,null);
create table medjed_ranking_private.batch_cursors_v1 (
 producer_id uuid primary key,
 accepted_through bigint not null check(accepted_through between 1 and 2147483647)
);
create table medjed_ranking_private.batch_slots_v1 (
 producer_id uuid not null references medjed_ranking_private.batch_cursors_v1(producer_id),
 ordinal bigint not null check(ordinal between 1 and 2147483647),
 run_id uuid not null references medjed_ranking_private.runs(id),
 payload jsonb not null,
 primary key(producer_id,ordinal)
);
create table medjed_ranking_private.batch_days_v1 (
 run_id uuid primary key references medjed_ranking_private.runs(id),
 play_day date not null
);
create index medjed_batch_days_jst_v1 on medjed_ranking_private.batch_days_v1(play_day);
alter table medjed_ranking_private.batch_policy_v1 enable row level security;
alter table medjed_ranking_private.batch_cursors_v1 enable row level security;
alter table medjed_ranking_private.batch_slots_v1 enable row level security;
alter table medjed_ranking_private.batch_days_v1 enable row level security;
revoke all on medjed_ranking_private.batch_policy_v1, medjed_ranking_private.batch_cursors_v1,
 medjed_ranking_private.batch_slots_v1,medjed_ranking_private.batch_days_v1 from public,anon,authenticated,service_role;
grant select on medjed_ranking_private.batch_policy_v1 to medjed_ranking_executor;
grant select,insert,update(accepted_through) on medjed_ranking_private.batch_cursors_v1 to medjed_ranking_executor;
grant select,insert on medjed_ranking_private.batch_slots_v1,medjed_ranking_private.batch_days_v1 to medjed_ranking_executor;
create policy medjed_batch_policy_read_v1 on medjed_ranking_private.batch_policy_v1 for select to medjed_ranking_executor using(true);
create policy medjed_batch_cursor_owner_v1 on medjed_ranking_private.batch_cursors_v1 for all to medjed_ranking_executor using(true) with check(true);
create policy medjed_batch_slots_read_v1 on medjed_ranking_private.batch_slots_v1 for select to medjed_ranking_executor using(true);
create policy medjed_batch_slots_append_v1 on medjed_ranking_private.batch_slots_v1 for insert to medjed_ranking_executor with check(true);
create policy medjed_batch_days_read_v1 on medjed_ranking_private.batch_days_v1 for select to medjed_ranking_executor using(true);
create policy medjed_batch_days_append_v1 on medjed_ranking_private.batch_days_v1 for insert to medjed_ranking_executor with check(true);

create function medjed_ranking_private.accept_batch_v1(p_producer_id uuid,p_from bigint,p_runs jsonb)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='100ms' as $b$
declare
  v_min date;
  v_today date := (statement_timestamp() at time zone 'Asia/Tokyo')::date;
  v_uuid constant text := '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$';
  v_rows integer;
  v_ack bigint;
  v_slot bigint;
  v_old jsonb;
  r jsonb;
  x record;
  reply text;
begin
  if p_producer_id is null or p_producer_id::text !~ v_uuid or p_from is null
    or p_from not between 1 and 2147483647 or jsonb_typeof(p_runs) is distinct from 'array'
    or pg_column_size(p_runs) > 18000 then
    return jsonb_build_object('status','invalid','reason','invalid_input');
  end if;
  v_rows := jsonb_array_length(p_runs);
  if v_rows not between 1 and 30 or p_from + v_rows - 1 > 2147483647 then
    return jsonb_build_object('status','invalid','reason','invalid_input');
  end if;
  for r in select value from jsonb_array_elements(p_runs) loop
    if jsonb_typeof(r) is distinct from 'object' then
      return jsonb_build_object('status','invalid','reason','invalid_input');
    end if;
    if (select count(*) from jsonb_object_keys(r)) <> 5 or coalesce(r->>'run_id','') !~ v_uuid
      or coalesce(r->>'player_id','') !~ v_uuid
      or coalesce(r->>'play_day','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or r->>'client_version' is distinct from 'medjedshin_ha_mamotteru-20261126-01'
      or coalesce(jsonb_typeof(r->'display_name'),'missing') not in ('string','null')
      or char_length(r->>'display_name') > 20 then
      return jsonb_build_object('status','invalid','reason','invalid_input');
    end if;
    perform (r->>'play_day')::date;
  end loop;
  if (select count(distinct r0->>'run_id') from jsonb_array_elements(p_runs) as q(r0)) <> v_rows then
    return jsonb_build_object('status','invalid','reason','invalid_input');
  end if;
  if not exists(select from medjed_ranking_private.batch_policy_v1 where singleton and accepting and first_day is not null) then
    return jsonb_build_object('status','disabled','retry_after_seconds',300);
  end if;
  -- Acquire the exact legacy admission row first and never wait in the batch path.
  perform 1 from medjed_ranking_private.starts where singleton for update nowait;
  if not found then return jsonb_build_object('status','disabled','retry_after_seconds',300); end if;
  select first_day into v_min from medjed_ranking_private.batch_policy_v1 where singleton and accepting;
  if v_min is null then return jsonb_build_object('status','disabled','retry_after_seconds',300); end if;
  select accepted_through into v_ack from medjed_ranking_private.batch_cursors_v1 where producer_id=p_producer_id;
  v_ack := coalesce(v_ack,0);
  if p_from > v_ack + 1 then
    return jsonb_build_object('status','retry','reason','missing_prefix','accepted_through',v_ack,'retry_after_seconds',15);
  end if;
  for x in select value as args, ordinality as pos from jsonb_array_elements(p_runs) with ordinality loop
    v_slot := p_from + x.pos - 1;
    if v_slot <= v_ack then
      select payload into v_old from medjed_ranking_private.batch_slots_v1 where producer_id=p_producer_id and ordinal=v_slot;
      if v_old is distinct from x.args then
        return jsonb_build_object('status','invalid','reason','slot_conflict','accepted_through',v_ack);
      end if;
    elsif (x.args->>'play_day')::date < v_min then
      return jsonb_build_object('status','invalid','reason','receipt_conflict_or_day_before_rollout','accepted_through',v_ack);
    elsif (x.args->>'play_day')::date > v_today then
      return jsonb_build_object('status','retry','reason','future_day','accepted_through',v_ack,'retry_after_seconds',300);
    end if;
  end loop;
  for x in select value as args, ordinality as pos from jsonb_array_elements(p_runs) with ordinality loop
    v_slot := p_from + x.pos - 1;
    continue when v_slot <= v_ack;
    -- Same rules, player identity, dedicated run row, v1 rate/counters and finish proof.
    reply := medjed_ranking_private.start_run((x.args->>'run_id')::uuid,
      (x.args->>'player_id')::uuid,x.args->>'display_name',x.args->>'client_version');
    if reply = 'limited' then exit; end if;
    if reply not in ('accepted','duplicate') then
      return jsonb_build_object('status','invalid','reason','receipt_conflict','accepted_through',v_ack);
    end if;
    if reply='accepted' then
      insert into medjed_ranking_private.batch_days_v1 values ((x.args->>'run_id')::uuid,(x.args->>'play_day')::date);
    end if;
    insert into medjed_ranking_private.batch_cursors_v1 values(p_producer_id,v_slot)
      on conflict(producer_id) do update set accepted_through=excluded.accepted_through;
    insert into medjed_ranking_private.batch_slots_v1 values(p_producer_id,v_slot,(x.args->>'run_id')::uuid,x.args);
    v_ack:=v_slot;
  end loop;
  return jsonb_build_object('status','accepted','accepted_through',least(v_ack,p_from+v_rows-1),
     'retry_after_seconds',case when v_ack < p_from+v_rows-1 then 60 else null end);
exception when lock_not_available or serialization_failure or deadlock_detected then
  return jsonb_build_object('status','retry','retry_after_seconds',2);
when invalid_datetime_format or datetime_field_overflow then
  return jsonb_build_object('status','invalid','reason','invalid_input');
end;
$b$;
grant create on schema medjed_ranking_private to medjed_ranking_executor;
alter function medjed_ranking_private.accept_batch_v1(uuid,bigint,jsonb) owner to medjed_ranking_executor;
revoke create on schema medjed_ranking_private from medjed_ranking_executor;
revoke all on function medjed_ranking_private.accept_batch_v1(uuid,bigint,jsonb) from public,anon,authenticated,service_role;

-- Public access is limited to the new validated operation; never expose dedicated tables.
create function public.medjed_start_batch_v1(p_producer_id uuid,p_from bigint,p_runs jsonb)
returns jsonb language sql security definer set search_path='' set lock_timeout='100ms'
return medjed_ranking_private.accept_batch_v1(p_producer_id,p_from,p_runs);
revoke all on function public.medjed_start_batch_v1(uuid,bigint,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.medjed_start_batch_v1(uuid,bigint,jsonb) to anon;

-- Centrally combine day reader for all dedicated games; don't overwrite a competing migration.
notify pgrst, 'reload schema';
commit;
