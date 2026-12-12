-- A start without a submitted score can move a play-count ranking.
-- Include the separate receipts used by the lift and rope games in the same check.
do $pin$
begin
 if (select md5(prosrc) from pg_proc where oid='public.lab_common_score_revision_v1(text)'::regprocedure)
   is distinct from '798ec869d2bd550e326eb343e8909f0e' then raise exception 'revision source changed'; end if;
end $pin$;
create or replace function public.lab_common_score_revision_v1(p_game_slug text)
returns timestamptz language sql stable security definer set search_path='' as $fn$
 select greatest(
  (select max(greatest(s.updated_at,s.best_score_at,s.first_score_at,s.ranking_status_updated_at))
    from public.game_scores s where s.game_slug=g.game_slug),
  (select max(s.updated_at) from private.game_play_sessions s where s.game_slug=g.game_slug),
  case when g.game_slug in ('elevator_jump_normal_ej6_lift5','elevator_jump_hard_ej6_lift5')
    then (select max(b.updated_at) from private.elevator_jump_bests_v1 b where b.game_slug=g.game_slug) end,
  case when g.game_slug='tsunawataru' then
   (select max(greatest(started_at,finished_at)) from private.tsunawataru_named_runs_v1) end
 )
 from public.games g join private.lab_common_boards_v1 c using(game_slug)
 where g.game_slug=p_game_slug and g.is_active
$fn$;
