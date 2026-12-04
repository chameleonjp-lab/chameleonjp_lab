-- Publish the existing Santa listing without touching its runs or standings.
update public.games
set is_active = true, display_order = 73, release_date = date '2026-12-05'
where game_slug = 'haken_no_santaclaus'
  and game_url = 'https://chameleonjp-lab.github.io/haken_no_santaclaus/';
