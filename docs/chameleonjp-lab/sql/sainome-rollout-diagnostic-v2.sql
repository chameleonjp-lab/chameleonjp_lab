-- Staged only: after installing base v2 and disabling its acceptance.
-- Does not enable acceptance or alter grants, receipts, or accepted cursors.
begin;
set local lock_timeout = '100ms';
do $guard$
declare live boolean; prior text;
begin
 select accepting into strict live from private.sainome_start_policy_v2 where singleton for update nowait;
 if live then raise exception 'Sainome v2 acceptance must be off' using errcode='55000'; end if;
 select md5(prosrc) into strict prior from pg_proc where oid=to_regprocedure('public.sainome_start_batch_v2(uuid,bigint,uuid[],text[],date[])');
 if prior is distinct from '1871e69b1b972572a4abbace6b54b73a' then raise exception 'Unexpected Sainome v2 receiver body' using errcode='55000'; end if;
end;
$guard$;
create or replace function public.sainome_start_batch_v2(p_producer_id uuid,p_from bigint,p_ids uuid[],p_names text[],p_days date[])
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='100ms' as $body$
declare
 format constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
 slug constant text := 'sainome_300_seconds';
 day_now date := (statement_timestamp() at time zone 'Asia/Tokyo')::date;
 bucket_now timestamptz := date_trunc('minute',statement_timestamp());
 policy private.sainome_start_policy_v2%rowtype;
 n integer:=cardinality(p_ids); ack bigint; rejected_slot bigint; spent integer:=0; i int; s bigint; nm text; norm text; t timestamptz;
begin
 if p_producer_id is null or p_producer_id::text !~ format or p_from is null or p_from not between 1 and 2147483647
   or n is null or n not between 1 and 30 or p_from+n-1>2147483647
   or cardinality(p_names) is distinct from n or cardinality(p_days) is distinct from n
   or array_ndims(p_ids)<>1 or array_ndims(p_names)<>1 or array_ndims(p_days)<>1
   or array_lower(p_ids,1)<>1 or array_lower(p_names,1)<>1 or array_lower(p_days,1)<>1
   or (select count(distinct id) from unnest(p_ids) as a(id))<>n
   or exists(select from unnest(p_ids,p_names,p_days) as a(id,nm,dy)
     where a.id is null or a.id::text !~ format or a.dy is null or not isfinite(a.dy)
       or (a.nm is not null and (char_length(a.nm) not between 1 and 20 or btrim(a.nm)<>a.nm
         or a.nm ~ '[[:cntrl:]]' or char_length(coalesce(public.normalize_player_name(a.nm),'')) not between 1 and 20)))
 then return jsonb_build_object('status','invalid','reason','invalid_input'); end if;
 if not exists(select from private.sainome_start_policy_v2 where singleton and accepting) then
   return jsonb_build_object('status','disabled','retry_after_seconds',300);
 end if;
 select * into strict policy from private.sainome_start_policy_v2 where singleton for update nowait;
 if not policy.accepting or policy.first_play_day is null
   or to_regprocedure('private.sainome_receipt_reader_installed_v2()') is null
   or not exists(select from public.games where game_slug=slug and is_active and score_order='desc')
   or exists(select from private.lab_counted_start_modes_v1 where game_slug=slug)
   or exists(select from private.lab_play_batch_modes_v1 where game_slug=slug) then
   return jsonb_build_object('status','disabled','retry_after_seconds',300);
 end if;
 select coalesce((select acknowledged from private.sainome_start_cursor_v2 where producer_id=p_producer_id),0) into ack;
 if p_from>ack+1 then return jsonb_build_object('status','retry','reason','missing_prefix','accepted_through',ack,'retry_after_seconds',15); end if;
 if exists(select from unnest(p_ids,p_names,p_days) with ordinality as a(id,nm,dy,pos)
    left join private.sainome_start_slots_v2 x on x.producer_id=p_producer_id and x.slot=p_from+a.pos-1
    left join private.sainome_start_receipts_v2 r on r.play_id=a.id
    where (p_from+a.pos-1<=ack and (x.play_id is distinct from a.id or r.display_name is distinct from a.nm or r.play_day is distinct from a.dy))
       or (p_from+a.pos-1>ack and r.play_id is not null)) then
   return jsonb_build_object('status','invalid','reason','receipt_conflict','accepted_through',ack);
 end if;
 select min(p_from+a.pos-1) into rejected_slot
   from unnest(p_days) with ordinality a(dy,pos)
   where p_from+a.pos-1>ack and a.dy<policy.first_play_day;
 if rejected_slot is not null then
   return jsonb_build_object('status','invalid','reason','before_rollout',
     'accepted_through',ack,'rejected_slot',rejected_slot,'first_play_day',policy.first_play_day);
 end if;
 if exists(select from unnest(p_days) with ordinality a(dy,pos) where p_from+a.pos-1>ack and a.dy>day_now) then
   return jsonb_build_object('status','retry','reason','future_day','accepted_through',ack,'retry_after_seconds',300);
 end if;
 if policy.bucket=bucket_now then spent:=policy.used; end if;
 for i in greatest(1,(ack-p_from+2)::integer)..n loop
   if spent>=120 then exit; end if;
   s:=p_from+i-1; nm:=p_names[i]; norm:=case when nm is not null then public.normalize_player_name(nm) end;
   t:=clock_timestamp();
   insert into private.sainome_start_receipts_v2(play_id,producer_id,play_day,display_name,normalized_name,accepted_at)
      values(p_ids[i],p_producer_id,p_days[i],nm,norm,t);
   if nm is not null then
     -- Named provisional score/count visible through the existing scoreboard.
     -- NO public provisional event exists for v1 to pick by latest name.
     insert into public.players(normalized_name,display_name,created_at,last_played_at)
       values(norm,nm,t,t) on conflict(normalized_name) do update
       set display_name=excluded.display_name,last_played_at=greatest(public.players.last_played_at,excluded.last_played_at);
     insert into public.game_scores(normalized_name,game_slug,display_name,first_score,best_score,play_count,first_score_at,best_score_at,updated_at)
       values(norm,slug,nm,0,0,1,t,t,t) on conflict(normalized_name,game_slug) do update
       set display_name=excluded.display_name,play_count=public.game_scores.play_count+1,updated_at=excluded.updated_at;
   end if;
   insert into private.sainome_start_cursor_v2 values(p_producer_id,s)
     on conflict(producer_id) do update set acknowledged=excluded.acknowledged;
   insert into private.sainome_start_slots_v2 values(p_producer_id,s,p_ids[i]);
   ack:=s;spent:=spent+1;
 end loop;
 if spent>0 then update private.sainome_start_policy_v2 set bucket=bucket_now,used=spent where singleton; end if;
 return jsonb_build_object('status','accepted','accepted_through',ack,
    'retry_after_seconds',case when ack<p_from+n-1 then 60 else null end);
exception when lock_not_available or serialization_failure or deadlock_detected then
 return jsonb_build_object('status','retry','accepted_through',null,'retry_after_seconds',5);
end;
$body$;
notify pgrst,'reload schema';
commit;
