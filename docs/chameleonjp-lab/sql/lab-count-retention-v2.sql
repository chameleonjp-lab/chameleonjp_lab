-- Allow only the reviewed count-only modes. Preserve the original spinner pilot.
insert into private.lab_play_batch_modes_v1 (game_slug,first_play_day,accepting)
select m.game_slug, case when m.game_slug in ('santa_-flyingdisc','korenanda') then date '2026-12-26' else date '2026-12-23' end, true
from private.lab_counted_start_modes_v1 m join public.games g using(game_slug)
where g.is_active and m.game_slug in ('kubitori_hyakushou','usagi_no_hoshihiroi','irregular','santa_-flyingdisc','korenanda','inu_to_amayadori',
        'porch_pirate','liquid_reversi','rotation_reversi')
on conflict (game_slug) do nothing
returning game_slug;
-- Only completed, successful job history. Failures and active jobs remain available.
select cron.schedule('lab-usage-retention-v2','37 19 * * *',$job$
  select private.lab_compact_starts_v2();
  delete from cron.job_run_details
  where status='succeeded' and end_time<now()-interval '7 days'
    and jobid in (select jobid from cron.job where jobname in (
      'slime-trial-anonymous-retention-v1','kamereoru-ta-process-every-minute',
      'kamereoru-ta-retention-daily','lab-public-stats-hourly-v1',
      'lab-common-top100-hourly-v1','lab-usage-retention-v2'));
$job$);
