-- Only confirmed device pairs share a ranking. Keep raw runs for retries and ownership checks.
create table private.tsunawataru_player_aliases_v1 (
  device_player_id uuid primary key,
  canonical_player_id uuid not null,
  check (device_player_id <> canonical_player_id)
);
revoke all on private.tsunawataru_player_aliases_v1 from public, anon, authenticated;

create or replace function private.get_game_player_counts_v1(p_game_slug text)
returns table (
  normalized_name text,
  display_name text,
  play_count integer,
  first_score integer,
  best_score integer,
  updated_at timestamp with time zone
)
language sql
stable
security invoker
set search_path = ''
as $function$
  with session_counts as (
    select
      s.normalized_name,
      max(s.display_name) as display_name,
      count(*)::integer as play_count,
      max(s.updated_at) as updated_at
    from private.game_play_sessions as s
    where s.game_slug = pg_catalog.lower(pg_catalog.btrim(coalesce(p_game_slug, '')))
    group by s.normalized_name
  ),
  score_counts as (
    select
      gs.normalized_name, gs.display_name, gs.play_count,
      gs.first_score, gs.best_score, gs.updated_at, gs.ranking_status
    from public.game_scores as gs
    where gs.game_slug = pg_catalog.lower(pg_catalog.btrim(coalesce(p_game_slug, '')))
    union all
    select ej.normalized_name, ej.display_name, ej.play_count,
      ej.first_score, ej.best_score, ej.updated_at, ej.ranking_status
    from private.elevator_jump_bests_v1 ej
    where ej.game_slug = pg_catalog.lower(pg_catalog.btrim(coalesce(p_game_slug, '')))
    union all
    select 'tw-' || pg_catalog.md5(coalesce(a.canonical_player_id, r.player_id)::text),
      (array_agg(r.display_name order by r.started_at desc, r.play_id desc))[1],
      count(*)::integer,
      (array_agg(r.distance_cm order by r.started_at, r.play_id) filter (where r.distance_cm is not null))[1],
      max(r.distance_cm), max(coalesce(r.finished_at, r.started_at)), 'normal'
    from private.tsunawataru_named_runs_v1 r
    left join private.tsunawataru_player_aliases_v1 a on a.device_player_id = r.player_id
    where pg_catalog.lower(pg_catalog.btrim(p_game_slug)) = 'tsunawataru'
    group by coalesce(a.canonical_player_id, r.player_id)
  )
  select
    coalesce(gs.normalized_name, sc.normalized_name) as normalized_name,
    coalesce(gs.display_name, sc.display_name) as display_name,
    greatest(coalesce(gs.play_count, 0), coalesce(sc.play_count, 0))::integer as play_count,
    gs.first_score,
    gs.best_score,
    greatest(gs.updated_at, sc.updated_at) as updated_at
  from score_counts as gs
  full join session_counts as sc on sc.normalized_name = gs.normalized_name
  where coalesce(gs.ranking_status, 'normal') = 'normal';
$function$;
