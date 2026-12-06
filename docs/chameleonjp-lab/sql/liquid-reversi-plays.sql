-- One game counter for CPU, local multiplayer and online matches.
begin;
lock table public.games in share row exclusive mode;
insert into public.games
  (game_slug, title, game_url, description, share_text, display_order, release_date,
   submission_mode, score_unit, score_min, score_max, is_active)
values
  ('liquid_reversi', 'リキッドリバーシ', 'https://chameleonjp-lab.github.io/liquid_reversi/',
   '黒と白のインクを置き、盤面全体のインク量を競う対戦ゲーム。', 'リキッドリバーシ',
   75, date '2026-12-05', 'verified', '回', 0, 0, true)
on conflict (game_slug) do nothing;

do $game$
begin
  if not exists (select from public.games where game_slug = 'liquid_reversi'
                 and game_url = 'https://chameleonjp-lab.github.io/liquid_reversi/'
                 and display_order = 75 and is_active and submission_mode = 'verified')
     or exists (select from public.games where display_order = 75 and game_slug <> 'liquid_reversi')
  then raise exception 'Liquid Reversi catalog entry or display order does not match'; end if;
  if not private.enable_lab_counted_starts_v1('liquid_reversi') then
    raise exception 'Liquid Reversi play counter could not be enabled';
  end if;
end;
$game$;
commit;
