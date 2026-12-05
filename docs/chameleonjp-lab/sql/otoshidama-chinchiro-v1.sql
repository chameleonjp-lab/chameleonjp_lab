-- Make the backend available independently of the catalog release.
begin;
insert into public.games(game_slug,title,game_url,description,share_text,release_date,display_order,
  score_label,best_score_label,score_unit,submission_mode,score_min,score_max,is_active)
values ('otoshidama_chinchiro','お年玉チンチロ','https://chameleonjp-lab.github.io/otoshidama_chinchiro/',
  'お年玉3,000円を賭けて、お婆ちゃんとサイコロ勝負。','お年玉チンチロ','2026-12-05',74,
  '最終精算','最高の最終精算','円','verified',-100000000,120015000,false);
insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count) values ('otoshidama_chinchiro',0);

create table private.chinchiro_results_v1 (
  play_id uuid primary key references private.lab_counted_starts_v1(play_id),
  player_name text not null,
  wins integer not null, losses integer not null, draws integer not null,
  streak integer not null, single_win bigint not null, winnings bigint not null, loss_money bigint not null
);
alter table private.chinchiro_results_v1 enable row level security;
revoke all on private.chinchiro_results_v1 from public, anon, authenticated;
create index chinchiro_results_name on private.chinchiro_results_v1(player_name);

create function lab_ranking_private.chinchiro_finish_v1(p_play_id uuid,p_name text,
  p_wins integer,p_losses integer,p_draws integer,p_streak integer,p_single bigint,p_winnings bigint,p_loss bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  slug constant text := 'otoshidama_chinchiro';
  clean_name text := btrim(normalize(p_name, NFKC));
  rounds bigint := p_wins::bigint + p_losses + p_draws;
  net bigint;
  old private.chinchiro_results_v1%rowtype;
begin
  if clean_name is null or length(clean_name) not between 1 and 16 or clean_name ~ '[[:cntrl:]]'
    or clean_name !~ '[^[:space:]]' or num_nulls(p_wins,p_losses,p_draws,p_streak,p_single,p_winnings,p_loss) > 0
    or least(p_wins,p_losses,p_draws,p_streak,p_single,p_winnings) < 0 or rounds < 1
    or p_streak > p_wins or (p_streak=0) <> (p_wins=0) or p_single > 100015000
    or (p_single=0) <> (p_wins=0) or p_winnings < p_single or p_winnings > p_single * p_wins
    or p_winnings < 100::bigint * p_wins or p_loss > -100::bigint * p_losses
    or p_loss < -100015000::bigint * p_losses or mod(p_single,100) <> 0
    or mod(p_loss,100) <> 0 or mod(p_winnings,100) <> 0 then return false; end if;
  net := p_winnings + p_loss;
  if net not between -80015000 and 120015000 then return false; end if;
  if not exists (select from private.lab_counted_starts_v1 where play_id=p_play_id and game_slug=slug)
    then return false; end if;
  insert into private.chinchiro_results_v1 values
    (p_play_id,clean_name,p_wins,p_losses,p_draws,p_streak,p_single,p_winnings,p_loss)
    on conflict (play_id) do nothing;
  if not found then
    select * into strict old from private.chinchiro_results_v1 where play_id=p_play_id;
    return (old.player_name,old.wins,old.losses,old.draws,old.streak,old.single_win,old.winnings,old.loss_money)
      = (clean_name,p_wins,p_losses,p_draws,p_streak,p_single,p_winnings,p_loss);
  end if;
  insert into public.players(normalized_name,display_name) values(clean_name,clean_name)
    on conflict (normalized_name) do nothing;
  insert into public.game_scores as g(normalized_name,game_slug,display_name,first_score,first_score_at,
    best_score,best_score_at,play_count)
    values (clean_name,slug,clean_name,net,now(),net,now(),1)
    on conflict (normalized_name,game_slug) do update set
      play_count=g.play_count+1, updated_at=now(), best_score=greatest(g.best_score,excluded.best_score),
      best_score_at=case when excluded.best_score>g.best_score then now() else g.best_score_at end;
  return true;
end;
$$;

create function public.chinchiro_finish_v1(p_play_id uuid,p_name text,p_wins integer,p_losses integer,
  p_draws integer,p_streak integer,p_single bigint,p_winnings bigint,p_loss bigint)
returns boolean language sql security invoker set search_path='' begin atomic
  select lab_ranking_private.chinchiro_finish_v1(p_play_id,p_name,p_wins,p_losses,p_draws,p_streak,p_single,p_winnings,p_loss);
end;

create function lab_ranking_private.chinchiro_board_v1(p_metric text,p_offset integer,p_limit integer)
returns table(rank_no bigint, display_name text, wins bigint, losses bigint, draws bigint,
  streak integer, single_win bigint, winnings bigint, loss_money bigint, settlement bigint)
language sql stable security definer set search_path='' as $$
  with totals as (
    select r.player_name, sum(r.wins) w, sum(r.losses) l, sum(r.draws) d,
      max(r.streak) streak, max(r.single_win) single_win, max(r.winnings) winnings,
      min(r.loss_money) loss_money, max(r.winnings+r.loss_money) settlement
    from private.chinchiro_results_v1 r join public.game_scores g on g.normalized_name=r.player_name
      and g.game_slug='otoshidama_chinchiro' and g.ranking_status='normal'
    where p_metric in ('rounds','streak','single','winnings','loss','net')
      and p_offset>=0 and p_limit between 1 and 501 group by r.player_name
  ), ranked as (
    select rank() over(order by case p_metric when 'rounds' then w+l+d when 'streak' then streak
      when 'single' then single_win when 'winnings' then winnings when 'loss' then -loss_money
      when 'net' then settlement end desc) as place, totals.* from totals
  )
  select place, player_name, w, l, d, ranked.streak, ranked.single_win, ranked.winnings, ranked.loss_money, ranked.settlement
    from ranked order by place, player_name collate "C"
    offset greatest(p_offset,0) limit least(greatest(p_limit,1),501);
$$;
create function public.chinchiro_board_v1(p_metric text,p_offset integer,p_limit integer)
returns table(rank_no bigint,display_name text,wins bigint,losses bigint,draws bigint,streak integer,
  single_win bigint,winnings bigint,loss_money bigint,settlement bigint)
language sql stable security invoker set search_path='' begin atomic
  select * from lab_ranking_private.chinchiro_board_v1(p_metric,p_offset,p_limit);
end;
revoke all on function public.chinchiro_finish_v1(uuid,text,integer,integer,integer,integer,bigint,bigint,bigint),
  lab_ranking_private.chinchiro_finish_v1(uuid,text,integer,integer,integer,integer,bigint,bigint,bigint),
  public.chinchiro_board_v1(text,integer,integer), lab_ranking_private.chinchiro_board_v1(text,integer,integer)
  from public,anon,authenticated;
grant execute on function public.chinchiro_finish_v1(uuid,text,integer,integer,integer,integer,bigint,bigint,bigint),
  lab_ranking_private.chinchiro_finish_v1(uuid,text,integer,integer,integer,integer,bigint,bigint,bigint),
  public.chinchiro_board_v1(text,integer,integer),lab_ranking_private.chinchiro_board_v1(text,integer,integer) to anon;
notify pgrst,'reload schema';
commit;
