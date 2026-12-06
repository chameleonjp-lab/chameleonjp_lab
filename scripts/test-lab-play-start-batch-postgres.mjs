/** Private isolated fixture harness; it never accepts a connection string or existing cluster. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {accessSync, constants, mkdtempSync, mkdirSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn, spawnSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';

const A='11111111-1111-4111-8111-111111111111', B='22222222-2222-4222-8222-222222222222', C='33333333-3333-4333-8333-333333333333', D='44444444-4444-4444-8444-444444444444';
const E='55555555-5555-4555-8555-555555555555', F='66666666-6666-4666-8666-666666666666';
const login='fixture_owner', db='lab_play_batch_fixture';
const allowedBin=['/usr/lib/postgresql/18/bin','/usr/lib/postgresql/17/bin','/usr/lib/postgresql/16/bin','/usr/lib/postgresql/15/bin','/usr/local/bin','/usr/bin'];
function findPg(){
 for(const dir of allowedBin)try{for(const f of ['initdb','pg_ctl','psql'])accessSync(join(dir,f),constants.X_OK);return dir;}catch{}
}
const bin=findPg(), isRoot=process.getuid?.()===0;
const pgOptIn=process.env.LAB_RUN_ISOLATED_BATCH_PG==='1';
const pgEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^PG/i.test(k)&&!['DATABASE_URL','SUPABASE_DB_URL','LD_PRELOAD','LD_LIBRARY_PATH'].includes(k)));
Object.assign(pgEnv,{LC_ALL:'C',TZ:'UTC'});
function checked(cmd,args,extra={}) {
 const out=spawnSync(join(bin,cmd),args,{env:pgEnv,encoding:'utf8',timeout:15_000,...extra});
 if(out.error||out.status!==0)throw new Error(`${cmd} failed: ${out.error?.message??out.status} ${out.stderr||''}`);
 return out.stdout.trim();
}
function newCluster(){
 const root=mkdtempSync(join(tmpdir(),'lab-batch-pg-')), socket=join(root,'socket'), data=join(root,'data');
 // pg_ctl passes its server options through a shell, so use only plain path characters.
 if(!/^\/[A-Za-z0-9_./-]+$/.test(socket))throw new Error('invalid fixture socket path');
 mkdirSync(socket,{mode:0o700});
 let started=false;
 const args=(name)=>['-X','-qAt','-v','ON_ERROR_STOP=1','-h',socket,'-p','54491','-U',login,'-d',name];
 const psql=(input,name=db)=>checked('psql',args(name),{input});
 function cleanup(){
  if(started)checked('pg_ctl',['-D',data,'-w','-t','10','-m','immediate','stop']);
  // Retain this isolated cluster directory for review. Never recursively remove it.
 }
 try{
  checked('initdb',['-D',data,'--username='+login,'--auth-local=trust','--auth-host=reject','--encoding=UTF8','--no-locale']);
  // The socket is in a private 0700 directory; empty listen_addresses disables TCP.
  checked('pg_ctl',['-D',data,'-l',join(root,'postgres.log'),'-w','-t','10','-o',`-c listen_addresses='' -c unix_socket_directories='${socket}' -c port=54491`,'start']);
  started=true;
  psql('CREATE DATABASE '+db+';', 'postgres');
  return {psql,cleanup,connect:()=>fixtureClient(spawn(join(bin,'psql'),args(db),{env:pgEnv,stdio:['pipe','pipe','pipe']}))};
 }catch(e){ cleanup();throw e; }
}
// Interactive psql sessions keep an explicit transaction alive between queries.
function fixtureClient(p) {
 const marker='count-fixture-query-end';
 let pending, exited=false, stderr='';
 const lines=createInterface({input:p.stdout});
 function settle(err,result) {
  if(!pending)return;
  const {timer,resolve,reject}=pending;
  pending=undefined;
  clearTimeout(timer);
  if(err)reject(err);else resolve(result);
 }
 function rejectClosed(err){
  settle(err instanceof Error?err:new Error('isolated psql closed: '+stderr));
 }
 const closed=new Promise(resolve=>p.once('close',()=>{
  exited=true;
  rejectClosed();
  lines.close();
  resolve();
 }));
 p.on('error',rejectClosed);
 p.stdin.on('error',rejectClosed);
 p.stderr.setEncoding('utf8').on('data',s=>{stderr=(stderr+s).slice(-4096);});
 lines.on('line',line=>{
  if(!pending)return;
  if(line===marker)settle(null,pending.rows.join('\n'));
  else pending.rows.push(line);
 });
 return {
  query(sql,timeoutMs=8000){
   assert.ok(!exited&&!pending,'one pending query per live fixture client');
   const reply=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{
     settle(new Error('isolated psql query timed out'));
     p.kill('SIGKILL');
    },timeoutMs);
    pending={resolve,reject,timer,rows:[]};
    p.stdin.write(sql+"\nSELECT '"+marker+"';\n");
   });
   // The blocked query can fail while the observer is still polling.
   void reply.catch(()=>{});
   return reply;
  },
  async close(){
   if(!exited)p.kill('SIGKILL');
   const stopped=await Promise.race([closed.then(()=>true),delay(2000,false,{ref:false})]);
   assert.equal(stopped,true,'fixture psql child did not close');
  },
 };
}


const source = name => {
  try {return readFileSync(new URL('../docs/chameleonjp-lab/sql/'+name,import.meta.url),'utf8');}
  catch(e){if(e.code!=='ENOENT')throw e;return readFileSync(new URL('./'+name,import.meta.url),'utf8');}
};
const fixtureSQL="\n    create role anon; create role authenticated; create role service_role;\n    create schema private; create schema ikagetto_ranking_private; create schema inubo_ranking_private;\n    create schema jungle_gym_ranking; create schema medjed_ranking_private; create schema songen3_online_ranking;\n    create table public.games(game_slug text primary key,is_active boolean);\n    create table private.game_play_sessions(game_slug text, normalized_name text, play_id uuid, started_at timestamptz);\n    create table public.score_runs(game_slug text, normalized_name text, play_id uuid, created_at timestamptz);\n    create table public.game_play_events(game_slug text, normalized_name text, play_id text, result_type text, created_at timestamptz);\n    create table ikagetto_ranking_private.runs(mode text, started_at timestamptz);\n    create table inubo_ranking_private.runs(run_id integer, started_at timestamptz);\n    create table inubo_ranking_private.guest_starts(like inubo_ranking_private.runs);\n    create table private.kamereoru_launches(received_at timestamptz);\n    create table jungle_gym_ranking.runs(started_at timestamptz);\n    create table medjed_ranking_private.runs(started_at timestamptz);\n    create table songen3_online_ranking.events(kind text, started_at_ms bigint);\n    create table private.sabasaba_run_sessions(game_slug text, started_at timestamptz);\n    create table private.tomatoku_runs_v1(like private.sabasaba_run_sessions);\n    create table private.faitofuraito_guest_plays_v1(like private.sabasaba_run_sessions);\n    create table private.iroate_guest_plays_v1(started_at timestamptz);\n    create table private.ironarabe_guest_plays_v1(started_at timestamptz);\n    create table private.takkeu_guest_plays_v1(started_at timestamptz);\n  \n-- The dated-play tables come from the monthly-games fixture. Stand in for\n-- game-owned leaderboards and lifetime counters, which have separate contracts.\ncreate schema lab_ranking_private;\ngrant usage on schema lab_ranking_private to anon, authenticated;\ncreate table private.kamereoru_ta_launches(started_at timestamptz);\ncreate table private.kamereoru_bests(display_name text);\ncreate table private.kamereoru_ta_bests(display_name text);\ncreate table ikagetto_ranking_private.best_scores(display_name text);\ncreate table inubo_ranking_private.best(display_name text);\ncreate table jungle_gym_ranking.bests(display_name text);\ncreate table medjed_ranking_private.bests(display_name text);\nalter table songen3_online_ranking.events add column display_name text;\ncreate function private.get_game_player_counts_v1(text) returns table(display_name text,play_count integer) language sql as $fixture$ select null::text,null::integer where false $fixture$;\n\ncreate function public.get_faitofuraito_play_stats_v1(text) returns table(total_play_count bigint)\nlanguage sql as $$ select 0::bigint $$;\ncreate function public.get_inubo_play_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 3::bigint $$;\ncreate function public.junglegym_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 0::bigint $$;\ncreate function public.medjed_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 0::bigint $$;\ncreate function public.songen3_online_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 0::bigint $$;\ncreate function public.ikagetto_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 9::bigint $$;\n";
const day="(statement_timestamp() at time zone 'Asia/Tokyo')::date";
const call=(id,slug,n)=>`SELECT public.lab_record_play_start_batch_v1('${id}', '${slug}', ${day}, ${n})::text;`;
const skip=!pgOptIn?'opt-in only: LAB_RUN_ISOLATED_BATCH_PG=1':!bin?'local PostgreSQL binaries unavailable':isRoot?'initdb refuses root':false;
test('concurrent transactions do not queue behind hot mode; replay credits once', {skip}, async()=>{
 const x=newCluster(), clients=[];
 try {
   assert.equal(x.psql('show listen_addresses;'),'');
   assert.equal(x.psql('show default_transaction_isolation;'),'read committed');
   const install=[fixtureSQL,...['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql'].map(source)].join('\n');
   x.psql(install);
   x.psql(`insert into public.games values ('fixture_normal',true),('fixture_hard',true);
     select private.enable_lab_counted_starts_v1('fixture_normal');select private.enable_lab_counted_starts_v1('fixture_hard');
     select private.set_lab_play_batch_v1('fixture_normal',true);select private.set_lab_play_batch_v1('fixture_hard',true);`);
   const [a,b]=[x.connect(),x.connect()];clients.push(a,b);
   assert.equal(JSON.parse(await a.query('begin;\n'+call(A,'fixture_normal',18))).accepted_total,18);
   const same=JSON.parse(await b.query(call(A,'fixture_normal',22),3000));
   assert.deepEqual(same,{status:'retry',accepted_total:null,retry_after_seconds:2});
   assert.equal(JSON.parse(await b.query(call(B,'fixture_hard',4),3000)).accepted_total,4);
   assert.equal(await a.query('commit;'),'');
   assert.equal(JSON.parse(await b.query(call(A,'fixture_normal',22))).accepted_total,22);
   assert.equal(JSON.parse(await b.query(call(A,'fixture_normal',20))).accepted_total,22);
   assert.equal(x.psql("select sum(play_count) from private.lab_play_batch_days_v1 where game_slug='fixture_normal';"),'22');
   assert.equal(x.psql("select sum(play_count) from private.lab_play_batch_days_v1 where game_slug='fixture_hard';"),'4');
 } finally {
   try {await Promise.all(clients.map(c=>c.close()));} finally {x.cleanup();}
 }
});

