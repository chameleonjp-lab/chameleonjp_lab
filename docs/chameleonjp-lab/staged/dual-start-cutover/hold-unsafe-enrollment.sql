-- Staged owner-only guard. Do not apply until deployment review.
-- No mutations to data, old anonymous receipts, or application roles.
begin;


do $guard$ begin
  if not exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('private.enable_lab_counted_starts_v1(text)')
      and pg_catalog.md5(p.prosrc) in ('fb01fb09ad63411dabd2a65f25a83eda', 'da0eec6fc993b8dce7081f32da2160e6', 'f58b2b3374734ee3131f528e861f1433')
      and p.proowner = (select oid from pg_catalog.pg_roles where rolname=current_user)
  ) then raise exception 'Unknown definition or owner for private.enable_lab_counted_starts_v1(text)'; end if;
  if not exists (
    select 1 from pg_catalog.pg_proc p
    where p.oid = pg_catalog.to_regprocedure('private.set_lab_play_batch_v1(text,boolean)')
      and pg_catalog.md5(p.prosrc) in ('927d10998e8917f1765da04cd29b0a0e', 'ed406b33c25c8a7ac03670bfdfc10e9e', 'd4f15557de141c8c9cb3d46d0c7ed6de')
      and p.proowner = (select oid from pg_catalog.pg_roles where rolname=current_user)
  ) then raise exception 'Unknown definition or owner for private.set_lab_play_batch_v1(text,boolean)'; end if;
end $guard$;


create or replace function private.enable_lab_counted_starts_v1(p_game_slug text)
returns boolean
language plpgsql
set search_path = ''
as $function$
begin
  if p_game_slug in ('iroate', 'ironarabe', 'paripari') then return false; end if;
  insert into private.lab_counted_start_modes_v1(game_slug, legacy_play_count)
    select g.game_slug, s.total_play_count
    from public.games g
    cross join lateral public.get_game_play_stats(g.game_slug) s
    where g.game_slug = p_game_slug and g.is_active is true
      and g.game_slug not in ('chameleol', 'inubo', 'ikagetto', 'junglegym_onigokko',
        'medjedshin_ha_mamotteru', 'songen_wo_kakeyouka3_online',
        'faitofuraito_normal', 'faitofuraito_easy', 'takkeu')
    on conflict (game_slug) do nothing;
  return exists (select 1 from private.lab_counted_start_modes_v1
                 where game_slug = p_game_slug);
end;
$function$;

create or replace function private.set_lab_play_batch_v1(p_game_slug text, p_accepting boolean)
returns boolean
language plpgsql security invoker set search_path = ''
set lock_timeout = '100ms'
as $control$
begin
  if p_game_slug is null or p_accepting is null or
     not pg_try_advisory_xact_lock(hashtextextended('lab-play-batch-v1:' || p_game_slug, 0)) then return false; end if;
  if not p_accepting then
    update private.lab_play_batch_modes_v1 set accepting=false where game_slug=p_game_slug;
    return found;
  end if;
  if p_game_slug in ('iroate', 'ironarabe', 'paripari') then return false; end if;
  insert into private.lab_play_batch_modes_v1(game_slug, accepting)
  select m.game_slug, true from private.lab_counted_start_modes_v1 m
  join public.games g on g.game_slug=m.game_slug
  where m.game_slug=p_game_slug and g.is_active is true
  on conflict (game_slug) do update set accepting=true;
  return found;
end
$control$;

commit;
