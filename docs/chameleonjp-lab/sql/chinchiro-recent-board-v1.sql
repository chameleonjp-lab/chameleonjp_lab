-- Only replace the first-day eligibility subquery, preserving rank, pagination,
-- search_path and grants. Anonymous starts have no corresponding result row.
-- Bind this change to the exact existing definition and fail on any drift.
do $migration$
declare
  board regprocedure := 'lab_ranking_private.chinchiro_board_v1(text,integer,integer)'::regprocedure;
  original text := $original$
  with totals as (
    select r.player_name, sum(r.wins) w, sum(r.losses) l, sum(r.draws) d,
      max(r.streak) streak, max(r.single_win) single_win, max(r.winnings) winnings,
      min(r.loss_money) loss_money, max(r.winnings+r.loss_money) settlement
    from private.chinchiro_results_v1 r left join public.game_scores g on g.normalized_name=r.player_name
      and g.game_slug='otoshidama_chinchiro'
    where coalesce(g.ranking_status,'normal')='normal' and p_metric in ('rounds','streak','single','winnings','loss','net')
      and p_offset>=0 and p_limit between 1 and 501 group by r.player_name
  ), ranked as (
    select rank() over(order by case p_metric when 'rounds' then w+l+d when 'streak' then streak
      when 'single' then single_win when 'winnings' then winnings when 'loss' then -loss_money
      when 'net' then settlement end desc) as place, totals.* from totals
  )
  select place, player_name, w, l, d, ranked.streak, ranked.single_win, ranked.winnings, ranked.loss_money, ranked.settlement
    from (select ranked.*,row_number() over(order by place,player_name collate "C") pos from ranked) ranked
    where pos<=100 or player_name in (
      select r.player_name from private.chinchiro_results_v1 r join private.lab_counted_starts_v1 s using(play_id)
      group by r.player_name having min(s.started_at)>=private.lab_midnight_v1())
    order by place, player_name collate "C"
    offset greatest(p_offset,0) limit least(greatest(p_limit,1),501);
$original$;
  replacement text := $replacement$
  with totals as (
    select r.player_name, sum(r.wins) w, sum(r.losses) l, sum(r.draws) d,
      max(r.streak) streak, max(r.single_win) single_win, max(r.winnings) winnings,
      min(r.loss_money) loss_money, max(r.winnings+r.loss_money) settlement
    from private.chinchiro_results_v1 r left join public.game_scores g on g.normalized_name=r.player_name
      and g.game_slug='otoshidama_chinchiro'
    where coalesce(g.ranking_status,'normal')='normal' and p_metric in ('rounds','streak','single','winnings','loss','net')
      and p_offset>=0 and p_limit between 1 and 501 group by r.player_name
  ), ranked as (
    select rank() over(order by case p_metric when 'rounds' then w+l+d when 'streak' then streak
      when 'single' then single_win when 'winnings' then winnings when 'loss' then -loss_money
      when 'net' then settlement end desc) as place, totals.* from totals
  )
  select place, player_name, w, l, d, ranked.streak, ranked.single_win, ranked.winnings, ranked.loss_money, ranked.settlement
    from (select ranked.*,row_number() over(order by place,player_name collate "C") pos from ranked) ranked
    where pos<=100 or player_name in (
      with recent as materialized (
        select play_id from private.lab_counted_starts_v1
        where game_slug='otoshidama_chinchiro' and started_at>=private.lab_midnight_v1()
      ), candidates as materialized (
        select distinct r.player_name from recent join private.chinchiro_results_v1 r using (play_id)
      )
      select today.player_name from candidates today
      where not exists (
          select 1 from private.chinchiro_results_v1 prev join private.lab_counted_starts_v1 p using(play_id)
          where prev.player_name=today.player_name and p.started_at < private.lab_midnight_v1() offset 0
        ))
    order by place, player_name collate "C"
    offset greatest(p_offset,0) limit least(greatest(p_limit,1),501);
$replacement$;
  body text;
  previous_acl aclitem[];
begin
  select prosrc, proacl into strict body,previous_acl from pg_catalog.pg_proc where oid=board;
  if body is distinct from original then
    raise exception 'Unexpected current Chinchiro board definition';
  end if;
  -- A result is accepted only with a counted start for this game.
  if exists (
    select from private.chinchiro_results_v1 r
    left join private.lab_counted_starts_v1 s using(play_id)
    where s.game_slug is distinct from 'otoshidama_chinchiro' or s.started_at is null
  ) then raise exception 'Unexpected Chinchiro start'; end if;
  execute replace(pg_catalog.pg_get_functiondef(board),original,replacement);
  if not exists (
    select from pg_catalog.pg_proc where oid=board and prosrc=replacement
      and proacl is not distinct from previous_acl and prosecdef and provolatile='s'
  ) then raise exception 'Unexpected Chinchiro board metadata'; end if;
end;
$migration$;
