-- Run once under an unchanging snapshot. If any count/board differs, roll back.
begin isolation level repeatable read;
set local lock_timeout = '2s';
create temporary table lab_before on commit drop as select
  (select jsonb_object_agg(g.game_slug, to_jsonb(t)) from public.games g cross join lateral public.get_game_play_stats(g.game_slug) t) as per_game,
  (select jsonb_object_agg(game_slug,play_count) from public.lab_monthly_game_plays_v1()) as monthly,
  (select to_jsonb(p) from lab_ranking_private.play_summary_v1() p) as summary,
  (select md5(string_agg(to_jsonb(s)::text,'|' order by s.game_slug,s.normalized_name)) from public.game_scores s) as scores_hash,
  (select md5(string_agg(to_jsonb(r)::text,'|' order by r.id)) from public.score_runs r) as runs_hash,
  (select md5(string_agg(to_jsonb(p)::text,'|' order by p.game_slug,p.normalized_name)) from (select g.game_slug,c.* from public.games g cross join lateral private.get_game_player_counts_v1(g.game_slug) c) p) as board_hash,
  (select jsonb_object_agg(game_slug,accepted_count) from private.lab_counted_start_totals_v1) as counts,
  (select jsonb_object_agg(game_slug,total) from (select game_slug,sum(play_count) total from private.lab_play_batch_days_v1 group by 1) x) batches,
  (select jsonb_object_agg(game_slug,quantity) from private.lab_reported_play_baselines_v1) as baselines;
create temporary table lab_moved on commit drop as select private.lab_compact_starts_v2() n;
do $verify$
declare initial jsonb; current_view jsonb;
begin
  select to_jsonb(s) into initial from lab_before s;
  select to_jsonb(s) into current_view from (select
  (select jsonb_object_agg(g.game_slug, to_jsonb(t)) from public.games g cross join lateral public.get_game_play_stats(g.game_slug) t) as per_game,
  (select jsonb_object_agg(game_slug,play_count) from public.lab_monthly_game_plays_v1()) as monthly,
  (select to_jsonb(p) from lab_ranking_private.play_summary_v1() p) as summary,
  (select md5(string_agg(to_jsonb(s)::text,'|' order by s.game_slug,s.normalized_name)) from public.game_scores s) as scores_hash,
  (select md5(string_agg(to_jsonb(r)::text,'|' order by r.id)) from public.score_runs r) as runs_hash,
  (select md5(string_agg(to_jsonb(p)::text,'|' order by p.game_slug,p.normalized_name)) from (select g.game_slug,c.* from public.games g cross join lateral private.get_game_player_counts_v1(g.game_slug) c) p) as board_hash,
  (select jsonb_object_agg(game_slug,accepted_count) from private.lab_counted_start_totals_v1) as counts,
  (select jsonb_object_agg(game_slug,total) from (select game_slug,sum(play_count) total from private.lab_play_batch_days_v1 group by 1) x) batches,
  (select jsonb_object_agg(game_slug,quantity) from private.lab_reported_play_baselines_v1) as baselines) s;
  if current_view is distinct from initial then raise exception 'Play, score or board changed during compaction'; end if;
  if (select count(*) from private.lab_counted_starts_v1) +
    (select coalesce(sum(cardinality(ids)),0) from private.lab_replay_blocks_v2)
      <> (select sum(accepted_count) from private.lab_counted_start_totals_v1)
  then raise exception 'Count reconciliation failed'; end if;
end $verify$;
select n as packed, (select count(*) from private.lab_counted_starts_v1) live,
  (select count(*) from public.games) verified_games, (select count(*) from public.game_scores) verified_score_rows,
  (select count(*) from public.score_runs) verified_score_runs from lab_moved;
commit;
