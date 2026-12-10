-- Staged, read-only diagnostic. Not a migration, not a display total.
-- Bind $1 inclusive and $2 exclusive to dates in JST; limit each audit to 7 days.
-- Run audit-preflight.sql first. Do not run if any prerequisite is not ready.
-- Select IDs observed in the window, then match partners outside it as well.
-- NOT ADDITIVE: the same ID may be in two disjoint windows via opposite intake days.
with audit_window as (
  select $1::date as lo, $2::date as hi
  where $2::date > $1::date and ($2::date - $1::date) <= 7
), observed as (
  select 'iroate'::text as slug, d.start_id as id
  from private.iroate_guest_plays_v1 d cross join audit_window w
  where d.started_at >= (w.lo::timestamp at time zone 'Asia/Tokyo')
    and d.started_at < (w.hi::timestamp at time zone 'Asia/Tokyo')
  union
  select 'ironarabe', d.start_id
  from private.ironarabe_guest_plays_v1 d cross join audit_window w
  where d.started_at >= (w.lo::timestamp at time zone 'Asia/Tokyo')
    and d.started_at < (w.hi::timestamp at time zone 'Asia/Tokyo')
  union
  select c.game_slug, c.play_id
  from private.lab_counted_starts_v1 c cross join audit_window w
  where c.game_slug in ('iroate', 'ironarabe')
    and c.started_at >= (w.lo::timestamp at time zone 'Asia/Tokyo')
    and c.started_at < (w.hi::timestamp at time zone 'Asia/Tokyo')
), joined as (
  select o.slug,
    coalesce(i.started_at, n.started_at) as dedicated_received,
    c.started_at as common_received,
    x.play_day as exact_day,
    exists (
      select 1 from private.game_play_sessions s
      where s.game_slug=o.slug and s.start_id=o.id
        and length(btrim(coalesce(s.normalized_name,'')))>0
    ) as named_match
  from observed o
  left join private.iroate_guest_plays_v1 i on o.slug='iroate' and i.start_id=o.id
  left join private.ironarabe_guest_plays_v1 n on o.slug='ironarabe' and n.start_id=o.id
  left join private.lab_counted_starts_v1 c on c.game_slug=o.slug and c.play_id=o.id
  left join private.lab_start_receipt_jst_v1 x on x.play_id=c.play_id and x.game_slug=c.game_slug
), classified as (
  select slug,
    case
      when named_match and dedicated_received is not null then 'named_guest_conflict'
      when named_match then 'matched_named'
      when dedicated_received is not null and common_received is not null then 'matched_guest'
      when dedicated_received is not null then 'dedicated_only'
      else 'common_unclassified'
    end as category,
    exact_day is not null as exact_start_day_known,
    (dedicated_received at time zone 'Asia/Tokyo')::date as dedicated_receipt_day,
    (common_received at time zone 'Asia/Tokyo')::date as common_receipt_day
  from joined
)
select slug, category, exact_start_day_known, count(*)::int as receipts,
  count(*) filter (where dedicated_receipt_day <> common_receipt_day)::int as receipt_day_disagreements
from classified
group by slug, category, exact_start_day_known
order by slug, category, exact_start_day_known;
