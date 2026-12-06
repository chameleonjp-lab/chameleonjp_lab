-- Narrow local fixture only. Never apply this file against a shared database.
create role anon;
create role authenticated;
create role service_role;
create schema private;
create schema lab_ranking_private;
grant usage on schema private,lab_ranking_private to anon;
create table public.games(game_slug text primary key, is_active boolean, submission_mode text, game_url text);
insert into public.games values('tsunawataru',true,'verified','https://chameleonjp-lab.github.io/tsunawataru/');
create function public.get_game_play_stats(text) returns table(total_play_count bigint)
language sql as $$ select 0::bigint $$;
create table private.lab_counted_start_modes_v1(game_slug text primary key, legacy_play_count bigint);
create table private.lab_counted_starts_v1(
  play_id uuid primary key, game_slug text not null, started_at timestamptz not null default now()
);
create index fixture_receipt_window on private.lab_counted_starts_v1(game_slug,started_at);
create table private.chinchiro_batch_start_days_v1(play_id uuid, play_day date);
