-- Add only columns that the real Elevator registration and ranking SQL require,
-- layered atop the consolidated Lab play-count fixtures. Never apply to live.
alter table public.games
  add title text, add game_url text, add description text, add share_text text,
  add display_order integer, add release_date date, add submission_mode text,
  add top_ranking_type text, add score_order text, add score_unit text, add score_scale integer,
  add score_decimals integer, add score_label text, add first_score_label text,
  add best_score_label text, add score_min integer, add score_max integer;
alter table private.game_play_sessions add display_name text, add updated_at timestamptz;
create table public.game_scores (
  game_slug text, normalized_name text, display_name text, play_count integer,
  first_score integer, best_score integer, updated_at timestamptz, ranking_status text
);
create function public.normalize_player_name(text) returns text language sql immutable
as $$ select lower(btrim($1)) $$;

-- The fixture uses a two-column fake for other dedicated games. Replace that
-- fake (before any reader is installed) with the real six-column signature.
drop function private.get_game_player_counts_v1(text);
create function private.get_game_player_counts_v1(text)
returns table(normalized_name text,display_name text,play_count integer,first_score integer,best_score integer,updated_at timestamptz)
language sql as $$ select lower(display_name),display_name,play_count,0,0,null::timestamptz
  from private.named_fixture where game_slug=$1 $$;
