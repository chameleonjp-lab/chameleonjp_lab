-- Isolated review candidate. Not a production migration or an RPC.
-- Retains the independently specified rolling-month leaderboard.
create function private.lab_recent_play_periods_rehearsal_v1(
  p_captured_at timestamptz, p_summary jsonb
)
returns jsonb
language sql stable strict security invoker
set search_path = ''
as $function$
  with windows as (
    select days,
      ((p_captured_at at time zone 'Asia/Tokyo')::date - (days-1))::timestamp
        at time zone 'Asia/Tokyo' as since
    from (values (7), (30)) as w(days)
  ), all_period_plays as (
    select w.days, p.game_slug, p.play_count
    from windows w
      cross join lateral lab_ranking_private.game_plays_between(w.since,p_captured_at) p
    union all
    -- TA has a separate launch source and is not in game_plays_between.
    -- Mirror the existing dashboard scope, but attach it to the card's game.
    select w.days, 'chameleol', count(*)
    from windows w
      join private.kamereoru_ta_launches t
        on t.started_at >= w.since and t.started_at < p_captured_at
    where exists (
      select 1 from public.games g where g.game_slug = 'chameleol' and g.is_active
    )
    group by w.days
  ), totals as (
    select game_slug,
      coalesce(sum(play_count) filter (where days = 7), 0)::bigint as last_7_plays,
      coalesce(sum(play_count) filter (where days = 30), 0)::bigint as last_30_plays
    from all_period_plays group by game_slug
  ), cards as (
    select g.game_slug, coalesce(t.last_7_plays, 0)::bigint as last_7_plays,
      coalesce(t.last_30_plays, 0)::bigint as last_30_plays
    from public.games g left join totals t using (game_slug)
    where g.is_active and g.game_slug <> 'songen_wo_kakeyouka3'
  )
  select pg_catalog.jsonb_build_object(
    'play_periods', pg_catalog.jsonb_build_object(
      'version', 1, 'generated_at', p_captured_at,
      'since_7_jst', (select (since at time zone 'Asia/Tokyo')::date from windows where days = 7),
      'since_30_jst', (select (since at time zone 'Asia/Tokyo')::date from windows where days = 30),
      'rows', coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(c) order by c.game_slug),'[]'::jsonb)
    ),
    'summary', p_summary || pg_catalog.jsonb_build_object(
      'last_7_plays', coalesce(sum(c.last_7_plays),0)::bigint,
      'last_30_plays', coalesce(sum(c.last_30_plays),0)::bigint
    )
  )
  from cards c;
$function$;

revoke all on function private.lab_recent_play_periods_rehearsal_v1(timestamptz,jsonb)
from public, anon, authenticated, service_role;
