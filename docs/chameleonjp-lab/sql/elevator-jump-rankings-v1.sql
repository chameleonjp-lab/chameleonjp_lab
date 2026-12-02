-- Register just the two ej-6/lift-5 boards. Apply as one migration.
begin;

lock table public.games in share row exclusive mode;
do $$
begin
  if exists (select 1 from public.games where display_order in (70, 71)
    or game_slug in ('elevator_jump_normal_ej6_lift5', 'elevator_jump_hard_ej6_lift5')) then
    raise exception 'Elevator Jump catalog position or identifier is already registered';
  end if;
end;
$$;

insert into public.games (game_slug, title, game_url, description, share_text,
  display_order, is_active, release_date, submission_mode, top_ranking_type,
  score_order, score_unit, score_scale, score_decimals, score_label,
  first_score_label, best_score_label, score_min, score_max)
select slug, title, 'https://chameleonjp-lab.github.io/elevator_jump/',
  '落下するかごの中。跳べるのは、一度だけ。', 'エレベータージャンプ',
  position, true, date '2026-12-01', 'verified', 'best',
  'desc', '点', 1, 0, 'スコア', '初回スコア', '自己ベスト', 0, 6300
from (values
  ('elevator_jump_normal_ej6_lift5', 'エレベータージャンプ（ノーマル）', 70),
  ('elevator_jump_hard_ej6_lift5', 'エレベータージャンプ（ハード）', 71)
) modes(slug, title, position);

do $$
begin
  if not private.enable_lab_counted_starts_v1('elevator_jump_normal_ej6_lift5')
    or not private.enable_lab_counted_starts_v1('elevator_jump_hard_ej6_lift5') then
    raise exception 'Elevator Jump start counting is unavailable';
  end if;
end;
$$;

create table private.elevator_jump_receipts_v1 (
  play_id uuid primary key references private.lab_counted_starts_v1(play_id),
  payload jsonb not null
);
alter table private.elevator_jump_receipts_v1 enable row level security;
revoke all on private.elevator_jump_receipts_v1 from public, anon, authenticated;

-- Verified games own their score rows. Only the common reader needs access.
create table private.elevator_jump_bests_v1 (
  game_slug text not null references public.games(game_slug),
  normalized_name text not null, display_name text not null,
  first_score integer not null check (first_score between 0 and 6300),
  best_score integer not null check (best_score between first_score and 6300),
  play_count integer not null check (play_count > 0),
  updated_at timestamptz not null default clock_timestamp(),
  ranking_status text not null default 'normal',
  primary key (game_slug, normalized_name)
);
alter table private.elevator_jump_bests_v1 enable row level security;
revoke all on private.elevator_jump_bests_v1 from public, anon, authenticated;

create or replace function lab_ranking_private.elevator_jump_finish_v1(
  p_play_id uuid, p_display_name text, p_game_slug text, p_client_version text,
  p_score integer, p_cleared_stages integer, p_result_type text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  request jsonb;
  saved jsonb;
  player_name text;
begin
  if p_game_slug is null or p_game_slug not in ('elevator_jump_normal_ej6_lift5', 'elevator_jump_hard_ej6_lift5')
    or p_client_version is distinct from 'ej-6/lift-5'
    or p_display_name is null or length(p_display_name) not between 1 and 20
    or p_display_name <> btrim(p_display_name) or nullif(public.normalize_player_name(p_display_name), '') is null
    or p_cleared_stages is null or p_cleared_stages not between 0 and 9
    or p_result_type is null or p_result_type not in ('clear', 'game_over', 'retire')
    or (p_result_type = 'clear') <> (p_cleared_stages = 9)
    or p_score is null or p_score not between 0 and greatest(0,
      700 * p_cleared_stages - case when p_result_type = 'game_over' then 900 else 0 end)
  then
    return jsonb_build_object('accepted', false);
  end if;

  -- Lock the start so concurrent retries of the same run see the same receipt.
  perform 1 from private.lab_counted_starts_v1 s
    join public.games g on g.game_slug = s.game_slug and g.is_active
    where s.play_id = p_play_id and s.game_slug = p_game_slug for update of s for share of g;
  if not found then return jsonb_build_object('accepted', false); end if;
  request := jsonb_build_array(p_game_slug, p_client_version, p_display_name, p_score, p_cleared_stages, p_result_type);
  select r.payload into saved from private.elevator_jump_receipts_v1 r where r.play_id = p_play_id;
  if found then
    if saved <> request then raise exception 'play result already recorded' using errcode = 'PT409'; end if;
  else
    player_name := public.normalize_player_name(p_display_name);
    insert into private.elevator_jump_bests_v1 as best
      (game_slug, normalized_name, display_name, first_score, best_score, play_count)
      values (p_game_slug, player_name, p_display_name, p_score, p_score, 1)
      on conflict (game_slug, normalized_name) do update set
        display_name = excluded.display_name,
        best_score = greatest(best.best_score, excluded.best_score),
        play_count = best.play_count + 1, updated_at = clock_timestamp();
    insert into private.elevator_jump_receipts_v1 values (p_play_id, request);
  end if;
  return jsonb_build_object('accepted', true, 'play_id', p_play_id);
end;
$$;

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

create function public.elevator_jump_finish_v1(
  p_play_id uuid, p_display_name text, p_game_slug text, p_client_version text,
  p_score integer, p_cleared_stages integer, p_result_type text
) returns jsonb language sql security invoker set search_path = ''
begin atomic
  select lab_ranking_private.elevator_jump_finish_v1(p_play_id, p_display_name, p_game_slug,
    p_client_version, p_score, p_cleared_stages, p_result_type);
end;

revoke all on function lab_ranking_private.elevator_jump_finish_v1(uuid,text,text,text,integer,integer,text),
  public.elevator_jump_finish_v1(uuid,text,text,text,integer,integer,text) from public, anon, authenticated;
grant execute on function lab_ranking_private.elevator_jump_finish_v1(uuid,text,text,text,integer,integer,text),
  public.elevator_jump_finish_v1(uuid,text,text,text,integer,integer,text) to anon;

notify pgrst, 'reload schema';
commit;
