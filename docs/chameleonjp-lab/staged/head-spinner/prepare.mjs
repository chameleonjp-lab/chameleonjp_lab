// Produce a closed installation for review only. No connection, execution or grant.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {candidate} from './candidate.mjs';

async function body(file, hash) {
  const text = await readFile(new URL(file, import.meta.url), 'utf8');
  if (createHash('sha256').update(text).digest('hex') !== hash)
    throw Error('Review changed input ' + file);
  return text.slice(text.indexOf('begin;') + 6, text.lastIndexOf('commit;')).trim();
}

export async function prepare() {
  const receiver = await body('../fresh-batch-receiver/receiver-only.sql',
    'fc31e6fba001951d8b633e38243f7961b6226c90539052e48590e598f2216a72');
  // Bind the private function at creation time, without granting schema usage.
  // The client uses a publishable key only. Other games stay on their existing paths.
  const receive = receiver.replaceAll('public.lab_record_play_start_batch_v1(', 'private.lab_record_play_start_batch_v1(')
    .replace('  if p_producer_id is null', `  if auth.uid() is not null or p_game_slug is distinct from 'head_spinner' then
    return jsonb_build_object('status','disabled','accepted_total',null,'retry_after_seconds',60);
  end if;
  if p_producer_id is null`);
  if (!receive.includes('auth.uid()') || !receive.includes('create function private.lab_record_play_start_batch_v1('))
    throw Error('Review intake boundary');
  const counts = await body('counts.sql',
    '57a0014c0573b3f1b169371b339dbc3f1c635a6b53552d60c9aaf6b1ec348c92');
  const updated = await candidate();
  // Keep the current table, public reader and permissions unchanged.
  const guard = updated.match(/alter table private\.lab_counted_starts_v1 add constraint spinner_batch_only[\s\S]*?validate constraint spinner_batch_only;/)?.[0];
  const refresh = updated.match(/create or replace function private\.refresh_lab_public_stats_v1\(\)[\s\S]*?\$function\$;/)?.[0];
  if (!guard || !refresh?.includes('result := private.spinner_document(result)'))
    throw Error('Expected a batch-only constraint and the reviewed refresh');
  return `-- Head Spinner. Fresh install only, with no accepted modes or launch date.
begin;
set local lock_timeout='100ms';
set local statement_timeout='5s';
do $check$
begin
  if not pg_catalog.pg_try_advisory_xact_lock(711205219) then
    raise exception 'Stats refresh in progress';
  end if;
  if (select encode(sha256(convert_to(btrim(prosrc,E' \\n\\r\\t'),'UTF8')),'hex')
      from pg_catalog.pg_proc where oid=to_regprocedure('private.refresh_lab_public_stats_v1()')
        and proowner=(select oid from pg_roles where rolname=current_user)
        and prosecdef) is distinct from
      '62a91bde0d2e912bdcf87ef9f1f49f7a32a9046599e641d4500e6d299b30344c' then
    raise exception 'Review current stats refresh before preparing';
  end if;
  if to_regprocedure('public.lab_record_play_start_batch_v1(uuid,text,date,bigint)') is not null then
    raise exception 'Existing batch intake';
  end if;
  if exists (select from public.games where game_slug='head_spinner')
     or exists (select from private.lab_counted_start_modes_v1 where game_slug='head_spinner')
     or exists (select from private.lab_public_stats_snapshot_v1 where document->'stats' ? 'head_spinner')
     or exists (select from private.lab_counted_starts_v1 where game_slug='head_spinner') then
    raise exception 'Existing Head Spinner state requires review';
  end if;
end
$check$;
${receive}
create function public.lab_record_play_start_batch_v1(p_producer_id uuid, p_game_slug text, p_play_day date, p_total bigint)
returns jsonb language sql security invoker set search_path=''
return private.lab_record_play_start_batch_v1(p_producer_id,p_game_slug,p_play_day,p_total);
revoke all on function public.lab_record_play_start_batch_v1(uuid,text,date,bigint) from public, anon, authenticated, service_role;
${counts}
revoke all on function private.spinner_document(jsonb) from service_role;
${guard}
${refresh}
do $verify$
begin
  if exists (select from private.lab_play_batch_modes_v1)
     or exists (select from unnest(array['anon','authenticated','service_role']) roles(name)
                where has_function_privilege(name,'public.lab_record_play_start_batch_v1(uuid,text,date,bigint)','execute')
                or has_function_privilege(name,'private.lab_record_play_start_batch_v1(uuid,text,date,bigint)','execute')
                or has_function_privilege(name,'private.spinner_document(jsonb)','execute')) then
    raise exception 'Receiver must remain closed';
  end if;
end
$verify$;
commit;
`;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) process.stdout.write(await prepare());
