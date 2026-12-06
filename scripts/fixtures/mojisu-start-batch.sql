-- Additional empty PGlite schema on top of lab-batch-foundation.sql.
-- No production data. The actual ranking contract creates the replaced
-- table and indexes in the test; required preexisting public fields follow.
alter table public.games add display_order integer, add game_url text, add description text,
 add submission_mode text, add top_ranking_type text, add score_order text,
 add score_min integer, add score_max integer, add score_scale integer, add score_decimals integer;
drop table private.game_play_sessions;
alter table public.score_runs add id bigint generated always as identity primary key,
 add client_version text, add score integer, add metadata jsonb default '{}';
create table public.players(normalized_name text primary key,display_name text,created_at timestamptz,last_played_at timestamptz);
create table public.game_scores(
 normalized_name text,game_slug text,display_name text,first_score integer,best_score integer,play_count integer,
 first_score_at timestamptz,best_score_at timestamptz,updated_at timestamptz,primary key(normalized_name,game_slug)
);
create function public.normalize_player_name(input_name text) returns text language sql immutable set search_path=''
as $$ select btrim(coalesce(input_name,'')) $$;
-- Expose the actual fixture aggregate to the production stats reader so
-- the named-result-no-second-start assertion is not a vacuous stub test.
create or replace function private.get_game_player_counts_v1(text)
returns table(display_name text, play_count integer) language sql stable
as $$ select g.display_name,g.play_count from public.game_scores g where g.game_slug=$1 $$;
