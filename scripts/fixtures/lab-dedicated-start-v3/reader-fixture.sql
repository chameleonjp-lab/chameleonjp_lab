-- Minimal table shapes for the actual pinned Lab #126 phase and #38 readers.
-- This fixture does not apply game writers or connect to production.
alter table public.score_runs add column id bigint generated always as identity;
alter table public.game_play_events add column id bigint generated always as identity;
alter table jungle_gym_ranking.runs add column run_id uuid;
create table jungle_gym_ranking.batch_start_days_v1(run_id uuid primary key,play_day date);
create table private.sainome_start_receipts_v2(play_id uuid primary key,play_day date,score_run_id bigint,event_id bigint,normalized_name text);
create table private.lab_counted_start_modes_v1(game_slug text primary key, enabled_at timestamptz, legacy_play_count bigint);
create table private.lab_counted_starts_v1(play_id uuid primary key,game_slug text,started_at timestamptz);
create table private.lab_play_batch_modes_v1(game_slug text primary key);
create table private.lab_play_batch_days_v1(game_slug text,play_day date,play_count bigint);
create table private.lab_play_batch_highwater_v1(game_slug text,play_day date,producer_id uuid,accepted_total bigint);
create table private.lab_start_receipt_jst_all_v1(play_id uuid,game_slug text,play_day date);
create schema santa_records_private;
create table santa_records_private.runs(run_id uuid primary key,started_at timestamptz not null,participant_id uuid);
create table santa_records_private.start_batch_run_days_v1(run_id uuid primary key references santa_records_private.runs,play_day date not null);

-- Private receipt shapes: isolation for the unified reader only.
alter table ikagetto_ranking_private.runs add column run_id uuid;
alter table medjed_ranking_private.runs add column id uuid;
create table inubo_ranking_private.guest_batch_start_days_v1(run_id integer primary key,play_day date not null);
create table ikagetto_ranking_private.batch_start_days_v1(run_id uuid primary key,play_day date not null);
create table medjed_ranking_private.batch_days_v1(run_id uuid primary key,play_day date not null);
