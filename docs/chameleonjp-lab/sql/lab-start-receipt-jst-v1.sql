-- Apply once after Lab #120 at 62710a6d; do not install per-adapter reader replacements.
begin;
do $guard$
begin
  if (select md5(prosrc) from pg_catalog.pg_proc
      where oid='lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure) is distinct from 'b8b302655615a15402ed73a9a54944a7' then
    raise exception 'Expected the reviewed Lab #120 Chinchiro period reader; rebase instead of replacing this body';
  end if;
end
$guard$;

-- Chinchiro remains authoritative in its existing table; new adapters use this overlay.
-- Nothing here increments lifetime counters or changes the original server receipt time.
create table private.lab_start_receipt_jst_v1 (
  play_id uuid primary key references private.lab_counted_starts_v1(play_id),
  game_slug text not null check (game_slug <> 'otoshidama_chinchiro'),
  play_day date not null check (isfinite(play_day))
);
create index lab_start_receipt_jst_v1_slug_day
  on private.lab_start_receipt_jst_v1(game_slug,play_day);
alter table private.lab_start_receipt_jst_v1 enable row level security;
revoke all on private.lab_start_receipt_jst_v1 from public,anon,authenticated,service_role;

create view private.lab_start_receipt_jst_all_v1 with (security_invoker=true) as
 select play_id,game_slug,play_day from private.lab_start_receipt_jst_v1
 union all select play_id,'otoshidama_chinchiro'::text,play_day
   from private.chinchiro_batch_start_days_v1;
revoke all on private.lab_start_receipt_jst_all_v1 from public,anon,authenticated,service_role;

-- Call only on the branch where the canonical INSERT ... RETURNING returned this UUID.
-- Duplicates / mismatched ownership raise and abort the request rather than rewriting a day.
create function private.record_lab_start_receipt_jst_v1(p_play_id uuid,p_game_slug text,p_play_day date)
returns void
language plpgsql security invoker set search_path=''
as $write$
begin
  insert into private.lab_start_receipt_jst_v1(play_id,game_slug,play_day)
    select s.play_id,s.game_slug,p_play_day from private.lab_counted_starts_v1 s
    where s.play_id=p_play_id and s.game_slug=p_game_slug;
  if not found then raise exception 'JST metadata requires an owned canonical receipt'; end if;
end;
$write$;
revoke all on function private.record_lab_start_receipt_jst_v1(uuid,text,date)
  from public,anon,authenticated,service_role;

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
    union all select 'junglegym_onigokko', started_at from jungle_gym_ranking.runs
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
      group by 1, 2
    union all
    -- Sainome creates its single event at start with a provisional retire result.
    select m.slug, e.normalized_name, count(*) from common_modes m join public.game_play_events e
      on e.game_slug = m.slug and e.created_at >= m.lo and e.created_at < m.legacy_end
      where e.result_type = 'play' or (m.slug = 'sainome_300_seconds' and e.play_id is not null)
      group by 1, 2
  ), guests(slug, played_at) as (
    select 'iroate', started_at from private.iroate_guest_plays_v1
    union all select 'ironarabe', started_at from private.ironarabe_guest_plays_v1
    union all select 'takkeu', started_at from private.takkeu_guest_plays_v1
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
