-- Elevator Jump receipt batching: requires Lab #122 shared JST receipt overlay and Elevator ranking v1. Defaults off.
-- Existing lifetime count and score foreign keys use the canonical one-row-per-play ledger.
begin;
do $guard$
begin
  if to_regprocedure('private.record_lab_start_receipt_jst_v1(uuid,text,date)') is null
     or to_regclass('private.lab_start_receipt_jst_v1') is null
     or to_regprocedure('public.elevator_jump_finish_v1(uuid,text,text,text,integer,integer,text)') is null
     or not exists(select from private.lab_counted_start_modes_v1 where game_slug='elevator_jump_normal_ej6_lift5')
     or not exists(select from private.lab_counted_start_modes_v1 where game_slug='elevator_jump_hard_ej6_lift5') then
    raise exception 'Requires Elevator Jump ranking v1, counted modes and Lab #122 shared JST metadata';
  end if;
end;
$guard$;
create table private.elevator_jump_batch_policy_v1 (
  singleton boolean primary key default true check(singleton),
  accepting boolean not null default false,
  first_play_day date
);
insert into private.elevator_jump_batch_policy_v1 values (true,false,null);
create table private.elevator_jump_batch_cursor_v1 (
  game_slug text not null references public.games(game_slug),
  producer_id uuid not null,
  accepted_through bigint not null check (accepted_through between 1 and 2147483647),
  primary key (game_slug,producer_id)
);
create table private.elevator_jump_batch_slots_v1 (
  game_slug text not null,
  producer_id uuid not null,
  slot bigint not null check (slot between 1 and 2147483647),
  play_id uuid not null references private.lab_counted_starts_v1(play_id),
  play_day date not null,
  primary key (game_slug,producer_id,slot),
  foreign key (game_slug,producer_id) references private.elevator_jump_batch_cursor_v1(game_slug,producer_id)
);
alter table private.elevator_jump_batch_policy_v1 enable row level security;
alter table private.elevator_jump_batch_cursor_v1 enable row level security;
alter table private.elevator_jump_batch_slots_v1 enable row level security;
revoke all on private.elevator_jump_batch_policy_v1, private.elevator_jump_batch_cursor_v1,
  private.elevator_jump_batch_slots_v1 from public,anon,authenticated,service_role;

create function public.elevator_jump_start_batch_v1(p_producer_id uuid,p_from bigint,p_play_ids uuid[],p_play_days date[],
  p_game_slug text,p_client_version text)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='100ms' as $f$
