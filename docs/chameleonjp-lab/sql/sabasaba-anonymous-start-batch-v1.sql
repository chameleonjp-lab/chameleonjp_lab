-- Reviewed staged candidate only. Initial mode policies remain OFF.
-- Public reader/ownership reconcile and game rollback preparation precede admission.
begin;
create table private.sabasaba_anonymous_batch_policy_v1 (
 slug text primary key check(slug in ('sabasaba_normal','sabasaba_endless')),
 accepting boolean not null default false,
 first_day date
);
insert into private.sabasaba_anonymous_batch_policy_v1(slug)
values ('sabasaba_normal'),('sabasaba_endless');
create table private.sabasaba_anonymous_starts_v1 (
 client_run_id uuid primary key,
 slug text not null references private.sabasaba_anonymous_batch_policy_v1,
 play_day date not null check(isfinite(play_day)),
 received_at timestamptz not null default clock_timestamp()
);
create index sabasaba_anonymous_starts_scope_receive on private.sabasaba_anonymous_starts_v1(slug,received_at);
create index sabasaba_anonymous_starts_scope_day on private.sabasaba_anonymous_starts_v1(slug,play_day);
create table private.sabasaba_anonymous_batch_slots_v1 (
 slug text not null references private.sabasaba_anonymous_batch_policy_v1,
 producer uuid not null, seq bigint not null check(seq between 1 and 2147483647),
 client_run_id uuid not null references private.sabasaba_anonymous_starts_v1,
 play_day date not null check(isfinite(play_day)),
 primary key(slug,producer,seq)
);
alter table private.sabasaba_anonymous_batch_policy_v1 enable row level security;
alter table private.sabasaba_anonymous_starts_v1 enable row level security;
alter table private.sabasaba_anonymous_batch_slots_v1 enable row level security;
revoke all on private.sabasaba_anonymous_batch_policy_v1,private.sabasaba_anonymous_starts_v1,
  private.sabasaba_anonymous_batch_slots_v1 from public,anon,authenticated,service_role;

-- Exact run identity is serialized across both lanes. The existing named RPC,
-- score function, requires server-side timing and still never takes a client date.
create function private.sabasaba_protect_named_start_identity_v1()
returns trigger language plpgsql security definer set search_path='' as $g$
begin
  -- Untouched OFF rooms retain the exact old write behavior and avoid locks.
  if not exists(select from private.sabasaba_anonymous_batch_policy_v1 p where p.accepting)
     and not exists(select from private.sabasaba_anonymous_starts_v1 a where a.client_run_id=new.client_run_id) then
    return new;
  end if;
  if not pg_try_advisory_xact_lock(hashtextextended('sabasaba-run:'||new.client_run_id::text,0)) then
    raise exception 'start busy' using errcode='PT429';
  end if;
  if exists(select from private.sabasaba_anonymous_starts_v1 a where a.client_run_id=new.client_run_id) then
    raise exception 'start already belongs to anonymous path' using errcode='PT409';
  end if;
  return new;
end;
$g$;
revoke all on function private.sabasaba_protect_named_start_identity_v1() from public,anon,authenticated,service_role;
create trigger sabasaba_protect_named_start_identity_v1 before insert on private.sabasaba_run_sessions
for each row execute function private.sabasaba_protect_named_start_identity_v1();

create function public.sabasaba_anonymous_start_batch_v1(
  p_producer_id uuid,p_game_slug text,p_from bigint,p_ids uuid[],p_days date[]
) returns jsonb language plpgsql security definer set search_path='' set lock_timeout='100ms' as $f$
declare
 pat constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
 n integer := cardinality(p_ids);
 boundary date;
 today date := (statement_timestamp() at time zone 'Asia/Tokyo')::date;
 cursor_at bigint;
 at_seq bigint;
 p integer;
 credits integer;
 old private.sabasaba_anonymous_starts_v1%rowtype;
