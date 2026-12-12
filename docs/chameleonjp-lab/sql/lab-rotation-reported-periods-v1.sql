-- Add the reported component only to intervals covering its entire possible span.
-- Keep the original receipts, lifetime totals, ranking data and grants unchanged.
begin;
set local lock_timeout = '3s';
do $patch$
declare
  reader regprocedure := 'lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure;
  body text;
  anchor constant text := '  ), totals(slug, n) as (';
  addition constant text := $period$
    -- The card includes this report plus subsequent, independently counted starts.
    -- Do not guess a daily split or charge all of it to the report date.
    select b.game_slug, b.quantity
    from private.lab_reported_play_baselines_v1 b
    join public.games g using (game_slug)
    where b.game_slug = 'rotation_reversi' and b.meaning = 'reported_total'
      and g.is_active and g.release_date <= b.reported_on
      and p_from <= (g.release_date::timestamp at time zone 'Asia/Tokyo')
      and p_until >= b.created_at
      and (p_until at time zone 'Asia/Tokyo')::date >= b.reported_on
    union all$period$;
begin
  select prosrc into strict body from pg_catalog.pg_proc where oid = reader and not prosecdef;
  if pg_catalog.md5(pg_catalog.replace(body, anchor || addition, anchor)) <> 'aeb7fda1c639995e3231b06a5b4b3b77' then
    raise exception 'Reconcile the changed play-period reader before applying the rotation report';
  end if;
  if pg_catalog.strpos(body, addition) = 0 then
    execute pg_catalog.replace(pg_catalog.pg_get_functiondef(reader), anchor, anchor || addition);
  end if;
end
$patch$;
commit;
