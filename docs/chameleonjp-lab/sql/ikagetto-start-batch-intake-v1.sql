-- Disabled initially. Apply after the Ikagetto v1/v2/v3/v4/Hall migrations
-- and the exact post-Sainome Lab #126 date reader on main e585f1011b134a176620a47fc17d5baab1a1cfb4.
-- Assign a combined reviewed reader if co-installing another dedicated overlay.
-- This migration does not enable a policy or activate a catalog entry.
begin;
do $guard$
begin
  if (select md5(prosrc) from pg_catalog.pg_proc
      where oid='lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure)
       is distinct from '7988b3b6bb59ca9542d9064f2292c7a6' then
    raise exception 'Expected the reviewed Lab #126 receipt reader before the combined date overlay';
  end if;
  if exists (select from private.lab_counted_start_modes_v1 where game_slug='ikagetto')
    or exists (select from private.lab_play_batch_modes_v1 where game_slug='ikagetto' and accepting) then
    raise exception 'Ikagetto must not have a generic start-counter policy';
  end if;
end;
$guard$;
create table ikagetto_ranking_private.batch_policy_v1 (
 singleton boolean primary key default true check(singleton),
 accepting boolean not null default false,
 first_play_day date
);
insert into ikagetto_ranking_private.batch_policy_v1 values (true,false,null);
create table ikagetto_ranking_private.batch_cursor_v1 (
 mode text not null references ikagetto_ranking_private.modes(mode),
 producer_id uuid not null,
 processed_through bigint not null check(processed_through between 1 and 2147483647),
 primary key(mode,producer_id)
);
create table ikagetto_ranking_private.batch_slots_v1 (
 mode text not null,
 producer_id uuid not null,
 slot bigint not null check(slot between 1 and 2147483647),
 run_id uuid not null,
 play_day date not null,
 name_digest bytea,
 rejected_reason text check(rejected_reason in ('ikagetto_invalid_start','ikagetto_invalid_name','ikagetto_start_conflict','invalid_play_day')),
 primary key(mode,producer_id,slot),
 foreign key(mode,producer_id) references ikagetto_ranking_private.batch_cursor_v1(mode,producer_id)
);
create table ikagetto_ranking_private.batch_start_days_v1 (
 run_id uuid primary key references ikagetto_ranking_private.runs(run_id),
 play_day date not null
);
create index ikagetto_batch_start_day on ikagetto_ranking_private.batch_start_days_v1(play_day);
alter table ikagetto_ranking_private.batch_policy_v1 enable row level security;
alter table ikagetto_ranking_private.batch_cursor_v1 enable row level security;
alter table ikagetto_ranking_private.batch_slots_v1 enable row level security;
alter table ikagetto_ranking_private.batch_start_days_v1 enable row level security;
revoke all on ikagetto_ranking_private.batch_policy_v1, ikagetto_ranking_private.batch_cursor_v1,
 ikagetto_ranking_private.batch_slots_v1, ikagetto_ranking_private.batch_start_days_v1 from public,anon,authenticated,service_role;
create function public.ikagetto_start_batch_v1(
 p_mode text,p_producer_id uuid,p_from bigint,p_play_ids uuid[],p_play_days date[],p_names text[])
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='100ms' as $f$
declare
 size integer:=cardinality(p_play_ids);
 i integer;
 slot_no bigint;
 ack bigint;
 first_day date;
 result text;
 failure text;
 end_ack bigint;
 rejected jsonb;
 today date:=(statement_timestamp() at time zone 'Asia/Tokyo')::date;
 uuid_format constant text:='^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
begin
 if p_mode is null or p_mode not in ('fishing','butcher','cooking') or p_producer_id is null
   or p_producer_id::text !~ uuid_format or p_from is null or p_from not between 1 and 2147483647
   or size is null or size not between 1 and 30 or p_from::numeric+size-1>2147483647
   or cardinality(p_play_days) is distinct from size or cardinality(p_names) is distinct from size
   or array_ndims(p_play_ids)<>1 or array_ndims(p_play_days)<>1 or array_ndims(p_names)<>1
   or array_lower(p_play_ids,1)<>1 or array_lower(p_play_days,1)<>1 or array_lower(p_names,1)<>1 then
   return jsonb_build_object('status','invalid','reason','invalid_input');
 end if;
 if exists(select from unnest(p_play_ids,p_play_days,p_names) as x(id,day,n)
           where id is null or id::text !~ uuid_format or day is null or not isfinite(day) or octet_length(n)>256)
    or (select count(distinct id) from unnest(p_play_ids) as x(id))<>size then
   return jsonb_build_object('status','invalid','reason','invalid_input');
 end if;
 if not exists(select from ikagetto_ranking_private.batch_policy_v1 where accepting and first_play_day is not null) then
   return jsonb_build_object('status','disabled','retry_after_seconds',300);
 end if;
 -- Same mode lock as the legacy start counter, but never queue behind traffic.
 perform 1 from ikagetto_ranking_private.modes where mode=p_mode for no key update nowait;
 select first_play_day into first_day from ikagetto_ranking_private.batch_policy_v1 where accepting;
 if first_day is null
   or exists (select from private.lab_counted_start_modes_v1 where game_slug='ikagetto')
   or exists(select from private.lab_play_batch_modes_v1 where game_slug='ikagetto' and accepting) then return jsonb_build_object('status','disabled','retry_after_seconds',300); end if;
 select processed_through into ack from ikagetto_ranking_private.batch_cursor_v1
   where mode=p_mode and producer_id=p_producer_id;
 ack:=coalesce(ack,0);
 if p_from>ack+1 then return jsonb_build_object('status','retry','reason','missing_prefix','retry_after_seconds',15); end if;
 if exists(select from unnest(p_play_ids,p_play_days,p_names) with ordinality as x(id,day,n,seq)
     left join ikagetto_ranking_private.batch_slots_v1 s
       on s.mode=p_mode and s.producer_id=p_producer_id and s.slot=p_from+x.seq-1
     where p_from+x.seq-1<=ack
       and (s.run_id is distinct from x.id or s.play_day is distinct from x.day
            or s.name_digest is distinct from sha256(convert_to(x.n,'UTF8')))) then
   return jsonb_build_object('status','invalid','reason','slot_conflict');
 end if;
 for i in greatest(1,(least(size+1,ack-p_from+2))::integer)..size loop
   slot_no:=p_from+i-1;
   failure:=null;
   if p_play_days[i]>today then exit; end if;
   if p_play_days[i]<first_day then
     failure:='invalid_play_day';
   else
     begin
       -- Existing idempotency, authentic name normalization, mode quota,
       -- canonical runs insert, counters and legacy conflict rules are reused.
       result:=ikagetto_ranking_private.start_run(p_play_ids[i],p_mode,p_names[i]);
       if result='accepted' then
         -- Reserve at least the last packet's worth of the existing minute
         -- allowance for true legacy tabs, without reducing their own quota.
         if exists (select 1 from ikagetto_ranking_private.modes
             where mode=p_mode and starts_in_minute>570) then
           raise exception using errcode='P0001', message='ikagetto_start_limit';
         end if;
         insert into ikagetto_ranking_private.batch_start_days_v1 values(p_play_ids[i],p_play_days[i]);
       elsif exists (select from ikagetto_ranking_private.batch_start_days_v1
          where run_id=p_play_ids[i] and play_day<>p_play_days[i]) then
         failure:='ikagetto_start_conflict';
       end if;
     exception when sqlstate '22023' then
       if sqlerrm not in ('ikagetto_invalid_start','ikagetto_invalid_name','ikagetto_start_conflict') then raise; end if;
       failure:=sqlerrm;
     when sqlstate 'P0001' then
       if sqlerrm<>'ikagetto_start_limit' then raise; end if;
       exit;
     end;
   end if;
   insert into ikagetto_ranking_private.batch_cursor_v1 values(p_mode,p_producer_id,slot_no)
     on conflict (mode,producer_id) do update set processed_through=excluded.processed_through;
   insert into ikagetto_ranking_private.batch_slots_v1
     values(p_mode,p_producer_id,slot_no,p_play_ids[i],p_play_days[i],sha256(convert_to(p_names[i],'UTF8')),failure);
   ack:=slot_no;
 end loop;
 end_ack:=least(ack,p_from+size-1);
 select coalesce(jsonb_agg(jsonb_build_object('slot',slot,'reason',rejected_reason) order by slot),'[]'::jsonb)
   into rejected from ikagetto_ranking_private.batch_slots_v1 where mode=p_mode and producer_id=p_producer_id
   and slot between p_from and end_ack and rejected_reason is not null;
 return jsonb_build_object('status','accepted','accepted_through',end_ack,'rejected',rejected,
   'retry_after_seconds',case when end_ack<p_from+size-1 then 60 else null end);
exception when lock_not_available or deadlock_detected or serialization_failure then
 return jsonb_build_object('status','retry','reason','admission_busy','retry_after_seconds',5);
end;
$f$;
revoke all on function public.ikagetto_start_batch_v1(text,uuid,bigint,uuid[],date[],text[]) from public,anon,authenticated,service_role;
grant execute on function public.ikagetto_start_batch_v1(text,uuid,bigint,uuid[],date[],text[]) to anon,authenticated;
create function ikagetto_ranking_private.set_batch_v1(p_accepting boolean)
returns boolean language plpgsql set search_path='' set lock_timeout='100ms' as $f$
begin
 if p_accepting is null or (p_accepting and (
    not exists(select from public.games where game_slug='ikagetto' and is_active)
   or exists (select from private.lab_counted_start_modes_v1 where game_slug='ikagetto')
   or exists(select from private.lab_play_batch_modes_v1 where game_slug='ikagetto' and accepting))) then return false; end if;
 perform 1 from ikagetto_ranking_private.modes order by mode for no key update nowait;
 update ikagetto_ranking_private.batch_policy_v1 set accepting=p_accepting,
   first_play_day=case when p_accepting then coalesce(first_play_day,(statement_timestamp() at time zone 'Asia/Tokyo')::date)
                       else first_play_day end;
 return found;
exception when lock_not_available then return false;
end;
$f$;
revoke all on function ikagetto_ranking_private.set_batch_v1(boolean) from public,anon,authenticated,service_role;
notify pgrst, 'reload schema';
commit;