begin
 if p_game_slug is null or p_game_slug not in ('sabasaba_normal','sabasaba_endless')
    or p_producer_id is null or p_producer_id::text !~ pat
    or p_from is null or p_from not between 1 and 2147483647 or n is null or n not between 1 and 30
    or p_days is null or cardinality(p_days)<>n or array_ndims(p_days)<>1 or array_ndims(p_ids)<>1
    or array_lower(p_days,1)<>1 or array_lower(p_ids,1)<>1 or p_from+n-1>2147483647
    or exists(select from unnest(p_ids,p_days) u(i,d) where i is null or i::text !~ pat or d is null or not isfinite(d))
    or (select count(distinct u.i) from unnest(p_ids) u(i))<>n then
    return jsonb_build_object('status','invalid','reason','invalid_input');
 end if;
 select p0.first_day into boundary from private.sabasaba_anonymous_batch_policy_v1 p0
 join public.games g on g.game_slug=p0.slug and g.is_active
   and g.game_url='https://chameleonjp-lab.github.io/sabasaba/' and g.submission_mode='verified'
 where p0.slug=p_game_slug and p0.accepting for update of p0 nowait;
 if boundary is null
  or to_regprocedure('private.sabasaba_batch_readers_installed_v1()') is null
  or exists(select from private.lab_counted_start_modes_v1 where game_slug=p_game_slug)
  or exists(select from private.lab_play_batch_modes_v1 where game_slug=p_game_slug) then
   return jsonb_build_object('status','disabled','retry_after_seconds',300);
 end if;
 select coalesce(max(s.seq),0) into cursor_at from private.sabasaba_anonymous_batch_slots_v1 s
   where s.slug=p_game_slug and s.producer=p_producer_id;
 if p_from>cursor_at+1 then
   return jsonb_build_object('status','retry','reason','missing_prefix','accepted_through',cursor_at);
 end if;
 if exists(select from unnest(p_ids,p_days) with ordinality u(i,d,k)
    left join private.sabasaba_anonymous_batch_slots_v1 s
      on s.slug=p_game_slug and s.producer=p_producer_id and s.seq=p_from+u.k-1
    where p_from+u.k-1<=cursor_at and (s.client_run_id is distinct from u.i or s.play_day is distinct from u.d)) then
   return jsonb_build_object('status','invalid','reason','slot_conflict');
 end if;
 if p_from+n-1<=cursor_at then return jsonb_build_object('status','accepted','accepted_through',p_from+n-1); end if;
 if exists(select from unnest(p_days) with ordinality u(d,k) where p_from+k-1>cursor_at and d<boundary) then
   return jsonb_build_object('status','invalid','reason','before_rollout');
 end if;
 if exists(select from unnest(p_days) with ordinality u(d,k) where p_from+k-1>cursor_at and d>today) then
   return jsonb_build_object('status','retry','reason','future_day','retry_after_seconds',300);
 end if;
 -- Provisional budget for anonymous receipts only; combine with empirical
 -- production reservation/load limits after isolated PostgreSQL tests.
 select greatest(0,90-count(*))::int into credits from private.sabasaba_anonymous_starts_v1 a
 where a.slug=p_game_slug and a.received_at>=statement_timestamp()-interval '1 minute';
 for p in greatest(1,(cursor_at-p_from+2)::integer)..n loop
   at_seq:=p_from+p-1;
   if not pg_try_advisory_xact_lock(hashtextextended('sabasaba-run:'||p_ids[p]::text,0)) then exit; end if;
   if exists(select from private.sabasaba_run_sessions s where s.client_run_id=p_ids[p]) then
     raise exception using errcode='SB101',message='different_receipt_path';
   end if;
   select * into old from private.sabasaba_anonymous_starts_v1 a where a.client_run_id=p_ids[p];
   if found then
     if old.slug<>p_game_slug or old.play_day<>p_days[p] then
       raise exception using errcode='SB102',message='receipt_conflict';
     end if;
   else
     if credits=0 then exit; end if;
     insert into private.sabasaba_anonymous_starts_v1(client_run_id,slug,play_day)
       values(p_ids[p],p_game_slug,p_days[p]);
     credits:=credits-1;
   end if;
   insert into private.sabasaba_anonymous_batch_slots_v1 values(p_game_slug,p_producer_id,at_seq,p_ids[p],p_days[p]);
   cursor_at:=at_seq;
 end loop;
 return jsonb_build_object('status','accepted','accepted_through',cursor_at,
   'retry_after_seconds',case when cursor_at<p_from+n-1 then 60 else null end);
exception when sqlstate 'SB101' then
 return jsonb_build_object('status','invalid','reason','different_receipt_path');
when sqlstate 'SB102' then
 return jsonb_build_object('status','invalid','reason','receipt_conflict');
when lock_not_available or deadlock_detected or serialization_failure then
 return jsonb_build_object('status','retry','retry_after_seconds',2);
end;
$f$;
revoke all on function public.sabasaba_anonymous_start_batch_v1(uuid,text,bigint,uuid[],date[]) from public,anon,authenticated,service_role;
grant execute on function public.sabasaba_anonymous_start_batch_v1(uuid,text,bigint,uuid[],date[]) to anon;

-- Explicit operation after merge/verification only. Taking this one-off table
-- lock separates old inserts before/after the guard activation.
create function private.set_sabasaba_anonymous_batch_v1(p_slug text,p_accepting boolean)
returns boolean language plpgsql set search_path='' set lock_timeout='100ms' as $set$
begin
  if p_slug is null or p_slug not in ('sabasaba_normal','sabasaba_endless')
     or p_accepting is null then return false; end if;
  lock table private.sabasaba_run_sessions in share row exclusive mode nowait;
  if p_accepting and (
    to_regprocedure('private.sabasaba_batch_readers_installed_v1()') is null
    or exists(select from private.lab_counted_start_modes_v1 where game_slug=p_slug)
    or exists(select from private.lab_play_batch_modes_v1 where game_slug=p_slug)
    or not exists(select from public.games g where g.game_slug=p_slug
      and g.is_active and g.submission_mode='verified' and g.game_url='https://chameleonjp-lab.github.io/sabasaba/'))
    then return false; end if;
  update private.sabasaba_anonymous_batch_policy_v1 set accepting=p_accepting,
    first_day=case when p_accepting then coalesce(first_day,(statement_timestamp() at time zone 'Asia/Tokyo')::date)
      else first_day end where slug=p_slug;
  return found;
exception when lock_not_available then return false;
end;
$set$;
revoke all on function private.set_sabasaba_anonymous_batch_v1(text,boolean) from public,anon,authenticated,service_role;
commit;
