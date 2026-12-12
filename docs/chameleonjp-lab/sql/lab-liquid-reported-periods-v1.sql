-- Apply after lab-rotation-reported-periods-v1.sql. Count the Liquid Reversi
-- report only if the window contains the full release-to-report interval.
-- Keep the original receipts, lifetime totals, ranking data and grants unchanged.
begin;
set local lock_timeout = '3s';
do $patch$
declare
  reader regprocedure := 'lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure;
  body text;
  anchor constant text := '  ), totals(slug, n) as (';
  addition constant text := $period$
    -- The card includes this unmeasured quantity plus independently counted starts.
    -- Do not guess a daily split or charge all of it to the report date.
    select b.game_slug, b.quantity
    from private.lab_reported_play_baselines_v1 b
    join modes m on m.slug = b.game_slug
    where b.game_slug = 'liquid_reversi' and b.meaning = 'unmeasured_addition'
      -- Pin the original public release to this report even if the catalog is re-dated.
      and b.reported_on = date '2026-12-12'
      and p_from <= timestamptz '2026-12-05 00:00:00+09'
      and p_until >= b.created_at
      and (p_until at time zone 'Asia/Tokyo')::date >= b.reported_on
    union all$period$;
begin
  select prosrc into strict body from pg_catalog.pg_proc where oid = reader and not prosecdef;
  if pg_catalog.md5(pg_catalog.replace(body, anchor || addition, anchor)) <> '585f7b6c847c80fd213c639101c9ca0f' then
    raise exception 'Reconcile the changed play-period reader before applying the liquid report';
  end if;
  if pg_catalog.strpos(body, addition) = 0 then
    execute pg_catalog.replace(pg_catalog.pg_get_functiondef(reader), anchor, anchor || addition);
    if (select prosrc from pg_catalog.pg_proc where oid = reader)
       is distinct from pg_catalog.replace(body, anchor, anchor || addition) then
      raise exception 'Unexpected play-period reader after applying the liquid report';
    end if;
  end if;
end
$patch$;
commit;
