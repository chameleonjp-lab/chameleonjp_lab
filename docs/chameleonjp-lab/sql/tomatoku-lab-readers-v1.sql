-- Requires Lab #129 at cc66b86 and Tomatooku #46's verified competition /
-- default-OFF anonymous intake migrations. Never activates either intake or reader.
begin;
do $prerequisites$
declare
  period regprocedure := to_regprocedure('lab_ranking_private.game_plays_between(timestamptz,timestamptz)');
  summary regprocedure := to_regprocedure('lab_ranking_private.play_summary_v1()');
  p text;
  s text;
begin
  select md5(prosrc) into p from pg_proc where oid=period;
  select md5(prosrc) into s from pg_proc where oid=summary;
  if p is null or s is null or (p,s) not in (
    ('40214c2ef507ea2689161665b22df0c4','065255b2bbf40cc36916da1c818dd883'),
    ('40214c2ef507ea2689161665b22df0c4','993d027aacb77b188b5e09eb75363a44')
  ) then
    raise exception 'Exact reviewed Lab period/summary source required; rebase additive Tomatooku reader';
  end if;
  if to_regclass('private.tomatoku_canonical_start_evidence_v1') is null then
    raise exception 'Reviewed Tomatooku game migrations required';
  end if;
end;
$prerequisites$;

-- Stage before the guarded reader replacement. Does not enable intake/read.
create table lab_ranking_private.tomatoku_reader_control_v1 (
 singleton boolean primary key default true check(singleton),
 dedicated boolean not null default false
);
insert into lab_ranking_private.tomatoku_reader_control_v1(singleton) values(true);
alter table lab_ranking_private.tomatoku_reader_control_v1 enable row level security;
revoke all on lab_ranking_private.tomatoku_reader_control_v1 from public,anon,authenticated,service_role;
create function lab_ranking_private.tomatoku_dedicated_reader_active_v1()
returns boolean language sql stable security invoker set search_path='' as $sql$
 select dedicated from lab_ranking_private.tomatoku_reader_control_v1 where singleton
$sql$;
revoke all on function lab_ranking_private.tomatoku_dedicated_reader_active_v1() from public,anon,authenticated,service_role;

-- Reports blockers; not a switch and not an authorization.
create function lab_ranking_private.tomatoku_shared_start_conflict_v1()
returns boolean language sql stable security invoker set search_path='' as $sql$
 select exists (
   select 1 from (
     select game_slug from private.game_play_sessions
     union all select game_slug from public.game_play_events
     union all select game_slug from public.score_runs where game_slug='tomatoku'
     union all select game_slug from private.lab_counted_starts_v1
     union all select game_slug from private.lab_counted_start_modes_v1
     union all select game_slug from private.lab_start_receipt_jst_all_v1
     union all select game_slug from private.lab_play_batch_modes_v1
     union all select game_slug from private.lab_play_batch_days_v1
     union all select game_slug from private.lab_play_batch_highwater_v1
     union all select game_slug from private.lab_dedicated_receipt_jst_v1
   ) x where x.game_slug in ('tomatoku','tomatoku_competition_v1')
 )
$sql$;
revoke all on function lab_ranking_private.tomatoku_shared_start_conflict_v1() from public,anon,authenticated,service_role;

do $patch$
declare
  period regprocedure := 'lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure;
  summary regprocedure := 'lab_ranking_private.play_summary_v1()'::regprocedure;
  monthly regprocedure := 'public.lab_monthly_game_plays_v1()'::regprocedure;
  src text;
  old text;
  new text;
  owner_oid oid;
begin
  -- Both wrappers are existing security definers. Do not widen privileges.
  for owner_oid in select proowner from pg_proc where oid in (monthly,summary) loop
    if not has_schema_privilege(owner_oid,'private','USAGE')
      or not has_schema_privilege(owner_oid,'lab_ranking_private','USAGE')
      or not has_table_privilege(owner_oid,'private.tomatoku_canonical_start_evidence_v1','SELECT')
      or not has_table_privilege(owner_oid,'lab_ranking_private.tomatoku_reader_control_v1','SELECT')
      or not has_function_privilege(owner_oid,'lab_ranking_private.tomatoku_dedicated_reader_active_v1()','EXECUTE')
      or exists (
        select 1 from pg_class c join pg_roles r on r.oid=owner_oid
        where c.oid='lab_ranking_private.tomatoku_reader_control_v1'::regclass
          and c.relrowsecurity
          and not (r.rolsuper or r.rolbypassrls or (r.oid=c.relowner and not c.relforcerowsecurity))
      ) then raise exception 'Existing Lab reader owner cannot use dedicated Tomatooku evidence; no grant performed'; end if;
  end loop;

  src := pg_get_functiondef(period);
  old := $old$    union all select game_slug, started_at from private.tomatoku_runs_v1$old$;
  new := $new$    union all select game_slug, started_at from private.tomatoku_runs_v1
      where game_slug <> 'tomatoku_competition_v1' or not lab_ranking_private.tomatoku_dedicated_reader_active_v1()
    union all select 'tomatoku_competition_v1'::text,e.started_at
      from private.tomatoku_canonical_start_evidence_v1 e
      where e.kind='verified' and lab_ranking_private.tomatoku_dedicated_reader_active_v1()$new$;
  if (length(src)-length(replace(src,old,'')))<>length(old) then
    raise exception 'Tomatooku Lab reader anchor 1 must occur once';
  end if;
  src := replace(src,old,new);
  old := $old$      select 'medjedshin_ha_mamotteru'::text,j.play_day from medjed_ranking_private.batch_days_v1 j
    ) d$old$;
  new := $new$      select 'medjedshin_ha_mamotteru'::text,j.play_day from medjed_ranking_private.batch_days_v1 j
      union all
      select 'tomatoku_competition_v1'::text,e.guest_day
        from private.tomatoku_canonical_start_evidence_v1 e
        where e.kind='guest' and lab_ranking_private.tomatoku_dedicated_reader_active_v1()
    ) d$new$;
  if (length(src)-length(replace(src,old,'')))<>length(old) then
    raise exception 'Tomatooku Lab reader anchor 2 must occur once';
  end if;
  src := replace(src,old,new);
  execute src;
  src := pg_get_functiondef(summary);
  old := $old$      when a.slug = 'tomatoku_competition_v1' then
        (select count(s.started_at) from private.tomatoku_runs_v1 s where s.game_slug = a.slug)$old$;
  new := $new$      when a.slug = 'tomatoku_competition_v1' and lab_ranking_private.tomatoku_dedicated_reader_active_v1()
        then (select count(*) from private.tomatoku_canonical_start_evidence_v1)
      when a.slug = 'tomatoku_competition_v1' then
        (select count(s.started_at) from private.tomatoku_runs_v1 s where s.game_slug = a.slug)$new$;
  if (length(src)-length(replace(src,old,'')))<>length(old) then
    raise exception 'Tomatooku Lab reader anchor 3 must occur once';
  end if;
  src := replace(src,old,new);
  execute src;
end;
$patch$;
commit;
