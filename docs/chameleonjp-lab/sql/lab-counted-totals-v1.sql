-- Lifetime totals survive verified archival of old detailed start receipts.
-- Run as the project administrator. No browser has write access to these tables.
begin;
set local lock_timeout = '3s';
lock table private.lab_counted_starts_v1 in share row exclusive mode;

create table if not exists private.lab_counted_start_totals_v1 (
  game_slug text primary key,
  accepted_count bigint not null check (accepted_count >= 0),
  updated_at timestamptz not null default now()
);
alter table private.lab_counted_start_totals_v1 enable row level security;
revoke all on private.lab_counted_start_totals_v1 from public, anon, authenticated;

create table if not exists private.lab_counted_start_days_v1 (
  game_slug text not null,
  local_day date not null,
  accepted_count bigint not null check (accepted_count >= 0),
  primary key (game_slug, local_day)
);
alter table private.lab_counted_start_days_v1 enable row level security;
revoke all on private.lab_counted_start_days_v1 from public, anon, authenticated;

insert into private.lab_counted_start_totals_v1 (game_slug, accepted_count)
select game_slug, count(*) from private.lab_counted_starts_v1 group by game_slug
on conflict (game_slug) do nothing;
insert into private.lab_counted_start_days_v1 (game_slug, local_day, accepted_count)
select game_slug, (started_at at time zone 'Asia/Tokyo')::date, count(*)
from private.lab_counted_starts_v1 group by 1,2
on conflict (game_slug, local_day) do nothing;

create or replace function private.accumulate_lab_start_v1()
returns trigger language plpgsql security definer set search_path = '' as $function$
begin
  insert into private.lab_counted_start_totals_v1 (game_slug, accepted_count)
  values (new.game_slug, 1)
  on conflict (game_slug) do update
    set accepted_count = private.lab_counted_start_totals_v1.accepted_count + 1,
        updated_at = now();
  insert into private.lab_counted_start_days_v1 (game_slug, local_day, accepted_count)
  values (new.game_slug, (new.started_at at time zone 'Asia/Tokyo')::date, 1)
  on conflict (game_slug, local_day) do update
    set accepted_count = private.lab_counted_start_days_v1.accepted_count + 1;
  return new;
end
$function$;
revoke all on function private.accumulate_lab_start_v1() from public, anon, authenticated;
create or replace trigger lab_accumulate_start_v1 after insert on private.lab_counted_starts_v1
for each row execute function private.accumulate_lab_start_v1();

create or replace function public.get_game_play_stats(p_game_slug text)
returns table(total_play_count bigint, player_count bigint)
language sql stable security definer set search_path = '' as $function$
  with game as (
    select pg_catalog.lower(pg_catalog.btrim(coalesce(p_game_slug, ''))) as slug
  ), named as (
    select coalesce(sum(pc.play_count), 0)::bigint as total, count(*)::bigint as players
    from private.get_game_player_counts_v1(p_game_slug) as pc
  )
  select coalesce(
    (select m.legacy_play_count + coalesce(c.accepted_count, 0)
     from private.lab_counted_start_modes_v1 m
     left join private.lab_counted_start_totals_v1 c using (game_slug)
     where m.game_slug = game.slug),
    named.total + case game.slug
      when 'takkeu' then (select count(*) from private.takkeu_guest_plays_v1)
      when 'iroate' then (select count(*) from private.iroate_guest_plays_v1)
      when 'ironarabe' then (select count(*) from private.ironarabe_guest_plays_v1)
      else 0::bigint end), named.players
  from game cross join named;
$function$;

create table if not exists private.lab_reported_play_baselines_v1 (
  game_slug text primary key,
  quantity bigint not null check (quantity >= 0),
  meaning text not null check (meaning in ('reported_total', 'unmeasured_addition')),
  reported_on date not null,
  source text not null,
  created_at timestamptz not null default now()
);
alter table private.lab_reported_play_baselines_v1 enable row level security;
revoke all on private.lab_reported_play_baselines_v1 from public, anon, authenticated;
insert into private.lab_reported_play_baselines_v1 (game_slug, quantity, meaning, reported_on, source)
values ('rotation_reversi', 65000, 'reported_total', '2026-12-12', 'owner report'),
       ('liquid_reversi', 580000, 'unmeasured_addition', '2026-12-12', 'owner report')
on conflict (game_slug) do nothing;

-- The deployed legacy page adds the owner reports after reading measured totals.
-- The new snapshot adds them once at publication time.
commit;
