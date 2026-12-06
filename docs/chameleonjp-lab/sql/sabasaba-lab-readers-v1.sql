-- Candidate layered after reviewed Lab #129 cc66b86 reader and the exact Sabasaba
-- anonymous migration; no activation. Legacy periods and score RPCs unchanged.
begin;
do $check$
declare v text:=pg_catalog.pg_get_viewdef('private.lab_dedicated_receipt_jst_v1'::regclass,false);
begin
 if (select md5(prosrc) from pg_catalog.pg_proc where oid='lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure)
    is distinct from '40214c2ef507ea2689161665b22df0c4'
 or (select md5(prosrc) from pg_catalog.pg_proc where oid='public.get_game_play_stats(text)'::regprocedure)
    is distinct from 'f0defc9786ad6b531237f5b33947584d'
 or (select md5(prosrc) from pg_catalog.pg_proc where oid='lab_ranking_private.play_summary_v1()'::regprocedure)
    is distinct from '065255b2bbf40cc36916da1c818dd883'
 or position('sainome_start_receipts_v2' in v)=0
 or position('batch_start_days_v1' in v)=0
 or cardinality(regexp_split_to_array(v,'UNION ALL','i'))<>2 then
   raise exception 'Expected audited Lab readers before Sabasaba overlay; rebase on source drift';
 end if;
end;
$check$;

-- Preserve the existing audited view and append only the new authority.
do $view$
declare def text:=rtrim(pg_catalog.pg_get_viewdef('private.lab_dedicated_receipt_jst_v1'::regclass,false),';');
begin
 execute 'create or replace view private.lab_dedicated_receipt_jst_v1 with (security_invoker=true) as '
   || def || $append$
   union all
   select 'private.sabasaba_anonymous_starts_v1'::text,a.slug,a.client_run_id,a.play_day
   from private.sabasaba_anonymous_starts_v1 a$append$;
end;
$view$;

-- Preserve card lifetime logic and player counts; only the Sabasaba increment is new.
do $stats$
declare
 f oid:='public.get_game_play_stats(text)'::regprocedure;
 def text:=pg_catalog.pg_get_functiondef(f);
 anchor constant text:='    + coalesce((select sum(b.play_count)::bigint from private.lab_play_batch_days_v1 b';
 addition constant text:=$part$    + case when game.slug in ('sabasaba_normal','sabasaba_endless')
        then (select count(*) from private.sabasaba_anonymous_starts_v1 a where a.slug=game.slug)
        else 0::bigint end
$part$;
begin
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then
   raise exception 'Expected one scalar-count expression in Lab card statistics';
 end if;
 execute replace(def,anchor,addition||anchor);
end;
$stats$;

-- Replace one audited fragment of the currently installed #129 summary; never replay a stale body.
do $summary$
declare
 f oid:='lab_ranking_private.play_summary_v1()'::regprocedure;
 def text:=pg_catalog.pg_get_functiondef(f);
 anchor constant text:='(select count(*) from private.sabasaba_run_sessions s where s.game_slug = a.slug)';
 replacement constant text:=$part$(select count(*) from private.sabasaba_run_sessions s where s.game_slug = a.slug)
        + (select count(*) from private.sabasaba_anonymous_starts_v1 r where r.slug = a.slug)$part$;
begin
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then
   raise exception 'Expected one Sabasaba lifetime branch in Lab #129';
 end if;
 execute replace(def,anchor,replacement);
 if (select md5(prosrc) from pg_catalog.pg_proc where oid=f) is distinct from '993d027aacb77b188b5e09eb75363a44' then
   raise exception 'Unexpected Sabasaba summary body; aborting';
 end if;
end;
$summary$;
create function private.sabasaba_batch_readers_installed_v1()
returns boolean language sql immutable set search_path='' as $$select true$$;
revoke all on function private.sabasaba_batch_readers_installed_v1() from public,anon,authenticated,service_role;
commit;
