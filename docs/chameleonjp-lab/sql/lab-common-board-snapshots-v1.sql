begin;
create table if not exists private.lab_common_boards_v1(
  game_slug text primary key, boards jsonb not null, refreshed_at timestamptz not null);
alter table private.lab_common_boards_v1 enable row level security;
revoke all on private.lab_common_boards_v1 from public,anon,authenticated;
create or replace function private.refresh_lab_common_boards_v1() returns integer language plpgsql security definer set search_path='' as $fn$
declare counter integer;
begin
  if not pg_try_advisory_xact_lock(711205220) then return 0; end if;
  with managed as (select game_slug from public.games where is_active and game_slug not in ('chameleol','ikagetto','inubo','junglegym_onigokko','medjedshin_ha_mamotteru','songen_wo_kakeyouka3_online','haken_no_santaclaus','liquid_reversi','rotation_reversi')),
  tabs as (select g.game_slug,k.tab,rows.board from managed g cross join (values ('first'),('best'),('plays')) k(tab)
    cross join lateral (select coalesce(jsonb_agg(to_jsonb(s)-'ordinality' order by s.ordinality) filter(where s.ordinality<=100),'[]'::jsonb) as items,
      count(*)>100 as more from lab_ranking_private.board_page(g.game_slug,k.tab,0,101) with ordinality s) as raw
    cross join lateral (select jsonb_build_object('rows',raw.items,'more',raw.more) as board) as rows)
  insert into private.lab_common_boards_v1
    select game_slug,jsonb_object_agg(tab,board),now() from tabs group by game_slug
    on conflict(game_slug) do update set boards=excluded.boards,refreshed_at=excluded.refreshed_at;
  get diagnostics counter=row_count;
  return counter;
end $fn$;
revoke all on function private.refresh_lab_common_boards_v1() from public,anon,authenticated;
create or replace function public.lab_common_board_exports_v1() returns jsonb language sql stable security definer set search_path='' as $fn$
  select coalesce(jsonb_object_agg(b.game_slug,jsonb_build_object('generated_at',b.refreshed_at,'tabs',b.boards)),'{}'::jsonb)
  from private.lab_common_boards_v1 b join public.games g using(game_slug) where g.is_active
$fn$;
revoke all on function public.lab_common_board_exports_v1() from public;
grant execute on function public.lab_common_board_exports_v1() to anon,authenticated;
create or replace function public.lab_common_score_revision_v1(p_game_slug text) returns timestamptz
language sql stable security definer set search_path='' as $$
  select max(greatest(s.updated_at,s.best_score_at,s.first_score_at,s.ranking_status_updated_at))
  from public.game_scores s join public.games g using(game_slug)
  where g.is_active and g.game_slug=p_game_slug and exists
    (select from private.lab_common_boards_v1 b where b.game_slug=g.game_slug);
$$;
revoke all on function public.lab_common_score_revision_v1(text) from public;
grant execute on function public.lab_common_score_revision_v1(text) to anon,authenticated;
select cron.schedule('lab-common-top100-hourly-v1','1 * * * *','select private.refresh_lab_common_boards_v1()');
commit;
