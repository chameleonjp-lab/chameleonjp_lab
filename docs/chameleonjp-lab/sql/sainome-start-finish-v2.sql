-- Additive; disabled at installation. Never open admission until local and installed
-- legacy schema/gate/board/audit compatibility are verified with the scope owner.
begin;
create table private.sainome_start_policy_v2 (
 singleton boolean primary key default true check(singleton),
 accepting boolean not null default false, first_play_day date,
 bucket timestamptz not null default '-infinity', used integer not null default 0 check(used between 0 and 120)
);
insert into private.sainome_start_policy_v2(singleton) values(true);
create table private.sainome_start_cursor_v2 (
 producer_id uuid primary key, acknowledged bigint not null check(acknowledged between 1 and 2147483647)
);
create table private.sainome_start_receipts_v2 (
 play_id uuid primary key, producer_id uuid not null, play_day date not null check(isfinite(play_day)),
 display_name text, normalized_name text, accepted_at timestamptz not null default clock_timestamp(),
 result_submission_id uuid unique, final_score integer check(final_score between 0 and 100000000),
 score_run_id bigint unique references public.score_runs(id), event_id bigint unique references public.game_play_events(id),
 result_response jsonb,
 check((display_name is null)=(normalized_name is null)),
 check((result_submission_id is null)=(final_score is null) and (final_score is null)=(score_run_id is null)
   and (score_run_id is null)=(event_id is null) and (event_id is null)=(result_response is null))
);
create index sainome_start_receipts_day_v2 on private.sainome_start_receipts_v2(play_day);
create index sainome_start_receipts_guest_v2 on private.sainome_start_receipts_v2(play_id) where normalized_name is null;
create table private.sainome_start_slots_v2 (
 producer_id uuid not null references private.sainome_start_cursor_v2(producer_id),
 slot bigint not null check(slot between 1 and 2147483647), play_id uuid not null unique references private.sainome_start_receipts_v2(play_id),
 primary key(producer_id,slot)
);
alter table private.sainome_start_policy_v2 enable row level security;
alter table private.sainome_start_cursor_v2 enable row level security;
alter table private.sainome_start_receipts_v2 enable row level security;
alter table private.sainome_start_slots_v2 enable row level security;
revoke all on private.sainome_start_policy_v2,private.sainome_start_cursor_v2,
 private.sainome_start_receipts_v2,private.sainome_start_slots_v2 from public,anon,authenticated,service_role;

create function private.set_sainome_start_accepting_v2(p_accepting boolean)
returns boolean language plpgsql set search_path='' set lock_timeout='100ms' as $body$
begin
 if p_accepting is null then return false; end if;
 if p_accepting and (to_regprocedure('private.sainome_receipt_reader_installed_v2()') is null
   or not exists(select from public.games where game_slug='sainome_300_seconds' and is_active and score_order='desc')
   or exists(select from private.lab_counted_start_modes_v1 where game_slug='sainome_300_seconds')
   or exists(select from private.lab_play_batch_modes_v1 where game_slug='sainome_300_seconds')) then return false; end if;
 perform 1 from private.sainome_start_policy_v2 where singleton for update nowait;
 update private.sainome_start_policy_v2 set accepting=p_accepting,
   first_play_day=case when p_accepting then coalesce(first_play_day,(statement_timestamp() at time zone 'Asia/Tokyo')::date)
      else first_play_day end where singleton;
 return found;
exception when lock_not_available then return false;
end;
$body$;
revoke all on function private.set_sainome_start_accepting_v2(boolean) from public,anon,authenticated,service_role;

create function public.sainome_start_batch_v2(p_producer_id uuid,p_from bigint,p_ids uuid[],p_names text[],p_days date[])
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='100ms' as $body$
declare
 format constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
 slug constant text := 'sainome_300_seconds';
 day_now date := (statement_timestamp() at time zone 'Asia/Tokyo')::date;
 bucket_now timestamptz := date_trunc('minute',statement_timestamp());
 policy private.sainome_start_policy_v2%rowtype;
 n integer:=cardinality(p_ids); ack bigint; spent integer:=0; i int; s bigint; nm text; norm text; t timestamptz;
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
 if exists(select from unnest(p_days) with ordinality a(dy,pos) where p_from+a.pos-1>ack and a.dy<policy.first_play_day) then
   return jsonb_build_object('status','invalid','reason','before_rollout','accepted_through',ack);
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
revoke all on function public.sainome_start_batch_v2(uuid,bigint,uuid[],text[],date[]) from public,anon,authenticated,service_role;
grant execute on function public.sainome_start_batch_v2(uuid,bigint,uuid[],text[],date[]) to anon,authenticated;

