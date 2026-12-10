/** Private isolated fixture harness; it never accepts a connection string or existing cluster. */
import test from 'node:test';
import {runBatchTiming, runBatchContention} from './batch-timing.mjs';
import {runInuboNative} from './inubo-start-fixture.mjs';
import assert from 'node:assert/strict';
import {accessSync, constants, mkdtempSync, mkdirSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn, spawnSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';
import {validateRoute} from './test-common-start-postgres.mjs';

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

const hasContainer=process.env.START_TEST_CONTAINER !== undefined;
const ciDb='start_batch_fixture';

function newContainerCluster(){
 // Exact route validation used by the existing START adversarial suite.
 assert.equal(process.env.GITHUB_ACTIONS,'true','GitHub Actions required for service reuse');
 const container=validateRoute(process.env,process.argv.slice(2));
 const childEnv={PATH:'/usr/bin:/bin',LANG:'C.UTF-8'};
 const docker='/usr/bin/docker';
 const guard=(args, input='')=>{
  const out=spawnSync(docker,args,{env:childEnv,input,encoding:'utf8',timeout:15_000,maxBuffer:1024*1024});
  assert.ifError(out.error); assert.equal(out.status,0,out.stderr);
  return out.stdout.trim();
 };
 // Do not dump docker inspect environment metadata; only project known values.
 const format='{{.Config.Image}}|{{len .HostConfig.PortBindings}}|{{.State.Running}}|{{range .Config.Env}}{{if eq . "POSTGRES_DB=start_fixture"}}fixture{{end}}{{end}}';
 assert.equal(guard(['inspect','--type','container','--format',format,container]),'postgres:17|0|true|fixture',
              'expected ephemeral unexposed PostgreSQL 17 START service');
 const makeArgs=dbName=>{
  assert.ok(dbName==='start_fixture'||dbName===ciDb||dbName==='inubo_batch_fixture');
  return ['exec','-i',container,'env','-i','PATH=/usr/local/bin:/usr/bin:/bin',
    'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-h','/var/run/postgresql','-p','5432','-U','postgres','-d',dbName];
 };
 const prefix="set statement_timeout='12s';set lock_timeout='8s';set idle_in_transaction_session_timeout='20s';\n";
 const bootstrap=s=>guard(makeArgs('start_fixture'),prefix+s);
 assert.equal(bootstrap("select current_database()='start_fixture' and current_setting('server_version_num')::int/10000=17 and inet_server_addr() is null;"),'t');
 // Existing suite runs first, providing these isolated non-login roles.
 assert.equal(bootstrap("select count(*) from pg_roles where rolname in ('anon','authenticated','service_role') and not rolcanlogin and not rolsuper and not rolcreatedb and not rolcreaterole and not rolreplication and not rolbypassrls and not rolinherit;"),'3');
 assert.equal(bootstrap("select count(*) from pg_auth_members where member in (select oid from pg_roles where rolname in ('anon','authenticated','service_role'));"),'0');
 assert.equal(bootstrap("select count(*) from pg_database where datname='start_batch_fixture';"),'0','fixture database must be fresh');
 bootstrap('create database start_batch_fixture template template0;');
 const psql=input=>guard(makeArgs(ciDb),prefix+input);
 assert.equal(psql("select current_database()='start_batch_fixture' and current_setting('server_version_num')::int/10000=17 and inet_server_addr() is null;"),'t');
 assert.equal(psql("select count(*) from pg_namespace where nspname in ('private','lab_ranking_private');"),'0');
 const verifyInubo = () => runInuboNative({bootstrap,run:input=>guard(makeArgs('inubo_batch_fixture'),prefix+input)});
 return {psql,verifyInubo,existingFixtureRoles:true,cleanup(){/* disposable service is torn down by Actions */},
   connect:()=>fixtureClient(spawn(docker,makeArgs(ciDb),{env:childEnv,stdio:['pipe','pipe','pipe']}))
 };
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
   if(!exited&&!p.stdin.writableEnded)p.stdin.end('ROLLBACK;\n\\q\n');
   if(await Promise.race([closed.then(()=>true),delay(1000,false,{ref:false})]))return;
   if(!exited)p.kill('SIGKILL');
   assert.equal(await Promise.race([closed.then(()=>true),delay(2000,false,{ref:false})]),true,'fixture psql child did not close');
  },
 };
}


