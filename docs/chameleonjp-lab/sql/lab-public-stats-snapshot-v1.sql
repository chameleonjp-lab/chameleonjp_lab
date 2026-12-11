-- A single, public, precomputed document for the directory and static publisher.
begin;
create table if not exists private.lab_public_stats_snapshot_v1 (
  singleton boolean primary key default true check (singleton),
  document jsonb not null,
  refreshed_at timestamptz not null
);
alter table private.lab_public_stats_snapshot_v1 enable row level security;
revoke all on private.lab_public_stats_snapshot_v1 from public, anon, authenticated;

create or replace function private.refresh_lab_public_stats_v1()
returns timestamptz language plpgsql security definer set search_path = '' as $function$
declare
  g record;
  stats jsonb := '{}'::jsonb;
  item jsonb;
  summary jsonb;
  measured_summary jsonb;
  liquid_addition bigint;
  monthly jsonb;
  catalog jsonb;
  result jsonb;
  captured timestamptz := now();
  manual_rotation bigint;
begin
  if not pg_catalog.pg_try_advisory_xact_lock(711205219) then return null; end if;
  for g in select game_slug from public.games where is_active loop
    case g.game_slug
      when 'chameleol' then
        select private.kamereoru_stats() into item;
        item := jsonb_build_object('total_play_count', (item->>'totalPlays')::bigint,
          'player_count', (item->>'clearerCount')::bigint,
          'clearer_count', (item->>'clearerCount')::bigint);
      when 'ikagetto' then select to_jsonb(s) into item from public.ikagetto_stats_v1() s;
      when 'inubo' then select to_jsonb(s) into item from public.get_inubo_play_stats_v1() s;
      when 'junglegym_onigokko' then select to_jsonb(s) into item from public.junglegym_stats_v1() s;
      when 'medjedshin_ha_mamotteru' then select to_jsonb(s) into item from public.medjed_stats_v1() s;
      when 'songen_wo_kakeyouka3_online' then select to_jsonb(s) into item from public.songen3_online_stats_v1() s;
      when 'haken_no_santaclaus' then select to_jsonb(s) into item from public.santa_play_stats_v1() s;
      else
        if g.game_slug in ('faitofuraito_normal', 'faitofuraito_easy') then
          select to_jsonb(s) into item from public.get_faitofuraito_play_stats_v1(g.game_slug) s;
        else
          select to_jsonb(s) into item from public.get_game_play_stats(g.game_slug) s;
        end if;
    end case;
    if jsonb_typeof(item->'total_play_count') is distinct from 'number'
      or jsonb_typeof(item->'player_count') is distinct from 'number'
      or (item->>'total_play_count') !~ '^[0-9]+$'
      or (item->>'player_count') !~ '^[0-9]+$' then
      raise exception 'Invalid statistics for %; previous snapshot retained', g.game_slug;
    end if;
    stats := stats || jsonb_build_object(g.game_slug, jsonb_build_object(
      'total_play_count', item->'total_play_count', 'player_count', item->'player_count'));
  end loop;
  select quantity into strict liquid_addition from private.lab_reported_play_baselines_v1
  where game_slug='liquid_reversi' and meaning='unmeasured_addition';
  if stats ? 'liquid_reversi' then
    stats := jsonb_set(stats, '{liquid_reversi,total_play_count}',
      to_jsonb((stats#>>'{liquid_reversi,total_play_count}')::bigint + liquid_addition));
  else liquid_addition := 0;
  end if;
  select quantity into manual_rotation from private.lab_reported_play_baselines_v1
  where game_slug = 'rotation_reversi' and meaning = 'reported_total';
  if manual_rotation is not null then
    stats := stats || jsonb_build_object('rotation_reversi', jsonb_build_object(
      'total_play_count', manual_rotation + coalesce((stats#>>'{rotation_reversi,total_play_count}')::bigint,0),
      'player_count', 0));
  end if;
  select to_jsonb(s) into summary from lab_ranking_private.play_summary_v1() s;
  measured_summary := summary;
  summary := jsonb_set(summary, '{total_plays}',
    to_jsonb((summary->>'total_plays')::bigint + coalesce(manual_rotation, 0) + liquid_addition));
  select coalesce(jsonb_agg(to_jsonb(m) order by m.game_slug), '[]'::jsonb)
  into monthly from public.lab_monthly_game_plays_v1() m;
  select coalesce(jsonb_agg(jsonb_build_object(
    'game_slug', game_slug, 'title', title, 'game_url', game_url,
    'description', description, 'share_text', share_text,
    'is_active', is_active, 'release_date', release_date, 'display_order', display_order
  ) order by display_order, game_slug), '[]'::jsonb)
  into catalog from public.games where is_active;
  result := jsonb_build_object('schema_version', 1, 'generated_at', captured,
    'local_date', (captured at time zone 'Asia/Tokyo')::date,
    'stats', stats, 'summary', summary, 'measured_summary', measured_summary, 'monthly', monthly, 'games', catalog);
  insert into private.lab_public_stats_snapshot_v1 values (true, result, captured)
  on conflict (singleton) do update set document = excluded.document, refreshed_at = excluded.refreshed_at;
  return captured;
end
$function$;
revoke all on function private.refresh_lab_public_stats_v1() from public, anon, authenticated;

create or replace function public.lab_public_stats_v1()
returns jsonb language sql stable security definer set search_path = '' as $function$
  select document from private.lab_public_stats_snapshot_v1 where singleton;
$function$;
revoke all on function public.lab_public_stats_v1() from public;
grant execute on function public.lab_public_stats_v1() to anon, authenticated;
commit;
