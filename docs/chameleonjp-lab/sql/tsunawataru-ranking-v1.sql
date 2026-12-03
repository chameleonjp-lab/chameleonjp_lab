-- Direct-link ranking. The game's existing is_active flag still controls the Lab catalog.
begin;

insert into private.lab_counted_start_modes_v1(game_slug, legacy_play_count)
select g.game_slug, stats.total_play_count
from public.games g cross join lateral public.get_game_play_stats(g.game_slug) stats
where g.game_slug = 'tsunawataru' and g.submission_mode = 'verified'
  and g.game_url = 'https://chameleonjp-lab.github.io/tsunawataru/'
on conflict (game_slug) do nothing;

do $$
begin
  if not exists (select 1 from private.lab_counted_start_modes_v1 where game_slug = 'tsunawataru') then
    raise exception 'Register the verified Tsunawataru game before enabling its rankings';
  end if;
end;
$$;

create table private.tsunawataru_named_runs_v1 (
  play_id uuid primary key references private.lab_counted_starts_v1(play_id),
  player_id uuid not null,
  display_name text not null check (length(display_name) between 1 and 20),
  started_at timestamptz not null default clock_timestamp(),
  distance_cm integer check (distance_cm between 0 and 100000000),
  finished_at timestamptz
);
create index tsunawataru_player_starts on private.tsunawataru_named_runs_v1(player_id, started_at, play_id);
alter table private.tsunawataru_named_runs_v1 enable row level security;
revoke all on private.tsunawataru_named_runs_v1 from public, anon, authenticated;