const source = name => {
  try {return readFileSync(new URL('../docs/chameleonjp-lab/sql/'+name,import.meta.url),'utf8');}
  catch(e){if(e.code!=='ENOENT')throw e;return readFileSync(new URL('./'+name,import.meta.url),'utf8');}
};
const fixtureSQL="\n    create role anon; create role authenticated; create role service_role;\n    create schema private; create schema ikagetto_ranking_private; create schema inubo_ranking_private;\n    create schema jungle_gym_ranking; create schema medjed_ranking_private; create schema songen3_online_ranking;\n    create table public.games(game_slug text primary key,is_active boolean);\n    create table private.game_play_sessions(game_slug text, normalized_name text, play_id uuid, started_at timestamptz);\n    create table public.score_runs(game_slug text, normalized_name text, play_id uuid, created_at timestamptz);\n    create table public.game_play_events(game_slug text, normalized_name text, play_id text, result_type text, created_at timestamptz);\n    create table ikagetto_ranking_private.runs(mode text, started_at timestamptz);\n    create table inubo_ranking_private.runs(run_id integer, started_at timestamptz);\n    create table inubo_ranking_private.guest_starts(like inubo_ranking_private.runs);\n    create table private.kamereoru_launches(received_at timestamptz);\n    create table jungle_gym_ranking.runs(started_at timestamptz);\n    create table medjed_ranking_private.runs(started_at timestamptz);\n    create table songen3_online_ranking.events(kind text, started_at_ms bigint);\n    create table private.sabasaba_run_sessions(game_slug text, started_at timestamptz);\n    create table private.tomatoku_runs_v1(like private.sabasaba_run_sessions);\n    create table private.faitofuraito_guest_plays_v1(like private.sabasaba_run_sessions);\n    create table private.iroate_guest_plays_v1(started_at timestamptz);\n    create table private.ironarabe_guest_plays_v1(started_at timestamptz);\n    create table private.takkeu_guest_plays_v1(started_at timestamptz);\n  \n-- The dated-play tables come from the monthly-games fixture. Stand in for\n-- game-owned leaderboards and lifetime counters, which have separate contracts.\ncreate schema lab_ranking_private;\ngrant usage on schema lab_ranking_private to anon, authenticated;\ncreate table private.kamereoru_ta_launches(started_at timestamptz);\ncreate table private.kamereoru_bests(display_name text);\ncreate table private.kamereoru_ta_bests(display_name text);\ncreate table ikagetto_ranking_private.best_scores(display_name text);\ncreate table inubo_ranking_private.best(display_name text);\ncreate table jungle_gym_ranking.bests(display_name text);\ncreate table medjed_ranking_private.bests(display_name text);\nalter table songen3_online_ranking.events add column display_name text;\ncreate function private.get_game_player_counts_v1(text) returns table(display_name text,play_count integer) language sql as $fixture$ select null::text,null::integer where false $fixture$;\n\ncreate function public.get_faitofuraito_play_stats_v1(text) returns table(total_play_count bigint)\nlanguage sql as $$ select 0::bigint $$;\ncreate function public.get_inubo_play_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 3::bigint $$;\ncreate function public.junglegym_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 0::bigint $$;\ncreate function public.medjed_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 0::bigint $$;\ncreate function public.songen3_online_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 0::bigint $$;\ncreate function public.ikagetto_stats_v1() returns table(total_play_count bigint)\nlanguage sql as $$ select 9::bigint $$;\n";
let fixedDay;
const day="(statement_timestamp() at time zone 'Asia/Tokyo')::date";
const call=(id,slug,n)=>`SELECT public.lab_record_play_start_batch_v1('${id}', '${slug}', '${fixedDay}'::date, ${n})::text;`;
const skip=hasContainer?false:!pgOptIn?'opt-in only: LAB_RUN_ISOLATED_BATCH_PG=1':!bin?'local PostgreSQL binaries unavailable':isRoot?'initdb refuses root':false;
test('concurrent transactions do not queue behind hot mode; replay credits once', {skip}, async()=>{
 const x=hasContainer?newContainerCluster():newCluster(), clients=[];
 try {
   if (hasContainer) console.log(JSON.stringify(x.verifyInubo()));
   if(!hasContainer)assert.equal(x.psql('show listen_addresses;'),'');
   assert.equal(x.psql('select inet_server_addr() is null;'),'t');
   assert.equal(x.psql('show default_transaction_isolation;'),'read committed');
   const foundation=x.existingFixtureRoles?fixtureSQL.replace('create role anon; create role authenticated; create role service_role;', ''):fixtureSQL;
   const install=[foundation,...['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql','lab-play-start-batch-v1.sql'].map(source)].join('\n');
   x.psql(install);
   x.psql(`insert into public.games values ('fixture_normal',true),('fixture_hard',true);
     select private.enable_lab_counted_starts_v1('fixture_normal');select private.enable_lab_counted_starts_v1('fixture_hard');
     select private.set_lab_play_batch_v1('fixture_normal',true);select private.set_lab_play_batch_v1('fixture_hard',true);`);
   fixedDay=x.psql('select '+day+'::text;');
   assert.match(fixedDay,/^\d{4}-\d{2}-\d{2}$/);
   const [a,b]=[x.connect(),x.connect()];clients.push(a,b);
   const pids=await Promise.all([a,b].map(c=>c.query("set statement_timeout='12s';set idle_in_transaction_session_timeout='20s';select pg_backend_pid();")));
   assert.ok(pids.every(x=>/^[1-9]\d*$/.test(x)));
   assert.notEqual(pids[0],pids[1],'physical backend sessions must differ');
   assert.equal(JSON.parse(await a.query('begin;\n'+call(A,'fixture_normal',18))).accepted_total,18);
   const same=JSON.parse(await b.query(call(A,'fixture_normal',22),8000));
   assert.deepEqual(same,{status:'retry',accepted_total:null,retry_after_seconds:2});
   assert.equal(JSON.parse(await b.query(call(B,'fixture_hard',4),8000)).accepted_total,4);
   assert.equal(await a.query('commit;'),'');
   assert.equal(JSON.parse(await b.query(call(A,'fixture_normal',22))).accepted_total,22);
   assert.equal(JSON.parse(await b.query(call(A,'fixture_normal',20))).accepted_total,22);
   assert.equal(x.psql("select sum(play_count) from private.lab_play_batch_days_v1 where game_slug='fixture_normal';"),'22');
   assert.equal(x.psql("select sum(play_count) from private.lab_play_batch_days_v1 where game_slug='fixture_hard';"),'4');
   assert.equal(JSON.parse(await a.query('begin;\n'+call(C,'fixture_normal',9))).accepted_total,9);
   assert.equal(JSON.parse(await b.query(call(C,'fixture_normal',9))).status,'retry');
   assert.equal(await a.query('rollback;'),'');
   assert.equal(x.psql("select sum(play_count) from private.lab_play_batch_days_v1 where game_slug='fixture_normal';"),'22');
   assert.equal(JSON.parse(await b.query(call(C,'fixture_normal',9))).accepted_total,9);
   assert.equal(x.psql("select sum(play_count) from private.lab_play_batch_days_v1 where game_slug='fixture_normal';"),'31');
   console.log(JSON.stringify(runBatchTiming(x.psql)));
   console.log(JSON.stringify(await runBatchContention(a,b)));
   const legacyCountBefore=Number(x.psql("select count(*) from private.lab_counted_starts_v1;"));
   const legacyLockGuard=source('lab-legacy-start-lock-timeout-v1.sql');
   x.psql(legacyLockGuard);
   x.psql(legacyLockGuard); // Idempotent when the already-installed limit is identical.
   assert.equal(await a.query("begin; select 1 from private.lab_counted_start_modes_v1 where game_slug='fixture_normal' for update;"),'1');
   await b.query(`do $fixture$
   declare started timestamptz := clock_timestamp();
   begin
     begin
       perform public.lab_record_play_start_v1('${D}','fixture_normal');
       raise exception 'legacy receipt should not wait behind the held row';
     exception when lock_not_available then
       if clock_timestamp()-started > interval '2 seconds' then
         raise exception 'function lock timeout did not bound the wait';
       end if;
     end;
   end; $fixture$;`);
   assert.equal(await b.query(`select public.lab_record_play_start_v1('${E}','fixture_hard');`),'t','uncontended game remains writable while the first is blocked');
   assert.equal(await a.query('rollback;'),'');
   assert.equal(await b.query(`select public.lab_record_play_start_v1('${D}','fixture_normal');`),'t');
   assert.equal(await b.query(`select public.lab_record_play_start_v1('${D}','fixture_normal');`),'t','same UUID replays successfully');
   assert.equal(Number(x.psql("select count(*) from private.lab_counted_starts_v1;"))-legacyCountBefore,2,'successful retry contributes once and the other game is counted');
   assert.equal(x.psql(`select string_agg(game_slug, ',' order by play_id) from private.lab_counted_starts_v1 where play_id in ('${D}','${E}');`),'fixture_normal,fixture_hard');
   console.log('PASS: legacy lock timeout retains same UUID and admission, and other modes stay available in isolated PostgreSQL');

   const hot='fixture_overflow_hot', other='fixture_overflow_other';
   x.psql(`insert into public.games values ('${hot}',true),('${other}',true);
     select private.enable_lab_counted_starts_v1('${hot}');select private.enable_lab_counted_starts_v1('${other}');
     select private.set_lab_play_batch_v1('${hot}',true);select private.set_lab_play_batch_v1('${other}',true);`);
   // These calls take milliseconds; avoid the end of a real UTC minute.
   const seconds=Number(x.psql("select floor(extract(second from clock_timestamp()))::int;"));
   if(seconds>=55)await delay((61-seconds)*1000);
   fixedDay=x.psql('select '+day+'::text;');
   assert.equal(JSON.parse(await a.query('begin;\n'+call(A,hot,30))).accepted_total,30);
   const locked=JSON.parse(await b.query(call(B,hot,50)));
   assert.deepEqual(locked,{status:'retry',accepted_total:null,retry_after_seconds:2});
   assert.equal(JSON.parse(await b.query(call(F,other,7))).accepted_total,7);
   await a.query('commit;');
   for (const id of [B,C,D])assert.equal(JSON.parse(await b.query(call(id,hot,50))).accepted_total,30);
   assert.equal(JSON.parse(await b.query(call(E,hot,50))).accepted_total,0);
   assert.equal(x.psql(`select sum(play_count) from private.lab_play_batch_days_v1 where game_slug='${hot}';`),'120');
   // Move only the disposable fixture's meter between simulated minutes.
   const roll=()=>x.psql(`update private.lab_play_batch_admission_v1 set minute_start=date_trunc('minute',clock_timestamp())-interval '1 minute' where game_slug='${hot}';`);
   roll();
   for (const id of [A,B,C,D])assert.equal(JSON.parse(await b.query(call(id,hot,50))).accepted_total,50);
   assert.equal(JSON.parse(await b.query(call(E,hot,50))).accepted_total,30);
   roll();
   assert.equal(JSON.parse(await b.query(call(E,hot,50))).accepted_total,50);
   assert.equal(JSON.parse(await b.query(call(E,hot,50))).accepted_total,50);
   assert.equal(JSON.parse(await b.query(call(E,hot,23))).accepted_total,50);
   assert.equal(x.psql(`select sum(play_count) from private.lab_play_batch_days_v1 where game_slug='${hot}';`),'250');
   assert.equal(x.psql(`select sum(play_count) from private.lab_play_batch_days_v1 where game_slug='${other}';`),'7');
   console.log('PASS: two PostgreSQL backends, hot overflow 120 then 250 exactly, other mode 7, no lost or double count');

 } finally {
   try {await Promise.all(clients.map(c=>c.close()));} finally {x.cleanup();}
 }
});

