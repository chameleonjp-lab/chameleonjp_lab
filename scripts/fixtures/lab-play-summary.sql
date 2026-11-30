-- The dated-play tables come from the monthly-games fixture. Stand in for
-- game-owned leaderboards and lifetime counters, which have separate contracts.
create schema lab_ranking_private;
grant usage on schema lab_ranking_private to anon, authenticated;
create table private.kamereoru_ta_launches(started_at timestamptz);
create table private.kamereoru_bests(display_name text);
create table private.kamereoru_ta_bests(display_name text);
create table ikagetto_ranking_private.best_scores(display_name text);
create table inubo_ranking_private.best(display_name text);
create table jungle_gym_ranking.bests(display_name text);
create table medjed_ranking_private.bests(display_name text);
alter table songen3_online_ranking.events add column display_name text;
create function private.get_game_player_counts_v1(text) returns table(display_name text)
language sql as $$ select distinct normalized_name from private.game_play_sessions where game_slug = $1 $$;
create function public.get_game_play_stats(text) returns table(total_play_count bigint)
language sql as $$ select 42::bigint $$;
create function public.get_faitofuraito_play_stats_v1(text) returns table(total_play_count bigint)
language sql as $$ select 0::bigint $$;
create function public.get_inubo_play_stats_v1() returns table(total_play_count bigint)
language sql as $$ select 3::bigint $$;
create function public.junglegym_stats_v1() returns table(total_play_count bigint)
language sql as $$ select 0::bigint $$;
create function public.medjed_stats_v1() returns table(total_play_count bigint)
language sql as $$ select 0::bigint $$;
create function public.songen3_online_stats_v1() returns table(total_play_count bigint)
language sql as $$ select 0::bigint $$;
create function public.ikagetto_stats_v1() returns table(total_play_count bigint)
language sql as $$ select 9::bigint $$;
