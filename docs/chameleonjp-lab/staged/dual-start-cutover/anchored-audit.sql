-- Run audit-preflight.sql first. Require one repeatable-read, read-only snapshot for all windows.
-- Parameters: $1 inclusive, $2 exclusive JST date, up to 7 days. Not a public total.
-- Earlier receipt is only a fallback label, not an inferred play start. Omits all IDs and names.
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
  union
  select e.game_slug,e.play_id
  from private.lab_start_receipt_jst_v1 e cross join audit_window w
  where e.game_slug in ('iroate','ironarabe') and e.play_day>=w.lo and e.play_day<w.hi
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
    case when exact_day is not null then 'exact_start_day' else 'earliest_receipt_day' end as basis,
    coalesce(exact_day,(least(dedicated_received,common_received) at time zone 'Asia/Tokyo')::date) as assigned_day,
    (dedicated_received at time zone 'Asia/Tokyo')::date as dedicated_receipt_day,
    (common_received at time zone 'Asia/Tokyo')::date as common_receipt_day
  from joined
)
select slug,category,basis,assigned_day,count(*)::int as receipts
from classified cross join audit_window w
where assigned_day>=w.lo and assigned_day<w.hi
group by slug,category,basis,assigned_day
order by slug,assigned_day,category,basis;
