-- Apply only after verifying the dedicated Jungle Gym receiver and stopping its three modes.
-- No changes to the reader, rankings, or acceptance flags.
begin;
set local lock_timeout='100ms';
do $guard$
declare installed_hash text;
begin
  perform 1 from jungle_gym_ranking.batch_policy_v1 order by mode for update nowait;
  if (select count(*) from jungle_gym_ranking.batch_policy_v1 where not accepting) <> 3 then
    raise exception 'All Jungle Gym batch modes must be disabled before migration';
  end if;
  select pg_catalog.md5(prosrc) into installed_hash from pg_catalog.pg_proc
  where oid=pg_catalog.to_regprocedure('public.junglegym_start_batch_v1(uuid,text,bigint,uuid[],uuid[],text[],date[])');
  if installed_hash is null or installed_hash not in ('2ed38de8e03a90511a26c4a22adebd5f','80b5b9c8750db76723b101cb18af6399') then
    raise exception 'Unexpected Jungle Gym batch receiver: verify installed function before rollout';
  end if;
end
$guard$;

create or replace function public.junglegym_start_batch_v1(p_producer_id uuid,p_mode text,p_from bigint,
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
  rejected_slot bigint;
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
  select min(p_from+a.pos-1) into rejected_slot from unnest(p_days) with ordinality a(day,pos)
    where p_from+a.pos-1>accepted and a.day<policy.first_play_day;
  if rejected_slot is not null then
    return jsonb_build_object('status','invalid','reason','before_rollout','accepted_through',accepted,
      'rejected_slot',rejected_slot,'rejection_kind','day_before_rollout');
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
commit;
