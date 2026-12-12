-- Compute relative positions against all qualified players. Name-only visitor
-- queries may return a personal record only while it is on a current board.
do $patch$
declare f text; id regprocedure;
begin
  id:='public.get_player_score_summary_with_metadata(text,text)'::regprocedure;
  if (select md5(prosrc) from pg_proc where oid=id) is distinct from 'b4c94948dd47f75916c482f4f7d454a6' then raise exception 'definition changed %',id; end if;
  f:=pg_get_functiondef(id);
  if strpos(f,$find$from private.lab_scores_for_read_v1(p_game_slug,p_normalized_name) gs$find$)=0 then raise exception 'missing edit % #0',id; end if;
  f:=replace(f,$find$from private.lab_scores_for_read_v1(p_game_slug,p_normalized_name) gs$find$,$edit$from public.game_scores gs$edit$);
  execute f;
  id:='public.get_takkeu_player_position_v1(text)'::regprocedure;
  if (select md5(prosrc) from pg_proc where oid=id) is distinct from '37911733cb6c669661dee8de9086212c' then raise exception 'definition changed %',id; end if;
  f:=pg_get_functiondef(id);
  if strpos(f,$find$where e.normalized_name = public.normalize_player_name(p_normalized_name)$find$)=0 then raise exception 'missing edit % #0',id; end if;
  f:=replace(f,$find$where e.normalized_name = public.normalize_player_name(p_normalized_name)$find$,$edit$where e.normalized_name = public.normalize_player_name(p_normalized_name)
      and exists(select from public.game_scores current_score
        where current_score.game_slug='takkeu' and current_score.normalized_name=e.normalized_name)$edit$);
  execute f;
end $patch$;

-- Look up the single current subject before calculating their position.
do $position$
begin
 if (select md5(prosrc) from pg_proc where oid='public.get_takkeu_player_position_v1(text)'::regprocedure)
   is distinct from '81c13855d04656f62a4de1660a44f49f' then raise exception 'position function changed'; end if;
end $position$;
create or replace function public.get_takkeu_player_position_v1(p_normalized_name text)
returns table(rank_no bigint,total_entries bigint,best_score integer)
language sql stable security definer set search_path='' as $fn$
  with mine as materialized (
    select s.best_score from public.game_scores s
    where s.game_slug='takkeu' and s.normalized_name=public.normalize_player_name(p_normalized_name)
      and s.first_score is not null and coalesce(s.ranking_status,'normal')='normal'
  )
  select 1 + count(*) filter(where e.best_score>m.best_score),count(*),m.best_score
  from mine m cross join private.lab_scores_for_read_v1('takkeu',null) e
  where e.first_score is not null and coalesce(e.ranking_status,'normal')='normal'
  group by m.best_score
$fn$;
