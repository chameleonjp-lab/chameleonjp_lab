-- Explicit opt-in staging only. Never add to automatic migrations.
-- Apply only after the pinned Lab reader and day table are reviewed together.
begin;
do $verify$
declare current_hash text;
begin
  select md5(prosrc) into current_hash from pg_catalog.pg_proc
  where oid=pg_catalog.to_regprocedure('lab_ranking_private.game_plays_between(timestamptz,timestamptz)');
  if current_hash is null or current_hash not in ('7988b3b6bb59ca9542d9064f2292c7a6','7d77fc7621658dac4457eb9d45eb82b4') then
    raise exception 'Lab dated reader differs from the verified baseline; no changes applied';
  end if;
  if pg_catalog.to_regclass('private.takkeu_guest_batch_origin_day') is null then
    raise exception 'Takkeu origin-day table is not available; no changes applied';
  end if;
  if exists (select 1 from private.lab_counted_start_modes_v1 where game_slug='takkeu')
     or exists (select 1 from private.lab_play_batch_days_v1 where game_slug='takkeu') then
    raise exception 'Takkeu is already present in the generic aggregation; ownership must be reconciled before switching';
  end if;
end
$verify$;
create or replace function lab_ranking_private.game_plays_between(p_from timestamptz, p_until timestamptz)
returns table (game_slug text, play_count bigint)
language sql stable security invoker set search_path = ''
as $body$
  with modes as (
    select g.game_slug as slug, p_from as lo, p_until as hi, least(p_until, m.enabled_at) as legacy_end
    from public.games g
    left join private.lab_counted_start_modes_v1 m on m.game_slug = g.game_slug
    where g.is_active and g.game_slug <> 'songen_wo_kakeyouka3'
  ), dedicated(slug, played_at) as (
    select 'ikagetto', started_at from ikagetto_ranking_private.runs where mode = 'fishing'
    union all select 'inubo', started_at from inubo_ranking_private.runs
    union all select 'inubo', g.started_at from inubo_ranking_private.guest_starts g
      where not exists (select from inubo_ranking_private.runs r where r.run_id = g.run_id)
    union all select 'chameleol', received_at from private.kamereoru_launches
    union all select 'junglegym_onigokko', r.started_at from jungle_gym_ranking.runs r
      where not exists (select 1 from jungle_gym_ranking.batch_start_days_v1 d where d.run_id=r.run_id)
    union all select 'medjedshin_ha_mamotteru', started_at from medjed_ranking_private.runs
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
    union all select 'takkeu' as slug,
       coalesce(m.play_day::timestamp at time zone 'Asia/Tokyo',g.started_at) as played_at
from private.takkeu_guest_plays_v1 g
left join private.takkeu_guest_batch_origin_day m using (start_id)
    union all select game_slug, started_at from private.faitofuraito_guest_plays_v1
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
    join private.lab_dedicated_receipt_jst_v1 d
      on m.slug=d.game_slug and d.play_day >= (m.lo at time zone 'Asia/Tokyo')::date
      and d.play_day < (m.legacy_end at time zone 'Asia/Tokyo')::date
          + case when (m.legacy_end at time zone 'Asia/Tokyo')::time > time '00:00' then 1 else 0 end
    where m.lo < m.legacy_end group by 1
    union all
    select m.slug, count(*) from common_modes m join guests g on m.slug = g.slug
      and g.played_at >= m.lo and g.played_at < m.legacy_end group by 1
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
  select t.slug, sum(t.n)::bigint from totals t group by t.slug order by sum(t.n) desc, t.slug;
$body$;
commit;
