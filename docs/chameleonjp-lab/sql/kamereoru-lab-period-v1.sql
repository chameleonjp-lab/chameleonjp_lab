-- Requires the exact Lab #129 reader followed by Sabasaba and Tomatooku reader overlays.
-- Read projection only. Does not change any batch intake policy or original scored timestamps.
begin;
do $guard$
declare
  p regprocedure := to_regprocedure('lab_ranking_private.game_plays_between(timestamptz,timestamptz)');
  s regprocedure := to_regprocedure('lab_ranking_private.play_summary_v1()');
  m regprocedure := to_regprocedure('public.lab_monthly_game_plays_v1()');
begin
  if (select md5(prosrc) from pg_proc where oid=p) is distinct from 'acf840c3d4fefa117752d509a8974006'
     or (select md5(prosrc) from pg_proc where oid=s) is distinct from '5e8d401409476569a361268469e48dae'
     or (select md5(prosrc) from pg_proc where oid=m) is distinct from '6e3f1440b3a8a896d9d4b8b60b8add9e'
     or (select prosecdef from pg_proc where oid=p) is distinct from false
     or (select prosecdef from pg_proc where oid=s) is distinct from true
     or (select prosecdef from pg_proc where oid=m) is distinct from true then
    raise exception 'Exact post-#129 Sabasaba and Tomatooku readers are required; re-review instead of rewriting drift';
  end if;
  if to_regclass('private.kamereoru_batch_ownership_v1') is null then
    raise exception 'Reviewed Kamereoru intake ownership metadata is required';
  end if;
end
$guard$;

create table lab_ranking_private.kamereoru_batch_period_control_v1 (
  singleton boolean primary key default true check (singleton),
  read_original_day boolean not null default false
);
insert into lab_ranking_private.kamereoru_batch_period_control_v1(singleton) values (true);
alter table lab_ranking_private.kamereoru_batch_period_control_v1 enable row level security;
revoke all on lab_ranking_private.kamereoru_batch_period_control_v1 from public,anon,authenticated,service_role;

-- A legacy-overlap receipt may have useful delivery metadata but must not re-date a native legacy launch.
-- Match the owned identity to its canonical row and never project a named/scored launch or a missing row.
create view lab_ranking_private.kamereoru_original_guest_days_v1
with (security_invoker=true) as
select o.scope,o.launch_id,o.play_day
from lab_ranking_private.kamereoru_batch_period_control_v1 c
cross join private.kamereoru_batch_ownership_v1 o
join private.kamereoru_launches n on n.launch_id=o.launch_id
  and n.game_version=o.game_version and n.ranked is false and n.play_id is null
where c.singleton and c.read_original_day and o.scope='chameleol' and o.native_inserted
union all
select o.scope,o.launch_id,o.play_day
from lab_ranking_private.kamereoru_batch_period_control_v1 c
cross join private.kamereoru_batch_ownership_v1 o
join private.kamereoru_ta_launches t on t.launch_id=o.launch_id
  and t.game_version=o.game_version and t.family=o.family and t.ranked is false and t.play_id is null
where c.singleton and c.read_original_day and o.scope='chameleol_time_attack' and o.native_inserted;

revoke all on lab_ranking_private.kamereoru_original_guest_days_v1 from public,anon,authenticated,service_role;

do $patch$
declare
  p regprocedure := 'lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure;
  s regprocedure := 'lab_ranking_private.play_summary_v1()'::regprocedure;
  m regprocedure := 'public.lab_monthly_game_plays_v1()'::regprocedure;
  actor oid;
  dep record;
  def text;
  old text;
  new text;
begin
  for actor in select proowner from pg_proc where oid in (s,m) loop
    for dep in
      select c.oid,c.relowner,c.relrowsecurity,c.relforcerowsecurity,c.relnamespace
      from pg_class c where c.oid in (
        'lab_ranking_private.kamereoru_batch_period_control_v1'::regclass,
        'lab_ranking_private.kamereoru_original_guest_days_v1'::regclass,
        'private.kamereoru_batch_ownership_v1'::regclass,
        'private.kamereoru_launches'::regclass,
        'private.kamereoru_ta_launches'::regclass
      )
    loop
      if not has_schema_privilege(actor,dep.relnamespace,'USAGE') or
         not has_table_privilege(actor,dep.oid,'SELECT') or (
         dep.relrowsecurity and not exists(
           select from pg_roles r where r.oid=actor and
             (r.rolsuper or r.rolbypassrls or (r.oid=dep.relowner and not dep.relforcerowsecurity))
         )
      ) then
        raise exception 'Existing Lab reader owner cannot access Kamereoru evidence; no privileges are granted';
      end if;
    end loop;
  end loop;

  def:=pg_get_functiondef(p);
  old:=$old$    union all select 'chameleol', received_at from private.kamereoru_launches$old$;
  new:=$new$    union all select 'chameleol', n.received_at from private.kamereoru_launches n
      where not exists (
        select from lab_ranking_private.kamereoru_original_guest_days_v1 j
        where j.scope='chameleol' and j.launch_id=n.launch_id
      )$new$;
  if length(def)-length(replace(def,old,''))<>length(old) then
    raise exception 'Expected one Kamereoru normal legacy period anchor';
  end if;
  def:=replace(def,old,new);

  old:=$old$        where e.kind='guest' and lab_ranking_private.tomatoku_dedicated_reader_active_v1()
    ) d$old$;
  new:=$new$        where e.kind='guest' and lab_ranking_private.tomatoku_dedicated_reader_active_v1()
      union all
      select 'chameleol'::text,j.play_day from lab_ranking_private.kamereoru_original_guest_days_v1 j
        where j.scope='chameleol'
    ) d$new$;
  if length(def)-length(replace(def,old,''))<>length(old) then
    raise exception 'Expected one post-Tomatooku JST period anchor';
  end if;
  execute replace(def,old,new);

  def:=pg_get_functiondef(s);
  old:=$old$    select t.started_at from private.kamereoru_ta_launches t
    where exists (select from active where slug = 'chameleol')$old$;
  new:=$new$    select t.started_at,j.play_day from private.kamereoru_ta_launches t
    left join lab_ranking_private.kamereoru_original_guest_days_v1 j
      on j.scope='chameleol_time_attack' and j.launch_id=t.launch_id
    where exists (select from active where slug = 'chameleol')$new$;
  if length(def)-length(replace(def,old,''))<>length(old) then
    raise exception 'Expected one Kamereoru TA dashboard anchor';
  end if;
  def:=replace(def,old,new);
  old:=$old$                     where t.started_at >= w.since and t.started_at < now()) as plays$old$;
  new:=$new$                     where (t.play_day is null and t.started_at >= w.since and t.started_at < now())
                        or (t.play_day is not null and w.since < now()
                            and t.play_day >= (w.since at time zone 'Asia/Tokyo')::date
                            and t.play_day < (now() at time zone 'Asia/Tokyo')::date
                              + case when (now() at time zone 'Asia/Tokyo')::time > time '00:00' then 1 else 0 end
                        )) as plays$new$;
  if length(def)-length(replace(def,old,''))<>length(old) then
    raise exception 'Expected one Kamereoru TA dashboard period anchor';
  end if;
  execute replace(def,old,new);
end
$patch$;
commit;
