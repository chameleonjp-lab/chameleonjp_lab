begin;
-- Validate the initial refresh before switching the existing home-page RPC.
do $$
begin
  if not exists (select from private.lab_public_stats_snapshot_v1
    where singleton and jsonb_typeof(document->'summary')='object' and refreshed_at>now()-interval '2 hours') then
    raise exception 'Initial public statistics refresh required';
  end if;
end
$$;
create or replace function public.lab_play_summary_v1()
returns table(ranked_players bigint,total_plays bigint,today_plays bigint,last_7_plays bigint,last_30_plays bigint)
language sql stable security invoker set search_path='' as $$
  select s.* from jsonb_to_record(public.lab_public_stats_v1()->'measured_summary')
    as s(ranked_players bigint,total_plays bigint,today_plays bigint,last_7_plays bigint,last_30_plays bigint);
$$;
select cron.schedule('lab-public-stats-hourly-v1','0 * * * *','select private.refresh_lab_public_stats_v1()');
commit;
