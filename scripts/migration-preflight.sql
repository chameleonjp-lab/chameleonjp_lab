-- Read-only metadata inventory. Contains no player rows or secret values.
-- Run only against the verified source. This is NOT a backup or a cutover check.
begin transaction isolation level repeatable read read only;
select current_timestamp as observed_at, pg_database_size(current_database()) as database_bytes;
select n.nspname as schema_name, c.relname as table_name,
       c.relrowsecurity as row_security_enabled,
       pg_total_relation_size(c.oid) as relation_bytes
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind = 'r' and n.nspname in (
  'public', 'private', 'ikagetto_ranking_private', 'inubo_ranking_private',
  'jungle_gym_ranking', 'medjed_ranking_private', 'santa_records_private',
  'slime_trial_private', 'songen3_online_ranking', 'lab_ranking_private'
) order by n.nspname, c.relname;
select n.nspname as schema_name, p.proname, pg_get_function_identity_arguments(p.oid) as arguments,
       pg_get_function_result(p.oid) as result,
       has_function_privilege('anon', p.oid, 'execute') as anon_execute
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where p.prokind = 'f' and n.nspname in (
  'public', 'private', 'ikagetto_ranking_private', 'inubo_ranking_private',
  'jungle_gym_ranking', 'medjed_ranking_private', 'santa_records_private',
  'slime_trial_private', 'songen3_online_ranking', 'lab_ranking_private'
)
order by n.nspname, p.proname, arguments;
select (select count(*) from auth.users) as auth_users,
       (select count(*) from storage.buckets) as storage_buckets,
       (select count(*) from storage.objects) as storage_objects;
commit;
