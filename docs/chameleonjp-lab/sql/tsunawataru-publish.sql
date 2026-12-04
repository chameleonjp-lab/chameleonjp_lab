update public.games
set is_active = true
where game_slug = 'tsunawataru'
  and game_url = 'https://chameleonjp-lab.github.io/tsunawataru/'
  and not is_active;
