-- Additive private projection. No public API, Lab reader replacement, or count writes.
begin;
create function santa_records_private.play_starts_between_v1(p_from timestamptz, p_until timestamptz)
returns bigint language sql stable security invoker set search_path='' as $sql$
  select count(*) from santa_records_private.runs r
  left join santa_records_private.start_batch_run_days_v1 o on o.run_id = r.run_id
  where p_from < p_until and (
    -- One canonical row per start. When original JST day is known, never add
    -- the same row a second time from the server-accepted timestamp.
    (o.run_id is null and r.started_at >= p_from and r.started_at < p_until)
    or
    (o.run_id is not null and
      (o.play_day::timestamp at time zone 'Asia/Tokyo') < p_until and
      ((o.play_day + 1)::timestamp at time zone 'Asia/Tokyo') > p_from)
  )
$sql$;
revoke all on function santa_records_private.play_starts_between_v1(timestamptz,timestamptz)
  from public, anon, authenticated, service_role;
commit;
