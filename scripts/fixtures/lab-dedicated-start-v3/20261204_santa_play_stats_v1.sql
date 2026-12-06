-- A shift counts once, including anonymous and unfinished shifts across all rules.
begin;
create function public.santa_play_stats_v1()
returns table(total_play_count bigint, player_count bigint)
language sql stable security definer
set search_path = ''
as $sql$
  select count(*), count(distinct r.participant_id)
  from santa_records_private.runs as r
$sql$;
revoke all on function public.santa_play_stats_v1() from public, anon, authenticated;
grant execute on function public.santa_play_stats_v1() to anon;
commit;
