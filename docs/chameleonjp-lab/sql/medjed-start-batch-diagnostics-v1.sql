-- Apply only after verifying the original dedicated receiver, while it is disabled.
-- This changes diagnostics only. It does not enable, delete, or move any records.
begin;
set local lock_timeout='100ms';
do $guard$
declare installed_hash text;
begin
  perform 1 from medjed_ranking_private.starts where singleton for update nowait;
  if not found or not exists(select from medjed_ranking_private.batch_policy_v1 where singleton and not accepting) then
    raise exception 'Medjed batch receiver must be disabled before migration';
  end if;
  select pg_catalog.md5(prosrc) into installed_hash from pg_catalog.pg_proc
  where oid=pg_catalog.to_regprocedure('medjed_ranking_private.accept_batch_v1(uuid,bigint,jsonb)');
  if installed_hash is null or installed_hash not in ('c2602154821ee5e626ef7873f62e09c9','c1c01f087209cb68e26e04d169025eb2') then
    raise exception 'Unexpected Medjed batch receiver: verify installed function before rollout';
  end if;
end
$guard$;

create or replace function medjed_ranking_private.accept_batch_v1(p_producer_id uuid,p_from bigint,p_runs jsonb)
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
      return jsonb_build_object('status','invalid','reason','receipt_conflict_or_day_before_rollout','accepted_through',v_ack,
        'rejection_kind','day_before_rollout','rejected_slot',v_slot);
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
      return jsonb_build_object('status','invalid','reason','receipt_conflict','accepted_through',v_ack,
        'rejection_kind','receipt_conflict','rejected_slot',v_slot);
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
commit;
