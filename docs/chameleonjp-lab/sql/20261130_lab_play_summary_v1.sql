-- Shared dated receipts. Only fixed-window public functions can call this helper.
create function lab_ranking_private.game_plays_between(p_from timestamptz, p_until timestamptz)
returns table (game_slug text, play_count bigint)
language sql stable security invoker set search_path = ''
as $body$
  with modes as (
    select g.game_slug as slug, p_from as lo, p_until as hi, least(p_until, m.enabled_at) as legacy_end
    from public.games g
    left join private.lab_counted_start_modes_v1 m on m.game_slug = g.game_slug
    where g.is_active and g.game_slug <> 'songen_wo_kakeyouka3'
  ), dedicated(slug, played_at) as (
    select 'ikagetto', started_at from ikagetto_ranking_private.runs where mode = 'fishing'
    union all select 'inubo', started_at from inubo_ranking_private.runs
    union all select 'inubo', g.started_at from inubo_ranking_private.guest_starts g
      where not exists (select from inubo_ranking_private.runs r where r.run_id = g.run_id)
    union all select 'chameleol', received_at from private.kamereoru_launches
    union all select 'junglegym_onigokko', started_at from jungle_gym_ranking.runs
    union all select 'medjedshin_ha_mamotteru', started_at from medjed_ranking_private.runs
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
      group by 1, 2
    union all
    -- Sainome creates its single event at start with a provisional retire result.
    select m.slug, e.normalized_name, count(*) from common_modes m join public.game_play_events e
      on e.game_slug = m.slug and e.created_at >= m.lo and e.created_at < m.legacy_end
      where e.result_type = 'play' or (m.slug = 'sainome_300_seconds' and e.play_id is not null)
      group by 1, 2
  ), guests(slug, played_at) as (
    select 'iroate', started_at from private.iroate_guest_plays_v1
    union all select 'ironarabe', started_at from private.ironarabe_guest_plays_v1
    union all select 'takkeu', started_at from private.takkeu_guest_plays_v1
    union all select game_slug, started_at from private.faitofuraito_guest_plays_v1
  ), totals(slug, n) as (
    select m.slug, count(*) from modes m join private.lab_counted_starts_v1 s
      on s.game_slug = m.slug and s.started_at >= greatest(m.lo, m.legacy_end) and s.started_at < m.hi group by 1
    union all
    select m.slug, count(*) from modes m join dedicated d on m.slug = d.slug
      and d.played_at >= m.lo and d.played_at < m.legacy_end group by 1
    union all
    select m.slug, count(*) from common_modes m join guests g on m.slug = g.slug
      and g.played_at >= m.lo and g.played_at < m.legacy_end group by 1
    union all
    -- The legacy receipts and sessions overlap. Keep the existing per-player maximum rule.
    select s.slug, max(s.n) from named_sources s group by s.slug, s.player
  )
  select t.slug, sum(t.n)::bigint from totals t group by t.slug order by sum(t.n) desc, t.slug;
$body$;
revoke all on function lab_ranking_private.game_plays_between(timestamptz, timestamptz)
  from public, anon, authenticated, service_role;

-- Keep the popular-games API's existing rolling calendar-month contract.
create or replace function public.lab_monthly_game_plays_v1()
returns table (game_slug text, play_count bigint)
language sql stable security definer set search_path = ''
as $body$
  select * from lab_ranking_private.game_plays_between(
    ((now() at time zone 'Asia/Tokyo') - interval '1 month') at time zone 'Asia/Tokyo', now()
  ) order by play_count desc, game_slug;
$body$;

-- This helper has no caller-supplied parameters and returns only five counts.
create function lab_ranking_private.play_summary_v1()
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
revoke all on function lab_ranking_private.play_summary_v1() from public;
grant execute on function lab_ranking_private.play_summary_v1() to anon, authenticated, service_role;

create function public.lab_play_summary_v1()
returns table (ranked_players bigint, total_plays bigint, today_plays bigint, last_7_plays bigint, last_30_plays bigint)
language sql stable security invoker set search_path = ''
begin atomic
  select * from lab_ranking_private.play_summary_v1();
end;
revoke all on function public.lab_play_summary_v1() from public;
grant execute on function public.lab_play_summary_v1() to anon, authenticated, service_role;
notify pgrst, 'reload schema';