declare
  slug constant text := p_game_slug;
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
  if slug is null or slug not in ('elevator_jump_normal_ej6_lift5','elevator_jump_hard_ej6_lift5')
    or p_client_version is distinct from 'ej-6/lift-5'
    or p_producer_id is null or p_producer_id::text !~ format or p_from is null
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
  if not exists(select from private.elevator_jump_batch_policy_v1 where accepting and first_play_day is not null) then
    return jsonb_build_object('status','disabled','accepted_through',null,'retry_after_seconds',300);
  end if;
  -- The same row serialized by the pre-existing common v1 writers.
  perform 1 from private.lab_counted_start_modes_v1 where game_slug=slug for update nowait;
  if not found then
    return jsonb_build_object('status','disabled','accepted_through',null,'retry_after_seconds',300);
  end if;
  select p.first_play_day into first_day from private.elevator_jump_batch_policy_v1 p
  join public.games g on g.game_slug=slug and g.is_active and g.submission_mode='verified'
    and g.game_url='https://chameleonjp-lab.github.io/elevator_jump/' 
  where p.accepting;
  if first_day is null then
    return jsonb_build_object('status','disabled','accepted_through',null,'retry_after_seconds',300);
  end if;
  select c.accepted_through into accepted from private.elevator_jump_batch_cursor_v1 c where c.game_slug=slug and c.producer_id=p_producer_id;
  accepted := coalesce(accepted,0);
  if p_from > accepted + 1 then
    return jsonb_build_object('status','retry','reason','missing_prefix','accepted_through',accepted,'retry_after_seconds',15);
  end if;
  if exists(select from unnest(p_play_ids,p_play_days) with ordinality as x(id,day,pos)
    left join private.elevator_jump_batch_slots_v1 b on b.game_slug=slug and b.producer_id=p_producer_id and b.slot=p_from + x.pos - 1
    where p_from + x.pos - 1 <= accepted and (b.play_id is distinct from x.id or b.play_day is distinct from x.day)) then
    return jsonb_build_object('status','invalid','reason','slot_conflict','accepted_through',accepted);
  end if;
  if p_from + size - 1 <= accepted then
    return jsonb_build_object('status','accepted','accepted_through',p_from+size-1,'retry_after_seconds',null);
  end if;
  if exists(select from unnest(p_play_ids,p_play_days) with ordinality as x(id,day,pos)
    left join private.lab_counted_starts_v1 s on s.play_id=x.id
    left join private.lab_start_receipt_jst_v1 d on d.play_id=x.id
    where p_from + x.pos - 1 > accepted and
      (x.day < first_day or (s.play_id is not null and s.game_slug <> slug)
       or (d.play_id is not null and d.play_day <> x.day))) then
    return jsonb_build_object('status','invalid','reason','receipt_conflict_or_day_before_rollout','accepted_through',accepted);
  end if;
  if exists(select from unnest(p_play_days) with ordinality as x(day,pos)
      where p_from + x.pos - 1 > accepted and x.day > today) then
    return jsonb_build_object('status','retry','reason','future_day','accepted_through',accepted,'retry_after_seconds',300);
  end if;

  -- Keep 30 of the existing 120 per-mode minute slots available for legacy senders.
  select greatest(0,90-count(*))::integer into credits from private.lab_counted_starts_v1 s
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
        perform private.record_lab_start_receipt_jst_v1(p_play_ids[i],slug,p_play_days[i]);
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
    insert into private.elevator_jump_batch_cursor_v1 values(slug,p_producer_id,slot_no)
      on conflict (game_slug,producer_id) do update set accepted_through=excluded.accepted_through;
    insert into private.elevator_jump_batch_slots_v1 values(slug,p_producer_id,slot_no,p_play_ids[i],p_play_days[i]);
    accepted := slot_no;
  end loop;
  return jsonb_build_object('status','accepted','accepted_through',accepted,
    'retry_after_seconds',case when accepted < p_from+size-1 then 60 else null end);
exception when lock_not_available or serialization_failure or deadlock_detected then
  return jsonb_build_object('status','retry','accepted_through',null,'retry_after_seconds',2);
end;
$f$;
revoke all on function public.elevator_jump_start_batch_v1(uuid,bigint,uuid[],date[],text,text) from public,anon,authenticated,service_role;
grant execute on function public.elevator_jump_start_batch_v1(uuid,bigint,uuid[],date[],text,text) to anon;

-- Serialize owner-controlled transition with every old/new receipt writer.
create function private.set_elevator_jump_batch_v1(p_accepting boolean)
returns boolean language plpgsql set search_path='' set lock_timeout='100ms' as $f$
begin
  if p_accepting is null then return false; end if;
  perform 1 from private.lab_counted_start_modes_v1
    where game_slug in ('elevator_jump_normal_ej6_lift5','elevator_jump_hard_ej6_lift5')
    order by game_slug for update nowait;
  if (select count(*) from private.lab_counted_start_modes_v1
    where game_slug in ('elevator_jump_normal_ej6_lift5','elevator_jump_hard_ej6_lift5')) <> 2 then
    return false;
  end if;
  if p_accepting and (select count(*) from public.games
    where game_slug in ('elevator_jump_normal_ej6_lift5','elevator_jump_hard_ej6_lift5') and is_active
      and submission_mode='verified' and game_url='https://chameleonjp-lab.github.io/elevator_jump/') <> 2 then
    return false;
  end if;
  update private.elevator_jump_batch_policy_v1 set accepting=p_accepting,
    first_play_day=case when p_accepting then coalesce(first_play_day,(statement_timestamp() at time zone 'Asia/Tokyo')::date)
                        else first_play_day end;
  return found;
exception when lock_not_available then return false;
end;
$f$;
revoke all on function private.set_elevator_jump_batch_v1(boolean) from public,anon,authenticated,service_role;

-- No reader replacement; Lab #122 includes the shared overlay.
notify pgrst, 'reload schema';
commit;
