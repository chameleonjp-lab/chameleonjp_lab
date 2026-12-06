-- Unified dedicated day reader (exact Lab e585f101 after #126).
-- Apply #124 Inubo and the disabled Ikagetto / Medjed intake schemas and Santa #38 first.
-- Do not apply standalone reader rewrites before or after this combined reader.
begin;
do $guard$
begin
  if (select pg_catalog.md5(prosrc) from pg_catalog.pg_proc where oid=pg_catalog.to_regprocedure('lab_ranking_private.game_plays_between(timestamptz,timestamptz)'))
       is distinct from '7988b3b6bb59ca9542d9064f2292c7a6'
     or (select pg_catalog.md5(prosrc) from pg_catalog.pg_proc where oid=pg_catalog.to_regprocedure('lab_ranking_private.play_summary_v1()'))
       is distinct from '35c1be0eff088a05dc6a60e363914f92'
     or (select pg_catalog.md5(prosrc) from pg_catalog.pg_proc where oid=pg_catalog.to_regprocedure('santa_records_private.play_starts_between_v1(timestamptz,timestamptz)'))
       is distinct from 'd9750cb201c65ee82942328cf9628ff1'
     or (select pg_catalog.md5(prosrc) from pg_catalog.pg_proc where oid=pg_catalog.to_regprocedure('public.santa_play_stats_v1()'))
       is distinct from '726a7711e67e0f2d973ad19ca62ef2e7'
  then
    raise exception 'Santa reader source drift or missing dependency; re-review before installation';
  end if;
  if to_regclass('inubo_ranking_private.guest_batch_start_days_v1') is null
     or to_regclass('ikagetto_ranking_private.batch_start_days_v1') is null
     or to_regclass('medjed_ranking_private.batch_days_v1') is null then
    raise exception 'Reviewed, disabled dedicated intake migrations are required before the combined reader';
  end if;
  if exists (
    select 1 from pg_catalog.pg_proc proc
    join pg_catalog.pg_roles auth on auth.oid=proc.proowner
    cross join (values
       ('inubo_ranking_private','inubo_ranking_private.guest_batch_start_days_v1'),
       ('ikagetto_ranking_private','ikagetto_ranking_private.batch_start_days_v1'),
       ('medjed_ranking_private','medjed_ranking_private.batch_days_v1')
    ) dep(schema_name,table_name)
    join pg_catalog.pg_class tab on tab.oid=pg_catalog.to_regclass(dep.table_name)
    where proc.oid in (
       pg_catalog.to_regprocedure('public.lab_monthly_game_plays_v1()'),
       pg_catalog.to_regprocedure('lab_ranking_private.play_summary_v1()')
    )
      and (not pg_catalog.has_schema_privilege(auth.oid,dep.schema_name,'USAGE')
        or not pg_catalog.has_table_privilege(auth.oid,tab.oid,'SELECT')
        or (tab.relrowsecurity and not (
           auth.rolsuper or auth.rolbypassrls or (auth.oid=tab.relowner and not tab.relforcerowsecurity)
        )))
  ) then raise exception 'Existing Lab wrapper owner lacks reviewed read access; no grants performed'; end if;
end;
$guard$;
create table lab_ranking_private.santa_reader_control_v1 (
  singleton boolean primary key default true check(singleton),
  dedicated boolean not null default false
);
insert into lab_ranking_private.santa_reader_control_v1(singleton) values(true);
alter table lab_ranking_private.santa_reader_control_v1 enable row level security;
revoke all on lab_ranking_private.santa_reader_control_v1 from public,anon,authenticated,service_role;

create function lab_ranking_private.santa_dedicated_reader_active_v1()
returns boolean language sql stable security invoker set search_path='' as $sql$
 select dedicated from lab_ranking_private.santa_reader_control_v1 where singleton
$sql$;
revoke all on function lab_ranking_private.santa_dedicated_reader_active_v1() from public,anon,authenticated,service_role;

-- Owner diagnostic reports counts only. Treat even dormant enrollment and
-- non-visible raw dated rows as a historical reconciliation issue.
create function lab_ranking_private.santa_legacy_evidence_v1()
returns jsonb language sql stable security invoker set search_path='' as $sql$
  select jsonb_build_object(
    'legacy_public_starts',coalesce((select total_play_count from public.get_game_play_stats('haken_no_santaclaus')),0),
    'legacy_public_players',coalesce((select player_count from public.get_game_play_stats('haken_no_santaclaus')),0),
    'common_sessions',(select count(*) from private.game_play_sessions where game_slug='haken_no_santaclaus'),
    'common_scores',(select count(*) from public.score_runs where game_slug='haken_no_santaclaus'),
    'common_events',(select count(*) from public.game_play_events where game_slug='haken_no_santaclaus'),
    'common_counted',(select count(*) from private.lab_counted_starts_v1 where game_slug='haken_no_santaclaus'),
    'common_enrolled',(select count(*) from private.lab_counted_start_modes_v1 where game_slug='haken_no_santaclaus'),
    'scalar_enrolled',(select count(*) from private.lab_play_batch_modes_v1 where game_slug='haken_no_santaclaus'),
    'scalar_batches',(select count(*) from private.lab_play_batch_days_v1 where game_slug='haken_no_santaclaus'),
    'scalar_highwaters',(select count(*) from private.lab_play_batch_highwater_v1 where game_slug='haken_no_santaclaus'),
    'exact_day_rows',(select count(*) from private.lab_start_receipt_jst_all_v1 where game_slug='haken_no_santaclaus'),
    'dedicated_day_rows',(select count(*) from private.lab_dedicated_receipt_jst_v1 where game_slug='haken_no_santaclaus')
  )
$sql$;
revoke all on function lab_ranking_private.santa_legacy_evidence_v1() from public,anon,authenticated,service_role;

-- Only a cold switch with independently checked old clients is permitted.
-- A nonzero legacy source needs a different reviewed plan.
create function lab_ranking_private.set_santa_dedicated_reader_v1(p_on boolean,p_old_clients_checked boolean)
returns boolean language plpgsql security invoker set search_path='' as $sql$
begin
  if p_on is null then return false; end if;
  perform 1 from lab_ranking_private.santa_reader_control_v1 where singleton for update;
  if p_on and (p_old_clients_checked is distinct from true
    or not exists (select 1 from public.games where game_slug='haken_no_santaclaus' and is_active)
    or exists (select 1 from jsonb_each_text(lab_ranking_private.santa_legacy_evidence_v1()) where value is distinct from '0')
   ) then return false; end if;
  update lab_ranking_private.santa_reader_control_v1 set dedicated=p_on where singleton;
  return found;
end;
$sql$;
revoke all on function lab_ranking_private.set_santa_dedicated_reader_v1(boolean,boolean) from public,anon,authenticated,service_role;

create or replace function lab_ranking_private.game_plays_between(p_from timestamptz, p_until timestamptz)
returns table (game_slug text, play_count bigint)
language sql stable security invoker set search_path = ''
as $body$
  with santa_mode as (
    select 1 from public.games
    where game_slug='haken_no_santaclaus' and is_active
      and lab_ranking_private.santa_dedicated_reader_active_v1()
  ), modes as (
    select g.game_slug as slug, p_from as lo, p_until as hi, least(p_until, m.enabled_at) as legacy_end
    from public.games g
    left join private.lab_counted_start_modes_v1 m on m.game_slug = g.game_slug
    where g.is_active and g.game_slug <> 'songen_wo_kakeyouka3'
      and (g.game_slug <> 'haken_no_santaclaus' or not exists (select 1 from santa_mode))
  ), dedicated(slug, played_at) as (
    select 'ikagetto', i.started_at from ikagetto_ranking_private.runs i where i.mode = 'fishing'
      and not exists (select from ikagetto_ranking_private.batch_start_days_v1 d where d.run_id=i.run_id)
    union all select 'inubo', started_at from inubo_ranking_private.runs
    union all select 'inubo', g.started_at from inubo_ranking_private.guest_starts g
      where not exists (select from inubo_ranking_private.runs r where r.run_id = g.run_id)
        and not exists (select from inubo_ranking_private.guest_batch_start_days_v1 j where j.run_id=g.run_id)
    union all select 'chameleol', received_at from private.kamereoru_launches
    union all select 'junglegym_onigokko', r.started_at from jungle_gym_ranking.runs r
      where not exists (select 1 from jungle_gym_ranking.batch_start_days_v1 d where d.run_id=r.run_id)
    union all select 'medjedshin_ha_mamotteru', r.started_at from medjed_ranking_private.runs r
      where not exists (select from medjed_ranking_private.batch_days_v1 d where d.run_id=r.id)
    union all select 'songen_wo_kakeyouka3_online', to_timestamp(started_at_ms / 1000.0)
      from songen3_online_ranking.events where kind = 'start'
    union all select game_slug, started_at from private.sabasaba_run_sessions
    union all select game_slug, started_at from private.tomatoku_runs_v1
  ), common_modes as (
    select * from modes where slug not in ('ikagetto','inubo','chameleol','junglegym_onigokko',
      'medjedshin_ha_mamotteru','songen_wo_kakeyouka3_online','sabasaba_normal','sabasaba_endless','tomatoku_competition_v1')
  ), named_sources(slug, player, n) as (
    select m.slug, s.normalized_name, count(*) from common_modes m join private.game_play_sessions s
      on s.game_slug = m.slug and s.started_at >= m.lo and s.started_at < m.legacy_end
      group by 1, 2
    union all
    -- Some older games send only a score. Prefer the start timestamp for linked submissions.
    select m.slug, s.normalized_name, count(*) from common_modes m join public.score_runs s
      on s.game_slug = m.slug and s.created_at >= m.lo
      left join private.game_play_sessions r on r.play_id = s.play_id and r.game_slug = s.game_slug
      where coalesce(r.started_at, s.created_at) >= m.lo and coalesce(r.started_at, s.created_at) < m.legacy_end
    and (m.slug<>'sainome_300_seconds' or not exists (
      select 1 from private.sainome_start_receipts_v2 p where p.score_run_id=s.id
    ))
      group by 1, 2
    union all
    -- Sainome creates its single event at start with a provisional retire result.
    select m.slug, e.normalized_name, count(*) from common_modes m join public.game_play_events e
      on e.game_slug = m.slug and e.created_at >= m.lo and e.created_at < m.legacy_end
      where (e.result_type = 'play' or (m.slug = 'sainome_300_seconds' and e.play_id is not null))
      and (m.slug<>'sainome_300_seconds' or not exists (
        select 1 from private.sainome_start_receipts_v2 p where p.event_id=e.id
      ))
      group by 1, 2
  ), guests(slug, played_at) as (
    select 'iroate', started_at from private.iroate_guest_plays_v1
    union all select 'ironarabe', started_at from private.ironarabe_guest_plays_v1
    union all select 'takkeu', started_at from private.takkeu_guest_plays_v1
    union all select game_slug, started_at from private.faitofuraito_guest_plays_v1
  ), totals(slug, n) as (
    select m.slug, count(*) from modes m join private.lab_counted_starts_v1 s
      on s.game_slug = m.slug and s.started_at >= greatest(m.lo, m.legacy_end) and s.started_at < m.hi
      where not exists (
        select 1 from private.lab_start_receipt_jst_all_v1 c where c.play_id=s.play_id and c.game_slug=m.slug
      ) group by 1
    union all
    select m.slug, count(*) from modes m
    join private.lab_start_receipt_jst_all_v1 c
      on m.slug=c.game_slug and c.play_day >= (m.lo at time zone 'Asia/Tokyo')::date
      and c.play_day < (m.hi at time zone 'Asia/Tokyo')::date
          + case when (m.hi at time zone 'Asia/Tokyo')::time > time '00:00' then 1 else 0 end
    where m.lo < m.hi group by 1
    union all
    select m.slug, count(*) from modes m join dedicated d on m.slug = d.slug
      and d.played_at >= m.lo and d.played_at < m.legacy_end group by 1
    union all
    -- Dedicated ledgers have separate identities; their original-day subset does
    -- not enter the generic canonical receipt table or any lifetime counter.
    select m.slug, count(*) from modes m
    join (
      select game_slug,play_day from private.lab_dedicated_receipt_jst_v1
      union all
      select 'inubo'::text,j.play_day from inubo_ranking_private.guest_batch_start_days_v1 j
        where not exists (select from inubo_ranking_private.runs r where r.run_id=j.run_id)
      union all
      select 'ikagetto'::text,j.play_day from ikagetto_ranking_private.batch_start_days_v1 j
        join ikagetto_ranking_private.runs i on i.run_id=j.run_id and i.mode='fishing'
      union all
      select 'medjedshin_ha_mamotteru'::text,j.play_day from medjed_ranking_private.batch_days_v1 j
    ) d
      on m.slug=d.game_slug and d.play_day >= (m.lo at time zone 'Asia/Tokyo')::date
      and d.play_day < (m.legacy_end at time zone 'Asia/Tokyo')::date
          + case when (m.legacy_end at time zone 'Asia/Tokyo')::time > time '00:00' then 1 else 0 end
    where m.lo < m.legacy_end group by 1
    union all
    select m.slug, count(*) from common_modes m join guests g on m.slug = g.slug
      and g.played_at >= m.lo and g.played_at < m.legacy_end group by 1
    union all
    -- Batch counts are intentionally day-granular. Include a whole JST day
    -- when it overlaps the window; existing event-level logic is unchanged.
    select m.slug, sum(b.play_count)::bigint from modes m join private.lab_play_batch_days_v1 b
      on b.game_slug=m.slug and b.play_day >= (m.lo at time zone 'Asia/Tokyo')::date
      and b.play_day < (m.hi at time zone 'Asia/Tokyo')::date
          + case when (m.hi at time zone 'Asia/Tokyo')::time > time '00:00' then 1 else 0 end
      where m.lo < m.hi group by m.slug
    union all
    -- The legacy receipts and sessions overlap. Keep the existing per-player maximum rule.
    select s.slug, max(s.n) from named_sources s group by s.slug, s.player
  )
  , observed(slug, n) as (
    select t.slug, sum(t.n)::bigint from totals t group by t.slug
    union all
    select 'haken_no_santaclaus'::text, s.plays
    from santa_mode,
      lateral (select santa_records_private.play_starts_between_v1(p_from,p_until) as plays) s
    where s.plays > 0
  )
  select o.slug, o.n from observed o order by o.n desc, o.slug;
$body$;
create or replace function lab_ranking_private.play_summary_v1()
returns table (ranked_players bigint, total_plays bigint, today_plays bigint, last_7_plays bigint, last_30_plays bigint)
language sql stable security definer set search_path = ''
as $body$
  with active as (
    select g.game_slug as slug from public.games g
    where g.is_active and g.game_slug <> 'songen_wo_kakeyouka3'
  ), today as (
    select (now() at time zone 'Asia/Tokyo')::date as local_date
  ), windows as (
    select days, (local_date - (days - 1))::timestamp at time zone 'Asia/Tokyo' as since
    from today cross join (values (1), (7), (30)) as w(days)
  ), time_attack as (
    -- The separate time-attack courses have their own launch IDs.
    select t.started_at from private.kamereoru_ta_launches t
    where exists (select from active where slug = 'chameleol')
  ), periods as (
    select w.days, (select coalesce(sum(p.play_count), 0)
                    from lab_ranking_private.game_plays_between(w.since, now()) p)
                  + (select count(*) from time_attack t
                     where t.started_at >= w.since and t.started_at < now()) as plays
    from windows w
  ), lifetime as (
    -- Use lifetime counters even when older plays have no dated receipt.
    select case
      when a.slug = 'haken_no_santaclaus' and lab_ranking_private.santa_dedicated_reader_active_v1()
        then (select total_play_count from public.santa_play_stats_v1())
      when a.slug = 'chameleol' then (select count(*) from private.kamereoru_launches)
                                   + (select count(*) from time_attack)
      when a.slug = 'ikagetto' then (select total_play_count from public.ikagetto_stats_v1())
      when a.slug = 'inubo' then (select total_play_count from public.get_inubo_play_stats_v1())
      when a.slug = 'junglegym_onigokko' then (select total_play_count from public.junglegym_stats_v1())
      when a.slug = 'medjedshin_ha_mamotteru' then (select total_play_count from public.medjed_stats_v1())
      when a.slug = 'songen_wo_kakeyouka3_online' then (select total_play_count from public.songen3_online_stats_v1())
      when a.slug in ('faitofuraito_normal', 'faitofuraito_easy') then
        (select total_play_count from public.get_faitofuraito_play_stats_v1(a.slug))
      when a.slug in ('sabasaba_normal', 'sabasaba_endless') then
        (select count(*) from private.sabasaba_run_sessions s where s.game_slug = a.slug)
      when a.slug = 'tomatoku_competition_v1' then
        (select count(s.started_at) from private.tomatoku_runs_v1 s where s.game_slug = a.slug)
      else (select total_play_count from public.get_game_play_stats(a.slug))
    end as plays from active a
  ), board_names(slug, name) as (
    -- Common games also have a play-count board (a score is optional there).
    select a.slug, p.display_name from active a
    cross join lateral private.get_game_player_counts_v1(a.slug) p
    where a.slug not in ('chameleol', 'ikagetto', 'inubo', 'junglegym_onigokko',
                         'medjedshin_ha_mamotteru', 'songen_wo_kakeyouka3_online')
    union all select 'chameleol', display_name from private.kamereoru_bests
    union all select 'chameleol', display_name from private.kamereoru_ta_bests
    union all select 'ikagetto', display_name from ikagetto_ranking_private.best_scores
    union all select 'inubo', display_name from inubo_ranking_private.best
    union all select 'junglegym_onigokko', display_name from jungle_gym_ranking.bests
    union all select 'medjedshin_ha_mamotteru', display_name from medjed_ranking_private.bests
    union all select 'songen_wo_kakeyouka3_online', display_name from songen3_online_ranking.events where kind = 'result'
  )
  select (select count(distinct nullif(btrim(b.name), '') collate "C")
          from board_names b join active a on a.slug = b.slug),
         (select coalesce(sum(plays), 0)::bigint from lifetime),
         max(plays) filter (where days = 1)::bigint,
         max(plays) filter (where days = 7)::bigint,
         max(plays) filter (where days = 30)::bigint
  from periods;
$body$;
notify pgrst,'reload schema';
commit;
