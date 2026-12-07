-- Optional reader-only update for the exact dedicated v3 baseline. Do not apply automatically.
begin;
do $guard$
declare h text;
begin
 select md5(prosrc) into h from pg_catalog.pg_proc
 where oid=pg_catalog.to_regprocedure('lab_ranking_private.game_plays_between(timestamptz,timestamptz)');
 if h is null or h not in ('40214c2ef507ea2689161665b22df0c4','01c02c87055aab742523445618ab4143') then
  raise exception 'Lab dated reader source differs from reviewed baseline';
 end if;
 if pg_catalog.to_regclass('private.faitofuraito_batch_start_days_v1') is null
    or pg_catalog.to_regclass('private.takkeu_guest_batch_origin_day') is null then
  raise exception 'Both origin-day tables are required';
 end if;
 if exists(select from private.lab_counted_start_modes_v1 where game_slug in ('takkeu','faitofuraito_normal','faitofuraito_easy'))
    or exists(select from private.lab_play_batch_days_v1 where game_slug in ('takkeu','faitofuraito_normal','faitofuraito_easy')) then
  raise exception 'Each dedicated game must have one dated aggregation owner';
 end if;
end
$guard$;
create or replace function lab_ranking_private.game_plays_between(p_from timestamptz, p_until timestamptz)
returns table (game_slug text, play_count bigint)
language sql stable security invoker set search_path = ''
as $body$
  with santa_mode as (
    select 1 from public.games
    where game_slug='haken_no_santaclaus' and is_active
      and lab_ranking_private.santa_dedicated_reader_active_v1()
  ), modes as (
    select g.game_slug as slug, p_from as lo, p_until as hi, least(p_until, m.enabled_at) as legacy_end
    from public.games g
    left join private.lab_counted_start_modes_v1 m on m.game_slug = g.game_slug
    where g.is_active and g.game_slug <> 'songen_wo_kakeyouka3'
      and (g.game_slug <> 'haken_no_santaclaus' or not exists (select 1 from santa_mode))
  ), dedicated(slug, played_at) as (
    select 'ikagetto', i.started_at from ikagetto_ranking_private.runs i where i.mode = 'fishing'
      and not exists (select from ikagetto_ranking_private.batch_start_days_v1 d where d.run_id=i.run_id)
    union all select 'inubo', started_at from inubo_ranking_private.runs
    union all select 'inubo', g.started_at from inubo_ranking_private.guest_starts g
      where not exists (select from inubo_ranking_private.runs r where r.run_id = g.run_id)
        and not exists (select from inubo_ranking_private.guest_batch_start_days_v1 j where j.run_id=g.run_id)
    union all select 'chameleol', received_at from private.kamereoru_launches
    union all select 'junglegym_onigokko', r.started_at from jungle_gym_ranking.runs r
      where not exists (select 1 from jungle_gym_ranking.batch_start_days_v1 d where d.run_id=r.run_id)
    union all select 'medjedshin_ha_mamotteru', r.started_at from medjed_ranking_private.runs r
      where not exists (select from medjed_ranking_private.batch_days_v1 d where d.run_id=r.id)
    union all select 'songen_wo_kakeyouka3_online', to_timestamp(started_at_ms / 1000.0)
      from songen3_online_ranking.events where kind = 'start'
    union all select game_slug, started_at from private.sabasaba_run_sessions
    union all select game_slug, started_at from private.tomatoku_runs_v1
  ), common_modes as (
    select * from modes where slug not in ('ikagetto','inubo','chameleol','junglegym_onigokko',
      'medjedshin_ha_mamotteru','songen_wo_kakeyouka3_online','sabasaba_normal','sabasaba_endless','tomatoku_competition_v1')
  ), named_sources(slug, player, n) as (
    select m.slug, s.normalized_name, count(*) from common_modes m join private.game_play_sessions s
      on s.game_slug = m.slug and s.started_at >= m.lo and s.started_at < m.legacy_end
      group by 1, 2
    union all
    -- Some older games send only a score. Prefer the start timestamp for linked submissions.
    select m.slug, s.normalized_name, count(*) from common_modes m join public.score_runs s
      on s.game_slug = m.slug and s.created_at >= m.lo
      left join private.game_play_sessions r on r.play_id = s.play_id and r.game_slug = s.game_slug
      where coalesce(r.started_at, s.created_at) >= m.lo and coalesce(r.started_at, s.created_at) < m.legacy_end
    and (m.slug<>'sainome_300_seconds' or not exists (
      select 1 from private.sainome_start_receipts_v2 p where p.score_run_id=s.id
    ))
      group by 1, 2
    union all
    -- Sainome creates its single event at start with a provisional retire result.
    select m.slug, e.normalized_name, count(*) from common_modes m join public.game_play_events e
      on e.game_slug = m.slug and e.created_at >= m.lo and e.created_at < m.legacy_end
      where (e.result_type = 'play' or (m.slug = 'sainome_300_seconds' and e.play_id is not null))
      and (m.slug<>'sainome_300_seconds' or not exists (
        select 1 from private.sainome_start_receipts_v2 p where p.event_id=e.id
      ))
      group by 1, 2
  ), guests(slug, played_at) as (
    select 'iroate', started_at from private.iroate_guest_plays_v1
    union all select 'ironarabe', started_at from private.ironarabe_guest_plays_v1
    union all select 'takkeu', g.started_at
    from private.takkeu_guest_plays_v1 g
    left join private.takkeu_guest_batch_origin_day d using (start_id)
    where d.play_day is null
    union all select f.game_slug, f.started_at
    from private.faitofuraito_guest_plays_v1 f
    left join private.faitofuraito_batch_start_days_v1 d
      on d.start_id=f.start_id and d.play_id=f.play_id and d.game_slug=f.game_slug and not d.named
    where d.play_day is null
  ), dated_guests(slug, play_day) as (
    select 'takkeu', d.play_day from private.takkeu_guest_plays_v1 g
    join private.takkeu_guest_batch_origin_day d using (start_id)
    where d.play_day is not null
    union all select f.game_slug, d.play_day from private.faitofuraito_guest_plays_v1 f
    join private.faitofuraito_batch_start_days_v1 d
      on d.start_id=f.start_id and d.play_id=f.play_id and d.game_slug=f.game_slug and not d.named
    where d.play_day is not null
  ), totals(slug, n) as (
    select m.slug, count(*) from modes m join private.lab_counted_starts_v1 s
      on s.game_slug = m.slug and s.started_at >= greatest(m.lo, m.legacy_end) and s.started_at < m.hi
      where not exists (
        select 1 from private.lab_start_receipt_jst_all_v1 c where c.play_id=s.play_id and c.game_slug=m.slug
      ) group by 1
    union all
    select m.slug, count(*) from modes m
    join private.lab_start_receipt_jst_all_v1 c
      on m.slug=c.game_slug and c.play_day >= (m.lo at time zone 'Asia/Tokyo')::date
      and c.play_day < (m.hi at time zone 'Asia/Tokyo')::date
          + case when (m.hi at time zone 'Asia/Tokyo')::time > time '00:00' then 1 else 0 end
    where m.lo < m.hi group by 1
    union all
    select m.slug, count(*) from modes m join dedicated d on m.slug = d.slug
      and d.played_at >= m.lo and d.played_at < m.legacy_end group by 1
    union all
    -- Dedicated ledgers have separate identities; their original-day subset does
    -- not enter the generic canonical receipt table or any lifetime counter.
    select m.slug, count(*) from modes m
    join (
      select game_slug,play_day from private.lab_dedicated_receipt_jst_v1
      union all
      select 'inubo'::text,j.play_day from inubo_ranking_private.guest_batch_start_days_v1 j
        where not exists (select from inubo_ranking_private.runs r where r.run_id=j.run_id)
      union all
      select 'ikagetto'::text,j.play_day from ikagetto_ranking_private.batch_start_days_v1 j
        join ikagetto_ranking_private.runs i on i.run_id=j.run_id and i.mode='fishing'
      union all
      select 'medjedshin_ha_mamotteru'::text,j.play_day from medjed_ranking_private.batch_days_v1 j
    ) d
      on m.slug=d.game_slug and d.play_day >= (m.lo at time zone 'Asia/Tokyo')::date
      and d.play_day < (m.legacy_end at time zone 'Asia/Tokyo')::date
          + case when (m.legacy_end at time zone 'Asia/Tokyo')::time > time '00:00' then 1 else 0 end
    where m.lo < m.legacy_end group by 1
    union all
    select m.slug, count(*) from common_modes m join guests g on m.slug = g.slug
      and g.played_at >= m.lo and g.played_at < m.legacy_end group by 1
    union all
    -- Day-only dedicated receipts follow the same overlapping-JST-day
    -- convention as the common day buckets. Unsupplemented receipts retain
    -- their actual stored timestamps through guests above.
    select m.slug, count(*) from common_modes m join dated_guests g
      on m.slug=g.slug and g.play_day >= (m.lo at time zone 'Asia/Tokyo')::date
      and g.play_day < (m.legacy_end at time zone 'Asia/Tokyo')::date
          + case when (m.legacy_end at time zone 'Asia/Tokyo')::time > time '00:00' then 1 else 0 end
    where m.lo < m.legacy_end group by 1
    union all
    -- Batch counts are intentionally day-granular. Include a whole JST day
    -- when it overlaps the window; existing event-level logic is unchanged.
    select m.slug, sum(b.play_count)::bigint from modes m join private.lab_play_batch_days_v1 b
      on b.game_slug=m.slug and b.play_day >= (m.lo at time zone 'Asia/Tokyo')::date
      and b.play_day < (m.hi at time zone 'Asia/Tokyo')::date
          + case when (m.hi at time zone 'Asia/Tokyo')::time > time '00:00' then 1 else 0 end
      where m.lo < m.hi group by m.slug
    union all
    -- The legacy receipts and sessions overlap. Keep the existing per-player maximum rule.
    select s.slug, max(s.n) from named_sources s group by s.slug, s.player
  )
  , observed(slug, n) as (
    select t.slug, sum(t.n)::bigint from totals t group by t.slug
    union all
    select 'haken_no_santaclaus'::text, s.plays
    from santa_mode,
      lateral (select santa_records_private.play_starts_between_v1(p_from,p_until) as plays) s
    where s.plays > 0
  )
  select o.slug, o.n from observed o order by o.n desc, o.slug;
$body$;
commit;
