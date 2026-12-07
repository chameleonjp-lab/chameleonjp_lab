import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE??'@electric-sql/pglite');
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
if (process.argv.length!==3) throw new Error('Specify the pinned Takkeu staged directory as a local filesystem path');
const takkeu=pathToFileURL(resolve(process.argv[2])+'/');
const lab=new URL('../../../../',import.meta.url);
const sha=s=>createHash('sha256').update(s).digest('hex');
const sql=(b,p)=>readFile(new URL(p,b),'utf8');
const row=async(q,params=[]) => (await db.query(q,params)).rows[0];
const id=n=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0');
function exact(src,re){const r=src.match(re);assert.ok(r);return r[0];}
const db=await PGlite.create();
try {
 const base=await sql(lab,'scripts/fixtures/lab-batch-foundation.sql');
 const reader=await sql(lab,'docs/chameleonjp-lab/sql/sainome-lab-date-reader-v2.sql');
 const summary=await sql(lab,'docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql');
 assert.equal(sha(reader),'6007b99617d8e460dcbbc69744093dc9ec53711a383530e33f94f1ff959bb545');
 assert.equal(sha(summary),'ed3e3ce9e5523f7cf03dda212d96e75899a50cd61fdc3ca7af4cb00c08522593');
 await db.exec(base.replace('create table private.takkeu_guest_plays_v1(started_at timestamptz);',''));
 await db.exec(await sql(lab,'scripts/fixtures/lab-dedicated-start-v3/reader-fixture.sql'));
 await db.exec("alter table public.games add submission_mode text default 'shared'; alter table private.game_play_sessions add start_id uuid;");
 const oldWriter=await sql(takkeu,'fixtures/legacy-guest.sql');
 const newWriter=await sql(takkeu,'01-start-batch.sql');
 assert.equal(sha(oldWriter),'896dd45c17ddc6b85ea338a8261dbecc24c1c35c0a98112053ae17349a08caae');
 assert.equal(sha(newWriter),'82b95012678aca48da171d44135ce28b90b50e8347197e38a1c94f9c2c7f91ec');
 await db.exec(oldWriter);
 await db.exec(newWriter);
 await db.exec(exact(reader,/create or replace view private\.lab_dedicated_receipt_jst_v1[\s\S]*?;/));
 const between=exact(reader,/create or replace function lab_ranking_private\.game_plays_between[\s\S]*?\$body\$;/);
 await db.exec(between);
 await db.exec(exact(reader,/create or replace function public\.get_game_play_stats[\s\S]*?\$function\$;/));
 await db.exec(exact(summary,/create or replace function public\.lab_monthly_game_plays_v1[\s\S]*?\$body\$;/));
 await db.exec(exact(summary,/create function lab_ranking_private\.play_summary_v1[\s\S]*?\$body\$;/));
 await db.exec(exact(summary,/create function public\.lab_play_summary_v1[\s\S]*?\nend;/));
 for(const re of [
    /revoke all on function lab_ranking_private\.play_summary_v1[^;]*;/,
    /grant execute on function lab_ranking_private\.play_summary_v1[^;]*;/,
    /revoke all on function public\.lab_play_summary_v1[^;]*;/,
    /grant execute on function public\.lab_play_summary_v1[^;]*;/,
 ]) await db.exec(exact(summary,re));
 await db.exec("insert into public.games(game_slug,is_active) values ('takkeu',true),('iroate',true);");
 const {today,yesterday,next,old}=await row("select d::text today,(d-1)::text yesterday,(d+1)::text next,(d-31)::text old from (select (now() at time zone 'Asia/Tokyo')::date d) d");
 const jst=d=>d+'T00:00:00+09:00';
 await row("select public.start_takkeu_guest_play_v1($1,'takkeu','fixture')",[id(1)]);
 await db.query("update private.takkeu_guest_plays_v1 set started_at=$1 where start_id=$2",[jst(yesterday),id(1)]);
 await db.query("update private.takkeu_guest_batch_policy set accepting=true,first_day=$1",[old]);
 const push="select public.takkeu_guest_start_batch_candidate_v1($1,0,$2::uuid[],$3::date[],'fixture') as answer";
 assert.equal((await row(push,[id(100),[id(2),id(3),id(4)],[old,yesterday,today]])).answer.added,3);
 assert.equal((await row(push,[id(100),[id(2),id(3),id(4)],[old,yesterday,today]])).answer.added,0);
 await db.query("insert into private.iroate_guest_plays_v1 values($1)",[jst(today)]);
 const slice=async(lo,hi)=>Object.fromEntries((await db.query("select * from lab_ranking_private.game_plays_between($1,$2)",[jst(lo),jst(hi)])).rows.map(r=>[r.game_slug,Number(r.play_count)]));
 const monthly=async()=>Object.fromEntries((await db.query("select * from public.lab_monthly_game_plays_v1()")).rows.map(r=>[r.game_slug,Number(r.play_count)]));
 const metrics=()=>row("select * from public.lab_play_summary_v1()");
 const before=await metrics(), beforeMonth=await monthly();
 assert.deepEqual(await slice(yesterday,today),{takkeu:1});
 assert.deepEqual(await slice(today,next),{takkeu:3,iroate:1});
 const staged=await sql(new URL('./',import.meta.url),'period-reader.sql');
 const hash=async()=>(await row("select md5(prosrc) h from pg_proc where oid='lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure")).h;
 const original=await hash();
 const rejected=async re=>{
   await assert.rejects(db.exec(staged),re); await db.exec('rollback;');
 };
 assert.equal(original,'7988b3b6bb59ca9542d9064f2292c7a6');
 await db.query("insert into private.lab_counted_start_modes_v1 values ('takkeu',now(),0)");
 await rejected(/already present in the generic aggregation/);
 assert.equal(await hash(),original);
 await db.exec("delete from private.lab_counted_start_modes_v1 where game_slug='takkeu';"); // isolated fixture only
 await db.exec(between.replace("select 'iroate', started_at","select 'iroate'::text, started_at"));
 await rejected(/reader differs/);
 await db.exec(between);
 await db.exec("alter table private.takkeu_guest_batch_origin_day rename to fixture_held_origin_day;");
 await rejected(/origin-day table is not available/);
 assert.equal(await hash(),original);
 await db.exec("alter table private.fixture_held_origin_day rename to takkeu_guest_batch_origin_day;");
 const beforeACL=(await row("select proacl from pg_proc where oid='lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure")).proacl;
 await db.exec(staged);
 await db.exec(staged);
 assert.equal(await hash(),'7d77fc7621658dac4457eb9d45eb82b4');
 assert.deepEqual((await row("select proacl from pg_proc where oid='lab_ranking_private.game_plays_between(timestamptz,timestamptz)'::regprocedure")).proacl,beforeACL);
 assert.deepEqual(await slice(yesterday,today),{takkeu:2});
 assert.deepEqual(await slice(today,next),{takkeu:1,iroate:1});
 const after=await metrics(), afterMonth=await monthly();
 assert.equal(Number(before.total_plays),Number(after.total_plays));
 assert.equal(Number(before.ranked_players),Number(after.ranked_players));
 assert.equal(Number(before.today_plays)-Number(after.today_plays),2);
 assert.equal(Number(before.last_7_plays)-Number(after.last_7_plays),1);
 assert.equal(Number(before.last_30_plays)-Number(after.last_30_plays),1);
 assert.equal(beforeMonth.takkeu-afterMonth.takkeu,1);
 assert.equal(beforeMonth.iroate,afterMonth.iroate);
 await db.exec("set role anon; set time zone 'America/New_York';");
 assert.deepEqual(await monthly(),afterMonth);
 assert.deepEqual(await metrics(),after);
 await assert.rejects(row("select * from private.takkeu_guest_batch_origin_day limit 1"),{code:'42501'});
 await assert.rejects(row("select public.takkeu_guest_start_batch_candidate_v1(null,null,null,null,null)"),{code:'42501'});
 await db.exec("reset role; reset time zone;");
 console.log('PASS isolated existing Lab period reader + exact Takkeu writer: day/7d/30d/month shift only on records carrying original day; same lifetime and ranked player counts; other game unchanged; guards reject pre-existing enrollment, source drift and missing table; repeat is idempotent and ACL unchanged; anon aggregate only and independent of session timezone');
}finally{await db.close()}
