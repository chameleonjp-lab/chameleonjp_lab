begin;
insert into public.games(game_slug,title,game_url,description,share_text,score_unit,release_date,display_order,submission_mode,score_min,score_max)
values('rotation_reversi','回転リバーシ','https://chameleonjp-lab.github.io/rotation_reversi/','コマが同心円のリングに沿って回転するリバーシ。6×6・8×8・10×10の盤面で、CPU・2人・オンライン対戦を楽しめます。','回転リバーシ','回','2026-12-10',76,'verified',0,0) on conflict(game_slug) do nothing;
insert into private.lab_counted_start_modes_v1(game_slug,legacy_play_count) values('rotation_reversi',0) on conflict(game_slug) do nothing;
commit;
