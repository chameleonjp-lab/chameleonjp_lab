import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
const {PGlite}=await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const base='../';
const prefix='docs/chameleonjp-lab/sql/';
const fixture=base+'scripts/fixtures/';
const startup=await read('./fixtures/kamereoru-period-v1/fixture-foundation.sql');
const uid=n=>'ca000000-0000-4000-8000-'+String(n).padStart(12,'0');
const N='chameleol',T='chameleol_time_attack', V='fixture-v1';
const ownSql=await read(base+prefix+'kamereoru-lab-period-v1.sql');

test('deferred native days only; Lab monthly remains normal-only and project summary includes TA',async()=>{
 const db=new PGlite('memory://');
 const rows=async(sql,args)=> (await db.query(sql,args)).rows;
 const row=async(sql,args)=> (await rows(sql,args))[0];
 const suite=source=>db.exec(source);
 const stmt=(s, re)=>{const m=s.match(re); assert.ok(m, re); return m[0];};
 const month=async()=>Object.fromEntries((await rows('select * from public.lab_monthly_game_plays_v1()')).map(x=>[x.game_slug,Number(x.play_count)]));
 const period=async(a,b)=>Object.fromEntries((await rows('select * from lab_ranking_private.game_plays_between($1,$2)',[a,b])).map(x=>[x.game_slug,Number(x.play_count)]));
 const totals=async()=> Object.values(await row('select * from public.lab_play_summary_v1()')).map(Number);
 const send=async(scope,from,list)=> (await row('select private.kamereoru_launch_batch_v1($1,$2,$3,$4,$5::jsonb) reply',[scope,uid(70),from,from+list.length-1,JSON.stringify(list.map(([i,playDay])=>({launchId:uid(i),gameVersion:V,playDay,...(scope===T&&{family:'all'})})))] )).reply;
 const asAnon=async fn=>{await suite('set role anon');try{return await fn();}finally{await suite('reset role');}};
 try {
   assert.deepEqual(await row("select current_database() as db, (current_setting('server_version_num')::int/10000) as major, inet_server_addr() as addr"),{db:'template1',major:17,addr:null});
   const foundation=(await read(fixture+'lab-batch-foundation.sql'))
     .replace('create table private.sabasaba_run_sessions(game_slug text, started_at timestamptz);','')
     .replaceAll('like private.sabasaba_run_sessions','game_slug text,started_at timestamptz')
     .replace('create table private.kamereoru_launches(received_at timestamptz);','')
     .replace('create table private.kamereoru_ta_launches(started_at timestamptz);','');
   await suite(foundation);
   // Add exact game fixture DDL in this isolated private schema only. Native fixture's on-disk guard is not edited.
   await suite(startup.split('CREATE SCHEMA private;')[1]);
   await suite(await read(fixture+'lab-dedicated-start-v3/reader-fixture.sql'));
   await suite("alter table public.games add column game_url text, add column submission_mode text; create table public.players(normalized_name text primary key,display_name text,created_at timestamptz,last_played_at timestamptz); create table public.game_scores(normalized_name text,game_slug text,display_name text,first_score integer,best_score integer,play_count integer,first_score_at timestamptz,best_score_at timestamptz,updated_at timestamptz,ranking_status text,ranking_note text,ranking_status_updated_at timestamptz,primary key(normalized_name,game_slug)); alter table public.score_runs add column score int,add column client_version text,add column metadata jsonb default '{}'; create function public.normalize_player_name(value text) returns text immutable language sql as $$select lower(btrim(coalesce(value,'')))$$;");
   await suite(await read(fixture+'sabasaba-legacy-sessions.sql'));
   await suite("create view private.tomatoku_canonical_start_evidence_v1 as select null::text as kind,null::timestamptz as started_at,null::date as guest_day where false");
   const prior=await read(base+prefix+'sainome-lab-date-reader-v2.sql');
   const sum=await read(base+prefix+'20261130_lab_play_summary_v1.sql');
   for(const re of [/create or replace view private\.lab_dedicated_receipt_jst_v1[\s\S]*?;/,/create or replace function lab_ranking_private\.game_plays_between[\s\S]*?\$body\$;/,/create or replace function public\.get_game_play_stats[\s\S]*?\$function\$;/])await suite(stmt(prior,re));
   for(const re of [/create or replace function public\.lab_monthly_game_plays_v1[\s\S]*?\$body\$;/,/create function lab_ranking_private\.play_summary_v1[\s\S]*?\$body\$;/,/create function public\.lab_play_summary_v1[\s\S]*?\nend;/,/revoke all on function lab_ranking_private\.play_summary_v1[^;]*;/,/grant execute on function lab_ranking_private\.play_summary_v1[^;]*;/,/revoke all on function public\.lab_play_summary_v1[^;]*;/,/grant execute on function public\.lab_play_summary_v1[^;]*;/])await suite(stmt(sum,re));
   await suite(await read(fixture+'lab-dedicated-start-v3/20261204_santa_play_stats_v1.sql'));
   await suite(await read(fixture+'lab-dedicated-start-v3/20261207_santa_start_window_v1.sql'));
   await suite(await read(base+prefix+'lab-dedicated-start-receipts-v3-guarded.sql'));
   await suite(await read('./fixtures/kamereoru-period-v1/fixture-legacy-normal.sql'));
   await suite(await read('./fixtures/kamereoru-period-v1/fixture-legacy-ta.sql'));
   await suite(await read('./fixtures/kamereoru-period-v1/kamereoru-anonymous-launch-batch-v1.sql'));
   await assert.rejects(suite(ownSql),/Exact post-#129/); await suite('rollback');
   await suite(await read(base+prefix+'sabasaba-anonymous-start-batch-v1.sql'));
   await suite(await read(base+prefix+'sabasaba-lab-readers-v1.sql'));
   await suite(await read(base+prefix+'tomatoku-lab-readers-v1.sql'));

   const {today,tomorrow,yesterday,eight,forty}=await row("select d::text as today,(d+1)::text as tomorrow,(d-1)::text as yesterday,(d-8)::text as eight,(d-40)::text as forty from (select (now() at time zone 'Asia/Tokyo')::date d)s");
   const jst=d=>d+'T00:00:00+09:00';
   await suite("insert into public.games(game_slug,is_active) values ('chameleol',true),('fixture_other',true)");
   await rows("insert into private.game_play_sessions values ('fixture_other','Other',$1,now()-interval '1 millisecond')",[uid(60)]);
   await suite("insert into private.kamereoru_bests values ('Player'); insert into private.kamereoru_ta_bests values ('Player'),('TaOnly')");
   await rows('select private.kamereoru_launch($1,false,null,null,$2)',[uid(1),V]);
   await rows("select private.kamereoru_ta_launch($1,null,false,null,'all',$2)",[uid(11),V]);
   await rows('insert into private.kamereoru_starts values($1,$2,decode(\'00\',\'hex\'),\'accepted\',null)',[uid(29),uid(3)]);
   await rows("select private.kamereoru_launch($1,true,$2,decode('00','hex'),$3)",[uid(3),uid(29),V]);
   await suite("select private.kamereoru_set_launch_batch_v1('chameleol',true), private.kamereoru_set_launch_batch_v1('chameleol_time_attack',true); update private.kamereoru_batch_control_v1 set first_day=(now() at time zone 'Asia/Tokyo')::date-90");
   assert.equal((await send(N,1,[[1,yesterday],[2,yesterday],[4,forty]])).acceptedThrough,3);
   assert.equal((await send(T,1,[[11,yesterday],[12,eight]])).acceptedThrough,2);
   assert.equal((await send(N,1,[[1,yesterday],[2,yesterday],[4,forty]])).acceptedThrough,3);
   // Faulty/preexisting evidence must not project a ranked row or an orphan.
   await rows("insert into private.kamereoru_batch_ownership_v1 values ($1,'chameleol',$3,null,$4,true),($2,'chameleol',$3,null,$4,true)",[uid(3),uid(88),V,forty]);
   const timestamps=()=>rows("select launch_id,received_at as at from private.kamereoru_launches union all select launch_id,started_at from private.kamereoru_ta_launches order by launch_id");
   const original=await timestamps();
   const before=await totals();const monthly=await month();const todayBefore=await period(jst(today),jst(tomorrow));
   assert.equal(before[0],2);assert.equal(before[1],6);
   assert.equal(monthly[N],4);assert.equal(todayBefore[N],4);
   await suite(ownSql);
   assert.deepEqual(await totals(),before);
   assert.deepEqual(await month(),monthly);
   assert.deepEqual(await period(jst(today),jst(tomorrow)),todayBefore);
   await assert.rejects(asAnon(()=>rows('select * from lab_ranking_private.kamereoru_original_guest_days_v1')),{code:'42501'});
   await suite('update lab_ranking_private.kamereoru_batch_period_control_v1 set read_original_day=true');
   assert.deepEqual(await timestamps(),original);
   assert.deepEqual(await totals(),[before[0],before[1],before[2]-3,before[3]-2,before[4]-1]);
   assert.equal((await month())[N],monthly[N]-1);
   assert.equal((await month()).fixture_other,monthly.fixture_other);
   assert.equal((await period(jst(today),jst(tomorrow)))[N],2);
   assert.equal((await period(jst(yesterday),jst(today)))[N],1);
   assert.equal((await period(jst(forty),jst(yesterday)))[N],1);
   assert.deepEqual(await period(jst(eight),jst(eight)),{});
   assert.equal((await rows('select count(*)::int as n from lab_ranking_private.kamereoru_original_guest_days_v1'))[0].n,3);
   // Stop new intake without moving previously accepted dates back to the receive day.
   // Roll back this isolated scenario so the default-off reversal below remains independent.
   await suite('begin');
   try {
     const keptTotals=await totals(), keptMonth=await month();
     const keptYesterday=await period(jst(yesterday),jst(today));
     const gate=async (accepting)=>(await row("select private.kamereoru_set_launch_batch_v1($1,$2) as ok",[N,accepting])).ok;
     assert.equal(await gate(false),true);
     const paused=await send(N,4,[[14,yesterday]]);
     assert.equal(paused.status,'disabled');
     assert.equal(paused.acceptedThrough,3);
     assert.deepEqual(await totals(),keptTotals);
     assert.deepEqual(await month(),keptMonth);
     assert.deepEqual(await period(jst(yesterday),jst(today)),keptYesterday);
     assert.equal((await send(T,1,[[11,yesterday],[12,eight]])).acceptedThrough,2,
       'pausing normal intake does not change the time-attack watermark');
     assert.equal(await gate(true),true);
     assert.equal((await send(N,4,[[14,yesterday]])).acceptedThrough,4);
     assert.equal((await send(N,4,[[14,yesterday]])).acceptedThrough,4);
     assert.equal((await totals())[1],keptTotals[1]+1);
     assert.equal((await month())[N],keptMonth[N]+1);
     assert.equal((await period(jst(yesterday),jst(today)))[N],keptYesterday[N]+1);
   } finally {await suite('rollback');}
   await assert.rejects(suite(ownSql),/Exact post-#129/);await suite('rollback');
   await suite('update lab_ranking_private.kamereoru_batch_period_control_v1 set read_original_day=false');
   assert.deepEqual(await totals(),before);
 } finally{await db.close();}
});
