create role anon; create role authenticated; create role service_role;
    create schema private; create schema ikagetto_ranking_private; create schema inubo_ranking_private;
    create schema jungle_gym_ranking; create schema medjed_ranking_private; create schema songen3_online_ranking;
    create table public.games(game_slug text primary key,is_active boolean);
    create table private.game_play_sessions(game_slug text, normalized_name text, play_id uuid, started_at timestamptz);
    create table public.score_runs(game_slug text, normalized_name text, play_id uuid, created_at timestamptz);
    create table public.game_play_events(game_slug text, normalized_name text, play_id text, result_type text, created_at timestamptz);
    create table ikagetto_ranking_private.runs(mode text, started_at timestamptz);
    create table inubo_ranking_private.runs(run_id integer, started_at timestamptz);
    create table inubo_ranking_private.guest_starts(like inubo_ranking_private.runs);
    create table private.kamereoru_launches(received_at timestamptz);
    create table jungle_gym_ranking.runs(started_at timestamptz);
    create table medjed_ranking_private.runs(started_at timestamptz);

    create table private.sabasaba_run_sessions(game_slug text, started_at timestamptz);
    create table private.tomatoku_runs_v1(like private.sabasaba_run_sessions);
    create table private.faitofuraito_guest_plays_v1(like private.sabasaba_run_sessions);
    create table private.iroate_guest_plays_v1(started_at timestamptz);
    create table private.ironarabe_guest_plays_v1(started_at timestamptz);
    create table private.takkeu_guest_plays_v1(started_at timestamptz);
  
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
create table private.named_fixture(game_slug text,display_name text,play_count integer);
create function private.get_game_player_counts_v1(text) returns table(display_name text,play_count integer) language sql as $fixture$ select display_name,play_count from private.named_fixture where game_slug = $1 $fixture$;

create function public.get_faitofuraito_play_stats_v1(text) returns table(total_play_count bigint)
language sql as $$ select 0::bigint $$;
create function public.get_inubo_play_stats_v1() returns table(total_play_count bigint)
language sql as $$ select 3::bigint $$;
create function public.junglegym_stats_v1() returns table(total_play_count bigint)
language sql as $$ select 0::bigint $$;
create function public.medjed_stats_v1() returns table(total_play_count bigint)
language sql as $$ select 0::bigint $$;
create function public.ikagetto_stats_v1() returns table(total_play_count bigint)
language sql as $$ select 9::bigint $$;

CREATE SCHEMA extensions; CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
ALTER TABLE public.games add column if not exists title text, add column if not exists game_url text, add column if not exists description text, add column if not exists share_text text, add column if not exists display_order integer, add column if not exists release_date date, add column if not exists submission_mode text, add column if not exists top_ranking_type text, add column if not exists score_order text, add column if not exists score_unit text, add column if not exists score_scale integer, add column if not exists score_decimals integer, add column if not exists score_label text, add column if not exists first_score_label text, add column if not exists best_score_label text, add column if not exists score_min integer, add column if not exists score_max integer;
