-- Run after the game's catalog and wave-score migrations. The listing and
-- the counter become active together. Reapplying preserves all recorded plays.
BEGIN;
LOCK TABLE public.games IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.games WHERE display_order = 69 AND game_slug <> 'mojisu_mahou'
  ) THEN
    RAISE EXCEPTION 'Mojisu Mahou display order 69 is already in use';
  END IF;

  UPDATE public.games
  SET is_active = true, description = '冒険ごとに詠唱を選び、その魔法で塔の10ウェーブを生き抜く。'
  WHERE game_slug = 'mojisu_mahou' AND display_order = 69
    AND game_url = 'https://chameleonjp-lab.github.io/mojisu_mahou/'
    AND submission_mode = 'shared' AND top_ranking_type = 'best'
    AND score_order = 'desc' AND score_min = 0 AND score_max = 16700
    AND score_scale = 1 AND score_decimals = 0;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mojisu Mahou catalog does not match the published ranking manifest';
  END IF;
  IF NOT private.enable_lab_counted_starts_v1('mojisu_mahou') THEN
    RAISE EXCEPTION 'Mojisu Mahou start counting could not be enabled';
  END IF;
END;
$$;
COMMIT;
