begin;
set local lock_timeout = '3s';
create table if not exists private.lab_drive_archive_files_v1 (
  id bigint generated always as identity primary key,
  archive_key text not null unique,
  source_schema text not null,
  source_table text not null,
  drive_file_id text not null,
  member_name text,
  container_sha256 text not null check (container_sha256 ~ '^[0-9a-f]{64}$'),
  cipher_sha256 text not null check (cipher_sha256 ~ '^[0-9a-f]{64}$'),
  plain_sha256 text not null check (plain_sha256 ~ '^[0-9a-f]{64}$'),
  record_count integer not null check (record_count >= 0),
  verified_at timestamptz not null,
  purged_count integer not null default 0 check (purged_count >= 0),
  last_purged_at timestamptz
);
alter table private.lab_drive_archive_files_v1 enable row level security;
revoke all on private.lab_drive_archive_files_v1 from public, anon, authenticated;
revoke all on sequence private.lab_drive_archive_files_v1_id_seq from public, anon, authenticated;
alter table private.kamereoru_results add column if not exists details_archive_id bigint
  references private.lab_drive_archive_files_v1(id);

create or replace function private.purge_drive_archived_kamereoru_v1(p_archive_id bigint, p_receipts jsonb)
returns integer language plpgsql security definer set search_path = '' set timezone = 'UTC' as $function$
declare n integer;
begin
  if jsonb_typeof(p_receipts) is distinct from 'array' or jsonb_array_length(p_receipts) > 500 then
    raise exception 'invalid archive receipts';
  end if;
  if not exists (select from private.lab_drive_archive_files_v1
    where id=p_archive_id and source_schema='private' and source_table='kamereoru_results'
      and verified_at is not null and record_count >= jsonb_array_length(p_receipts)) then
    raise exception 'verified archive missing';
  end if;
  if (select count(distinct r.play_id) from jsonb_to_recordset(p_receipts) r(play_id uuid,row_sha256 text))
    <> jsonb_array_length(p_receipts) then raise exception 'duplicate archive receipts'; end if;
  with eligible as (
    select r.play_id from private.kamereoru_results r
    join jsonb_to_recordset(p_receipts) proof(play_id uuid,row_sha256 text) using (play_id)
    where r.body is not null and r.details_purged_at is null
      and r.received_at < now()-(select max(detail_retention) from private.kamereoru_config)
      and r.status in ('official','no_rank') and r.verified_at is not null
      and not exists (select from private.kamereoru_jobs j where j.play_id=r.play_id)
      and encode(pg_catalog.sha256(convert_to((to_jsonb(r)-'details_archive_id')::text,'UTF8')),'hex')=proof.row_sha256
    for update of r skip locked
  ), cleared as (
    update private.kamereoru_results r set body=null,details_purged_at=now(),details_archive_id=p_archive_id
    from eligible e where r.play_id=e.play_id returning r.play_id
  ) select count(*) into n from cleared;
  update private.lab_drive_archive_files_v1 set purged_count=purged_count+n,last_purged_at=now()
  where id=p_archive_id;
  return n;
end
$function$;
revoke all on function private.purge_drive_archived_kamereoru_v1(bigint,jsonb) from public, anon, authenticated;

create or replace function private.purge_drive_archived_cron_v1(p_archive_id bigint,p_receipts jsonb)
returns integer language plpgsql security definer set search_path = '' set timezone = 'UTC' as $function$
declare n integer;
begin
  if jsonb_typeof(p_receipts) is distinct from 'array' or jsonb_array_length(p_receipts)>20000 then
    raise exception 'invalid archive receipts';
  end if;
  if not exists (select from private.lab_drive_archive_files_v1 where id=p_archive_id
    and source_schema='cron' and source_table='job_run_details' and verified_at is not null
    and record_count>=jsonb_array_length(p_receipts)) then raise exception 'verified archive missing'; end if;
  with eligible as (
    select r.runid from cron.job_run_details r
    join jsonb_to_recordset(p_receipts) proof(runid bigint,row_sha256 text) using (runid)
    where r.end_time is not null and (
      (r.status='succeeded' and r.end_time<now()-interval '30 days') or
      (r.status='failed' and r.end_time<now()-interval '30 days'))
      and encode(pg_catalog.sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex')=proof.row_sha256
    for update of r skip locked
  ), removed as (
    delete from cron.job_run_details r using eligible e where r.runid=e.runid returning r.runid
  ) select count(*) into n from removed;
  update private.lab_drive_archive_files_v1 set purged_count=purged_count+n,last_purged_at=now()
  where id=p_archive_id;
  return n;
end
$function$;
revoke all on function private.purge_drive_archived_cron_v1(bigint,jsonb) from public, anon, authenticated;
commit;
