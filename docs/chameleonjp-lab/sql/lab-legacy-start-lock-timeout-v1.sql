-- Candidate only. Verify production signature/body before separate approval.
-- Retain existing admission, UUID, ACL, boolean success and reader settings.
begin;
set local lock_timeout = '100ms';

do $guard$
declare
  v_proc pg_catalog.pg_proc%rowtype;
  v_oid oid := pg_catalog.to_regprocedure('public.lab_record_play_start_v1(uuid,text)');
begin
  select * into v_proc from pg_catalog.pg_proc where oid = v_oid;
  if not found or not v_proc.prosecdef
      or v_proc.prorettype <> 'boolean'::pg_catalog.regtype
      or pg_catalog.md5(v_proc.prosrc) <> '664f7f510d47b58538989b500be065de'
      or v_proc.proconfig is null
      or not ('search_path=""' = any(v_proc.proconfig))
      or exists (
        select from pg_catalog.unnest(v_proc.proconfig) as configs(cfg)
        where pg_catalog.starts_with(cfg, 'lock_timeout=') and cfg <> 'lock_timeout=100ms'
      ) then
    raise exception 'Legacy start receiver differs from verified baseline';
  end if;
end;
$guard$;

alter function public.lab_record_play_start_v1(uuid,text) set lock_timeout = '100ms';
commit;
