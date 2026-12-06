import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import test from 'node:test';
const {PGlite}=await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const repo=process.env.LAB_FIXTURE_ROOT ? pathToFileURL(resolve(process.env.LAB_FIXTURE_ROOT)+'/') : new URL('../',import.meta.url);
const lab=p=>readFileSync(new URL(p,repo),'utf8');
const scoped=f=>readFileSync(new URL('fixtures/tomatoku-reader-v1/'+f,import.meta.url),'utf8');
for(const previousSabasaba of [false,true]) {
test('Tomatooku default OFF, guarded Lab reader '+(previousSabasaba?'after exact Sabasaba':'on exact #129'),async()=>{
const db=await PGlite.create();
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const run=s=>db.exec(s);
const query=async s=>(await db.query(s)).rows;
const scalar=async s=>Object.values((await query(s))[0])[0];
const v='tomatooku-web-3.0.0-verified-competition-v1';
const recv=(id,day)=>`public.tomatoku_record_guest_start_batch_v1(jsonb_build_array(jsonb_build_object('id','${id}','play_day',${day})))`;
const key=n=>`ab1568a0-a555-4a5a-923a-${String(n).padStart(12,'0')}`;
try {
 await run(lab('scripts/fixtures/lab-batch-foundation.sql'));
 await run(lab('scripts/fixtures/lab-dedicated-start-v3/reader-fixture.sql'));
 await run(`
 drop table private.tomatoku_runs_v1;
 alter table public.games add column if not exists submission_mode text not null default 'shared';
 alter table public.games add column title text, add column game_url text, add column description text,
  add column share_text text, add column score_order text, add column score_unit text, add column release_date date,
  add column score_scale integer, add column score_decimals integer, add column score_label text, add column first_score_label text,
  add column best_score_label text, add column display_order integer, add column top_ranking_type text;
 create table public.game_scores (id bigint);
 create function public.normalize_player_name(text) returns text language sql immutable as 'select lower(trim($1))';
 insert into public.games(game_slug,is_active) values('tomatoku',true);
 `);
 for(const f of ['20260802000000_tomatoku_verified_competition.sql','20260802010000_tomatoku_verified_competition_review_safety.sql','20260802020000_tomatoku_verified_competition_network_tolerance.sql','20260820051254_enable_tomatoku_private_rls.sql','20261207_tomatoku_anonymous_start_batch_v1.sql']){
  await run(scoped(f)); console.log('Pinned migration applied:',f);
 }
 await run("update public.games set is_active=true where game_slug='tomatoku_competition_v1'; update private.tomatoku_competition_config set accepting_runs=true;");
 const today="(now() at time zone 'Asia/Tokyo')::date";
 assert.equal((await scalar('select '+recv(key(1),today))).status,'disabled');
 const old=await scalar(`select run_token from public.tomatoku_prepare_run_internal('old owner','${v}',repeat('a',64))`);
 assert.ok(await scalar(`select accepted from public.tomatoku_begin_run_internal('${old}','${v}')`));
 assert.equal(await scalar("select count(*)::integer from private.tomatoku_named_start_receipts_v1"),0);
 await run(`update private.tomatoku_guest_start_control_v1 set enabled=true,first_day=${today}-60;`);
 const prepared=await scalar(`select run_token from public.tomatoku_prepare_run_internal('known player','${v}',repeat('b',64))`);
 assert.equal(await scalar("select count(*)::integer from private.tomatoku_named_start_receipts_v1"),0);
 assert.ok(await scalar(`select accepted from public.tomatoku_begin_run_internal('${prepared}','${v}')`));
 const original=await scalar(`select started_at::text from private.tomatoku_runs_v1 where run_token='${prepared}'`);
 assert.equal(await scalar(`select started_at::text from private.tomatoku_named_start_receipts_v1 where run_hash=sha256(convert_to('${prepared}','UTF8'))`),original);
 assert.ok(await scalar(`select public.tomatoku_get_run_internal('${prepared}','${v}',repeat('b',64))`));
 assert.equal(await scalar("select count(*)::integer from private.tomatoku_canonical_start_evidence_v1"),2);
 for (const [id,day,status] of [[key(1),today+'-1','accepted'],[key(1),today+'-1','accepted'],[key(1),today,'invalid'],[key(2),today,'accepted'],[key(3),today+'+1','retry'],[key(4),today+'-45','accepted']]){
  const item=await scalar('select '+recv(id,day)); assert.equal(item.items[id],status);
 }
 await run(`update private.tomatoku_runs_v1 set status='expired',prepared_at=now()-interval '8 days' where run_token='${prepared}';`);
 await scalar(`select run_token from public.tomatoku_prepare_run_internal('cleanup verifies','${v}',repeat('c',64))`);
 assert.equal(await scalar(`select count(*)::integer from private.tomatoku_runs_v1 where run_token='${prepared}'`),0);
 assert.ok(await scalar(`select exists(select from private.tomatoku_canonical_start_evidence_v1 where kind='verified' and started_at::text='${original}')`));
 assert.equal(await scalar("select count(*)::integer from private.tomatoku_canonical_start_evidence_v1"),5);
 await run('set role anon;');
 await assert.rejects(run('select * from private.tomatoku_canonical_start_evidence_v1'),/permission denied/);
 await assert.rejects(run(`select accepted from public.tomatoku_begin_run_internal('${old}','${v}')`),/permission denied/);
 await run('reset role;');
 const sql='docs/chameleonjp-lab/sql/';
 const exact=(src,re)=>{const m=src.match(re);assert.ok(m,re.toString());return m[0];};
 const dateReader=lab(sql+'sainome-lab-date-reader-v2.sql');
 const summary=lab(sql+'20261130_lab_play_summary_v1.sql');
 for(const re of [
  /create or replace view private\.lab_dedicated_receipt_jst_v1[\s\S]*?;/,
  /create or replace function lab_ranking_private\.game_plays_between[\s\S]*?\$body\$;/,
  /create or replace function public\.get_game_play_stats[\s\S]*?\$function\$;/,
 ])await run(exact(dateReader,re));
 for(const re of [
  /create or replace function public\.lab_monthly_game_plays_v1[\s\S]*?\$body\$;/,
  /create function lab_ranking_private\.play_summary_v1[\s\S]*?\$body\$;/,
  /create function public\.lab_play_summary_v1[\s\S]*?\nend;/,
 ])await run(exact(summary,re));
 await run(lab('scripts/fixtures/lab-dedicated-start-v3/20261204_santa_play_stats_v1.sql'));
 await run(lab('scripts/fixtures/lab-dedicated-start-v3/20261207_santa_start_window_v1.sql'));
 await run(lab(sql+'lab-dedicated-start-receipts-v3-guarded.sql'));
 const snapshot=async()=>Object.values((await query('select total_plays,today_plays,last_7_plays,last_30_plays from public.lab_play_summary_v1()'))[0]).map(Number);
 assert.deepEqual(await snapshot(),[1,1,1,1]);
 const summaryIdentity='lab_ranking_private.play_summary_v1()';
 const summaryDef=await scalar("select pg_get_functiondef('"+summaryIdentity+"'::regprocedure)");
 const accept=read('../docs/chameleonjp-lab/sql/tomatoku-lab-readers-v1.sql');
 // Unknown function drift must stop before any config/table creation.
 await run(summaryDef.replace(/\$function\$;?\s*$/, '\n-- unreviewed drift\n$function$;'));
 await assert.rejects(run(accept),/Exact reviewed Lab period/);
 await run('rollback;');
 assert.equal(await scalar("select to_regclass('lab_ranking_private.tomatoku_reader_control_v1')"),null);
 await run(summaryDef);
 if(previousSabasaba){
  // Exact sibling-owned lifetime hunk: this fixture recreates the guarded function
  // fingerprint, not the separate Sabasaba admission or its test data model.
  const anchor='(select count(*) from private.sabasaba_run_sessions s where s.game_slug = a.slug)';
  assert.equal(summaryDef.split(anchor).length,2);
  await run("create table private.sabasaba_anonymous_starts_v1(slug text);");
  await run(summaryDef.replace(anchor,anchor+'\n        + (select count(*) from private.sabasaba_anonymous_starts_v1 r where r.slug = a.slug)'));
  assert.equal(await scalar("select md5(prosrc) from pg_proc where oid='"+summaryIdentity+"'::regprocedure"),'993d027aacb77b188b5e09eb75363a44');
 }
 await run(accept);
 if(previousSabasaba) {
  assert.match(await scalar("select pg_get_functiondef('"+summaryIdentity+"'::regprocedure)"),/sabasaba_anonymous_starts_v1 r where r.slug = a.slug/);
 }
 assert.deepEqual(await snapshot(),[1,1,1,1]); // staged but intentionally OFF
 assert.equal(await scalar('select lab_ranking_private.tomatoku_shared_start_conflict_v1()'),false);
 await run("insert into private.lab_play_batch_modes_v1 values('tomatoku');");
 assert.equal(await scalar('select lab_ranking_private.tomatoku_shared_start_conflict_v1()'),true);
 await run("update lab_ranking_private.tomatoku_reader_control_v1 set dedicated=true where singleton and not lab_ranking_private.tomatoku_shared_start_conflict_v1();");
 assert.equal(await scalar('select lab_ranking_private.tomatoku_dedicated_reader_active_v1()'),false);
 assert.deepEqual(await snapshot(),[1,1,1,1]);
 await run("delete from private.lab_play_batch_modes_v1 where game_slug='tomatoku';"); // isolated fixture only
 assert.equal(await scalar('select lab_ranking_private.tomatoku_shared_start_conflict_v1()'),false);
 await run("update lab_ranking_private.tomatoku_reader_control_v1 set dedicated=true where singleton and not lab_ranking_private.tomatoku_shared_start_conflict_v1();");
 assert.deepEqual(await snapshot(),[5,3,4,4]);
 assert.equal(Number(await scalar("select play_count from public.lab_monthly_game_plays_v1() where game_slug='tomatoku_competition_v1'")),4);
 assert.equal(Number(await scalar(`select play_count from lab_ranking_private.game_plays_between((${today}-1)::timestamp at time zone 'Asia/Tokyo',(${today})::timestamp at time zone 'Asia/Tokyo') where game_slug='tomatoku_competition_v1'`)),1);
 assert.equal((await query(`select * from lab_ranking_private.game_plays_between((${today})::timestamp at time zone 'Asia/Tokyo',(${today})::timestamp at time zone 'Asia/Tokyo')`)).length,0);
 console.log('PASS: exact #129 baseline and staged OFF [total/today/7d/30d]=1/1/1/1; dormant old slug flagged; isolated ON=5/3/4/4; monthly=4, prior day=1; empty window 0');
 console.log('PASS: exact game SQL and seeded official prepare/begin/get/cleanup; named 2, guests 3; receipt immutable/replay; anon cannot read proof');
} finally {await db.close();}
});
}