create function lab_ranking_private.tsunawataru_start_v1(
  p_play_id uuid, p_player_id uuid, p_name text, p_version text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  existing_game text;
  named private.tsunawataru_named_runs_v1%rowtype;
begin
  if p_version is distinct from 'rope-1' or p_play_id is null or substr(p_play_id::text, 15, 1) <> '4'
    or (p_player_id is null) <> (p_name is null)
    or (p_name is not null and (length(p_name) not between 1 and 20 or p_name <> btrim(p_name)
        or p_name ~ '[[:cntrl:]]' or p_name !~ '[^[:space:]]')) then return false; end if;

  perform 1 from private.lab_counted_start_modes_v1 where game_slug = 'tsunawataru' for update;
  if not found then return false; end if;
  select game_slug into existing_game from private.lab_counted_starts_v1 where play_id = p_play_id;
  if found then
    select * into named from private.tsunawataru_named_runs_v1 where play_id = p_play_id;
    return existing_game = 'tsunawataru' and named.player_id is not distinct from p_player_id
      and named.display_name is not distinct from p_name;
  end if;
  if (select count(*) from private.lab_counted_starts_v1 where game_slug = 'tsunawataru'
      and started_at >= now() - interval '1 minute') >= 120 then return false; end if;
  insert into private.lab_counted_starts_v1(play_id, game_slug) values (p_play_id, 'tsunawataru')
    on conflict (play_id) do nothing;
  if not found then return false; end if;
  if p_player_id is not null then
    insert into private.tsunawataru_named_runs_v1(play_id, player_id, display_name)
    values (p_play_id, p_player_id, p_name);
  end if;
  return true;
end;
$$;

create function lab_ranking_private.tsunawataru_finish_v1(
  p_play_id uuid, p_player_id uuid, p_distance_cm integer, p_version text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  run private.tsunawataru_named_runs_v1%rowtype;
begin
  if p_version is distinct from 'rope-1' or p_distance_cm is null
    or p_distance_cm not between 0 and 100000000 then return false; end if;
  select * into run from private.tsunawataru_named_runs_v1
    where play_id = p_play_id and player_id = p_player_id for update;
  if not found then return false; end if;
  if run.distance_cm is not null then return run.distance_cm = p_distance_cm; end if;
  -- Maximum forward speed is 145 cm/s. Allow for start-request transit time.
  if p_distance_cm > 145 * (5 + extract(epoch from clock_timestamp() - run.started_at)) then return false; end if;
  update private.tsunawataru_named_runs_v1 set distance_cm = p_distance_cm, finished_at = clock_timestamp()
    where play_id = p_play_id;
  return true;
end;
$$;

create function public.tsunawataru_start_v1(p_play_id uuid, p_player_id uuid, p_name text, p_version text)
returns boolean language sql security invoker set search_path = ''
begin atomic
  select lab_ranking_private.tsunawataru_start_v1(p_play_id, p_player_id, p_name, p_version);
end;
create function public.tsunawataru_finish_v1(p_play_id uuid, p_player_id uuid, p_distance_cm integer, p_version text)
returns boolean language sql security invoker set search_path = ''
begin atomic
  select lab_ranking_private.tsunawataru_finish_v1(p_play_id, p_player_id, p_distance_cm, p_version);
end;
revoke all on function lab_ranking_private.tsunawataru_start_v1(uuid,uuid,text,text),
  lab_ranking_private.tsunawataru_finish_v1(uuid,uuid,integer,text),
  public.tsunawataru_start_v1(uuid,uuid,text,text), public.tsunawataru_finish_v1(uuid,uuid,integer,text)
  from public, anon, authenticated;
grant execute on function lab_ranking_private.tsunawataru_start_v1(uuid,uuid,text,text),
  lab_ranking_private.tsunawataru_finish_v1(uuid,uuid,integer,text),
  public.tsunawataru_start_v1(uuid,uuid,text,text), public.tsunawataru_finish_v1(uuid,uuid,integer,text) to anon;

-- Keep the other game readers and their publication rules intact.
create or replace function private.get_game_player_counts_v1(p_game_slug text)
returns table (
  normalized_name text,
  display_name text,
  play_count integer,
  first_score integer,
  best_score integer,
  updated_at timestamp with time zone
)
language sql
stable
security invoker
set search_path = ''
as $function$
  with session_counts as (
    select
      s.normalized_name,
      max(s.display_name) as display_name,
      count(*)::integer as play_count,
      max(s.updated_at) as updated_at
    from private.game_play_sessions as s
    where s.game_slug = pg_catalog.lower(pg_catalog.btrim(coalesce(p_game_slug, '')))
    group by s.normalized_name
  ),
  score_counts as (
    select
      gs.normalized_name, gs.display_name, gs.play_count,
      gs.first_score, gs.best_score, gs.updated_at, gs.ranking_status
    from public.game_scores as gs
    where gs.game_slug = pg_catalog.lower(pg_catalog.btrim(coalesce(p_game_slug, '')))
    union all
    select ej.normalized_name, ej.display_name, ej.play_count,
      ej.first_score, ej.best_score, ej.updated_at, ej.ranking_status
    from private.elevator_jump_bests_v1 ej
    where ej.game_slug = pg_catalog.lower(pg_catalog.btrim(coalesce(p_game_slug, '')))
    union all
    select 'tw-' || pg_catalog.md5(r.player_id::text),
      (array_agg(r.display_name order by r.started_at desc, r.play_id desc))[1],
      count(*)::integer,
      (array_agg(r.distance_cm order by r.started_at, r.play_id) filter (where r.distance_cm is not null))[1],
      max(r.distance_cm), max(coalesce(r.finished_at, r.started_at)), 'normal'
    from private.tsunawataru_named_runs_v1 r
    where pg_catalog.lower(pg_catalog.btrim(p_game_slug)) = 'tsunawataru'
    group by r.player_id
  )
  select
    coalesce(gs.normalized_name, sc.normalized_name) as normalized_name,
    coalesce(gs.display_name, sc.display_name) as display_name,
    greatest(coalesce(gs.play_count, 0), coalesce(sc.play_count, 0))::integer as play_count,
    gs.first_score,
    gs.best_score,
    greatest(gs.updated_at, sc.updated_at) as updated_at
  from score_counts as gs
  full join session_counts as sc on sc.normalized_name = gs.normalized_name
  where coalesce(gs.ranking_status, 'normal') = 'normal';
$function$;

create or replace function lab_ranking_private.board_page(
  p_game_slug text, p_tab text, p_offset integer, p_limit integer
)
returns table (
  rank_no bigint, display_name text, first_score integer,
  best_score integer, play_count integer
)
language sql
stable
security definer
set search_path = ''
as $function$
  with game as (
    select g.game_slug, coalesce(g.score_order, 'desc') as score_order
    from public.games as g
    where g.game_slug = pg_catalog.lower(pg_catalog.btrim(p_game_slug))
      and (g.is_active or g.game_slug = 'tsunawataru')
      and p_tab in ('first', 'best', 'plays')
      and p_offset >= 0
      and p_limit between 1 and 501
  ), entries as (
    select pc.*, game.score_order,
      case p_tab
        when 'first' then pc.first_score
        when 'best' then pc.best_score
        else pc.play_count
      end as standing
    from game
    cross join lateral private.get_game_player_counts_v1(game.game_slug) as pc
    where p_tab = 'plays' or pc.first_score is not null
  ), ranked as (
    select entries.*, pg_catalog.rank() over (
      order by
        (case when p_tab <> 'plays' and score_order = 'asc' then standing end) asc nulls last,
        (case when p_tab = 'plays' or score_order <> 'asc' then standing end) desc nulls last
    ) as place
    from entries
  )
  select r.place, r.display_name, r.first_score, r.best_score, r.play_count
  from ranked as r
  order by r.place, r.updated_at, r.display_name, r.normalized_name
  offset greatest(p_offset, 0)
  limit least(greatest(p_limit, 1), 501)
$function$;

notify pgrst, 'reload schema';
commit;