create function public.sainome_finish_receipt_v2(p_producer_id uuid,p_play_id uuid,p_submission_id uuid,p_score integer)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='100ms' as $body$
declare
 slug constant text := 'sainome_300_seconds'; r private.sainome_start_receipts_v2%rowtype;
 gs public.game_scores%rowtype; now_at timestamptz:=clock_timestamp();
 eid bigint; sid bigint; result jsonb; first_result boolean; best_result boolean; kind text;
begin
 if p_producer_id is null or p_play_id is null or p_submission_id is null or p_score is null
    or p_score not between 0 and 100000000 then return jsonb_build_object('status','invalid','reason','invalid_input'); end if;
 select * into r from private.sainome_start_receipts_v2 where play_id=p_play_id for update nowait;
 if not found then return jsonb_build_object('status','retry','reason','receipt_pending','retry_after_seconds',15); end if;
 if r.producer_id<>p_producer_id or r.normalized_name is null then
   return jsonb_build_object('status','invalid','reason','receipt_owner');
 end if;
 if r.result_submission_id is not null then
   if r.result_submission_id=p_submission_id and r.final_score=p_score then return r.result_response; end if;
   return jsonb_build_object('status','invalid','reason','result_conflict');
 end if;
 if not exists(select from public.games where game_slug=slug and is_active and score_order='desc') then
   return jsonb_build_object('status','retry','reason','closed','retry_after_seconds',300);
 end if;
 select * into gs from public.game_scores g where g.game_slug=slug and g.normalized_name=r.normalized_name for update nowait;
 if not found then return jsonb_build_object('status','retry','reason','ranking_pending','retry_after_seconds',60); end if;
 first_result:=not exists(select from public.score_runs s where s.game_slug=slug and s.normalized_name=r.normalized_name);
 best_result:=p_score>gs.best_score; kind:=case when p_score=0 then 'retire' else 'clear' end;
 -- This is FINAL on insert. v1 only matches ranking_score IS NULL, unchanged.
 insert into public.game_play_events(play_id,game_slug,display_name,normalized_name,result_type,reached_wave,score,ranking_score,client_version,created_at)
  values(r.play_id::text,slug,r.display_name,r.normalized_name,kind,1,p_score,p_score,'sainome-batch-v2',r.accepted_at) returning id into eid;
 insert into public.score_runs(normalized_name,game_slug,score,client_version,created_at,metadata)
  values(r.normalized_name,slug,p_score,'sainome-batch-v2',now_at,
    jsonb_build_object('source','sainome_batch_v2','play_event_id',eid,'result_type',kind)) returning id into sid;
 update public.game_scores g set display_name=r.display_name,updated_at=now_at,
   best_score=case when best_result then p_score else g.best_score end,
   best_score_at=case when best_result then now_at else g.best_score_at end
   where g.game_slug=slug and g.normalized_name=r.normalized_name returning * into gs;
 result:=jsonb_build_object('status','accepted','accepted',true,'result_normalized_name',gs.normalized_name,
   'result_display_name',gs.display_name,'result_first_score',gs.first_score,'result_best_score',gs.best_score,
   'result_play_count',gs.play_count,'is_first_play',first_result,'is_new_best',best_result);
 update private.sainome_start_receipts_v2 set result_submission_id=p_submission_id,final_score=p_score,
    score_run_id=sid,event_id=eid,result_response=result where play_id=p_play_id;
 return result;
exception when unique_violation then return jsonb_build_object('status','invalid','reason','result_identity_conflict');
 when lock_not_available or serialization_failure or deadlock_detected then
 return jsonb_build_object('status','retry','retry_after_seconds',5);
end;
$body$;
revoke all on function public.sainome_finish_receipt_v2(uuid,uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.sainome_finish_receipt_v2(uuid,uuid,uuid,integer) to anon,authenticated;
notify pgrst,'reload schema';
commit;
