-- Only retrieval addresses and checksums live here. Enabling a locator is a separate
-- atomic operation performed with eviction after the write path can restore the baseline.
begin;
create table private.lab_operator_rank_locators_v1 (
  subject_sha256 text primary key check(subject_sha256 ~ '^[0-9a-f]{64}$'),
  drive_file_id text not null check(drive_file_id ~ '^[A-Za-z0-9_-]{10,150}$'),
  start_byte bigint not null check(start_byte >= 0),
  byte_length integer not null check(byte_length between 1 and 65536),
  row_sha256 text not null check(row_sha256 ~ '^[0-9a-f]{64}$'),
  archived boolean not null default false
);
alter table private.lab_operator_rank_locators_v1 enable row level security;
revoke all on private.lab_operator_rank_locators_v1 from public,anon,authenticated;
create function public.lab_operator_rank_locator_v1(p_subject_sha256 text)
returns table(drive_file_id text,start_byte bigint,byte_length int,row_sha256 text)
language sql stable security definer set search_path = ''
as $$
 select drive_file_id,start_byte,byte_length,row_sha256 from private.lab_operator_rank_locators_v1
 where archived and subject_sha256=p_subject_sha256
$$;
revoke all on function public.lab_operator_rank_locator_v1(text) from public,anon,authenticated;
grant execute on function public.lab_operator_rank_locator_v1(text) to service_role;
notify pgrst, 'reload schema';
commit;
