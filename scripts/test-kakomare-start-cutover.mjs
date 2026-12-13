// Node 24, Lab checkout 52f62dc363f32f2e57e28c51e4abbea6d782034c (PGlite 0.3.14)
// node scripts/test-kakomare-start-cutover.mjs . /path/to/kakomare-1467b5e8
// No secrets, live endpoint, or production settings. Boundary reproducer, not a migration.
import {PGlite} from '@electric-sql/pglite';
import {stripTypeScriptTypes} from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const pins={
  "game/src/app/AppController.ts": "b75fa4a96bcf7a9b2595ad2e80d0d0804c839b98eba1cc18e98990522fb7e225",
  "game/src/services/RankingRunStore.ts": "6fc9446764ed88957b66967048aea2f3ff6fe14c414d9f7c8d241ca6e697f0a6",
  "game/src/services/RankingClient.ts": "a32b4517ca2c4166594edfc6476b79da3988f60f3665f5245730bd2dd56c69f1",
  "game/src/data/competitiveRules.ts": "a759c51b530e1e9ab600669c0dd6bd19478e08f4b080d92e804025bdb40661ef",
  "game/src/data/rankingConfig.ts": "20df3d51922e77d5e20a06e69f4201bfa72a38615f478d251bffb995e4a4a658",
  "game/ranking-manifest.json": "c9765ee4643bbf7e452e6f5490bd540b74519fde87eefce7d15a8ad1b7c57f13",
  "lab/play-start.js": "09e071c3a4531414871286fc531e19e44263128d77d72ac1582c86e7a90f0eba",
  "lab/scripts/fixtures/lab-batch-foundation.sql": "d557ba22d4e7529f1dc4c475aee398a4b09b67ad6b9f1a6eb22d9ca048b8bb99",
  "lab/docs/chameleonjp-lab/sql/lab-counted-starts-v1.sql": "ff9290659cc6752936eb081296b82a8bc1e44f0eb33e0732d032b73f2b2df25e",
  "lab/docs/chameleonjp-lab/sql/20261130_lab_play_summary_v1.sql": "ed3e3ce9e5523f7cf03dda212d96e75899a50cd61fdc3ca7af4cb00c08522593",
  "lab/docs/chameleonjp-lab/sql/20261013202016_restore_legacy_play_count_ranking.sql": "73eb054d01c9de1cd0ad608439eb733e79e61c8b18a7587fc81ee0827a31e853",
  "lab/docs/chameleonjp-lab/sql/20260829065129_ranking_start_idempotency_v1.sql": "f3027af3dd6cb59bc7dcaa425c199724125b19befd49b7a945997946b8332f2c"
};
assert.equal(process.argv.length,4,'expected Lab root and Kakomare root');
const files={};
for(const [path,pin] of Object.entries(pins)){
  const bytes=readFileSync(join(process.argv[path.startsWith('game/')?3:2],path.slice(path.indexOf('/')+1)));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),pin,path);
  files[path]=bytes.toString();
}
const sql=name=>files['lab/docs/chameleonjp-lab/sql/'+name+'.sql'];
const db=new PGlite();
try{
  await db.exec(files['lab/scripts/fixtures/lab-batch-foundation.sql']);
  // Minimal dependencies only. Normalization is identity for the synthetic ASCII name.
  await db.exec(`
    drop function private.get_game_player_counts_v1(text);
    alter table public.games add column submission_mode text;
    insert into public.games values('kakomare',true,'shared');
    create table public.players(normalized_name text primary key,display_name text,created_at timestamptz,last_played_at timestamptz);
    create table public.game_scores(normalized_name text,display_name text,game_slug text,play_count int,first_score int,best_score int,updated_at timestamptz,ranking_status text);
    alter table private.game_play_sessions add column display_name text, add column client_version text, add column result_type text,
      add column reached_wave int, add column score int, add column created_at timestamptz, add column updated_at timestamptz;
    create function public.normalize_player_name(text) returns text language sql as 'select $1';
  `);
  for(const file of ['20260829065129_ranking_start_idempotency_v1','20261013202016_restore_legacy_play_count_ranking','lab-counted-starts-v1','20261130_lab_play_summary_v1']) await db.exec(sql(file));
  for(const variant of ['steady','disabled','between','parked','missing-config','missing-counter']) await run(variant);
} finally {await db.close();}

// PGlite may use a millisecond-resolution wall clock. Compare DB timestamps
// across fresh transactions rather than assuming that a fixed sleep was long enough.
async function afterReceipts() {
  for(let n=0;n<100;n++){
    const {rows}=await db.query(`select now() > max(started_at) as past from (
      select started_at from private.game_play_sessions
      union all select started_at from private.lab_counted_starts_v1
    ) receipts`);
    if(rows[0].past)return;
    await new Promise(r=>setTimeout(r,1));
  }
  assert.fail('database clock did not advance beyond the accepted receipts');
}

async function run(variant) {
  await db.exec('truncate private.lab_counted_starts_v1, private.lab_counted_start_modes_v1, private.game_play_sessions, public.players');
  const enable=async()=>assert.equal((await db.query("select private.enable_lab_counted_starts_v1('kakomare') as ok")).rows[0].ok,true);
  if(!['between','parked','disabled'].includes(variant))await enable();
  const named=[],common=[],faults=[],disk=new Map();
  let tick,seq=0,clock=Date.now(),lost=false;
  const configured=variant!=='missing-config';
  const storage={get length(){return disk.size},key:i=>[...disk.keys()][i]??null,
    getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)};
  const ctx=vm.createContext({
    location:{origin:'https://chameleonjp.com',hostname:'chameleonjp.com'},
    manifest:JSON.parse(files['game/ranking-manifest.json']),
    __KAKOMARE_RANKING__:configured?{endpoint:'https://unrouted.invalid',publishableKey:'fixture'}:undefined,
    isLocalTestHost:()=>false,localStorage:storage,
    crypto:{randomUUID:()=> '10000000-0000-4000-8000-'+String(++seq).padStart(12,'0')},
    Date:class extends Date {static now(){return clock}},
    navigator:{onLine:true},document:{visibilityState:'visible'},AbortController,DOMException,
    setTimeout:()=>0,clearTimeout:()=>{},element:()=>({dataset:{},append(){}}),t:s=>s,
    runStageIsCompatible:()=>true,isValidPlayerName:()=>true,
    fetch:async (url,opts)=>{
      try{
        const p=JSON.parse(opts.body);
        assert.equal(opts.method,'POST');assert.equal(p.p_game_slug,'kakomare');
        const request=async(q,args)=>db.transaction(async tx=>{
          await tx.exec('set local role anon');
          return (await tx.query('select public.'+q+' as reply',args)).rows[0].reply;
        });
        if(url==='https://unrouted.invalid/rest/v1/rpc/start_game_play_v1'){
          assert.equal(p.p_display_name,'Alice');assert.equal(p.p_client_version,'kakomare-web-v9');
          const r=await request('start_game_play_v1($1,$2,$3,$4)',[p.p_start_id,p.p_display_name,p.p_game_slug,p.p_client_version]);
          assert.equal(r.accepted,true);named.push(r);
          return named.length===1?Response.json({}, {status:503}):Response.json(r);
        }
        assert.ok(url.endsWith('/rest/v1/rpc/lab_record_play_start_v1'));
        assert.deepEqual(Object.keys(p).sort(),['p_game_slug','p_play_id']);
        const r=await request('lab_record_play_start_v1($1,$2)',[p.p_play_id,p.p_game_slug]);
        common.push([p.p_play_id,r]);
        if(r && !lost){lost=true;return Response.json({}, {status:503});}
        return Response.json(r);
      }catch(e){faults.push(e);throw e;}
    }
  });
  // Actual V1 queue; no IndexedDB or batch. All network functions are replaced.
  vm.runInContext(files['lab/play-start.js'].replace(/^export /gm,'')+
    '\n;globalThis.queue={recordPlayStart,drainLegacy,legacy,get due(){return legacyCooldown.due}};',ctx);
  ctx.window={setInterval:fn=>{tick=fn;return 1}};
  ctx.loadCounter=()=>variant==='missing-counter'?Promise.reject(Error('blocked module')):Promise.resolve(ctx.queue);
  const app=files['game/src/app/AppController.ts'];
  const excerpt=(a,b)=>{const i=app.indexOf('  private '+a+'('),j=app.indexOf('  private '+b+'(',i);assert.ok(i>0&&j>i);return app.slice(i,j)};
  const methods=excerpt('createRankingContext','settingsView')+excerpt('startStage','renderBattle');
  const types=['data/competitiveRules','data/rankingConfig','services/RankingClient','services/RankingRunStore']
    .map(f=>files['game/src/'+f+'.ts'].replace(/^import [\s\S]*?;\n/gm,'').replace(/^export /gm,'')).join('\n');
  const code=types+'\nclass Game {\n'+methods.replace('import(/* @vite-ignore */ playCounterUrl)','loadCounter()')+'\n}\nObject.assign(globalThis,{Game,RankingRunStore});';
  vm.runInContext(stripTypeScriptTypes(code,{mode:'transform'}),ctx);
  const harness=checkpoint=>Object.assign(new ctx.Game(),{
    state:{save:{profile:{name:'Alice'},statistics:{playCount:0}}},
    audio:{start(){},cue(){}},root:{append(){}},addNotice(){},clearCountdown(){tick=null},
    runLifecycle:{active:false,start:()=>true},runSaveService:{load:()=>({data:checkpoint})},
    rankingRunStore:new ctx.RankingRunStore({storage}),
    commitSave(save){this.state.save=save},render(scene){this.scene=scene;if(scene==='countdown') this.renderCountdown()}
  });
  const g=harness();g.startStage('endless');tick();tick();
  assert.equal(seq,0);tick();assert.equal(g.scene,'battle');assert.equal(g.state.save.statistics.playCount,1);
  await g.activeRankingContext.start;
  await new Promise(r=>setImmediate(r));assert.deepEqual(faults,[]);
  const hasCounter=variant!=='missing-counter';
  assert.equal(ctx.queue.legacy.size,+hasCounter);
  assert.equal(named.length,+configured);assert.equal(common.length,0);
  const checkpoint={rankingRunId:g.activeRankingContext.record.id,stageId:'endless'};
  const prior=seq;
  for(let n=0;n<2;n++){
    const restored=harness(checkpoint);
    restored.resumeSavedRun();
    const result=await restored.activeRankingContext.start;
    assert.equal(restored.scene,'battle');assert.equal(seq,prior);
    if(configured)assert.equal(result.session?.playId,named[0].play_id);
  }
  assert.deepEqual(faults,[]);
  assert.equal(named.length,configured?2:0);
  if(configured){
    assert.equal(named[0].duplicate,false);assert.equal(named[1].duplicate,true);
    assert.equal(named[0].start_id,named[1].start_id);
  }
  if(variant==='parked'){
    clock=ctx.queue.due;
    await ctx.queue.drainLegacy(false);
    assert.deepEqual(faults,[]);assert.equal(common.length,1);
    assert.equal(common[0][1],false);
    const kept=ctx.queue.legacy.get(common[0][0]);
    assert.ok(kept.retryNotBefore>clock);
    const key='chameleonjp-lab:play-start-retained:v2:'+kept.id;
    assert.deepEqual(JSON.parse(disk.get(key)),{...kept});
  }
  if(variant==='between'||variant==='parked'){
    // Ensure an unambiguous boundary, not a same-millisecond tie.
    await afterReceipts();await enable();
  }
  if(hasCounter){
    const first=common.length;
    for(let i=0;i<2;i++){
      const row=[...ctx.queue.legacy.values()][0];
      clock=Math.max(ctx.queue.due,row.retryNotBefore??0)-1;
      await ctx.queue.drainLegacy(false);assert.equal(common.length,first+i);
      clock++;await ctx.queue.drainLegacy(false);assert.deepEqual(faults,[]);
      assert.equal(common.length,first+i+1);
      assert.equal(ctx.queue.legacy.size,i===0||variant==='disabled'?1:0);
      if(variant==='disabled')break;
    }
    assert.equal(common[first][1],variant!=='disabled');
    assert.equal(new Set(common.map(row=>row[0])).size,1);
    if(variant!=='disabled')assert.deepEqual(common[first],common[first+1]);
    if(configured)assert.ok(![named[0].start_id,named[0].play_id].includes(common[0][0]));
  }
  await afterReceipts();
  const row=(await db.query(`select (select count(*) from private.game_play_sessions)::int as sessions,
    (select count(*) from private.lab_counted_starts_v1)::int as receipts,
    total_plays::int as lifetime, last_7_plays::int as week,last_30_plays::int as month
    from public.lab_play_summary_v1()`)).rows[0];
  const overlap=['between','parked'].includes(variant);
  if(overlap){
    const gate=await db.query(`select legacy_play_count::int as frozen, s.started_at < m.enabled_at as earlier,
          c.started_at >= m.enabled_at as later
      from private.lab_counted_start_modes_v1 m
      join private.game_play_sessions s using (game_slug)
      join private.lab_counted_starts_v1 c using (game_slug)`);
    assert.deepEqual(gate.rows,[{frozen:1,earlier:true,later:true}]);
  }
  // Expected defects on these pins, not desired counts or permission to enable.
  const total=overlap?2:variant==='missing-counter'?0:1;
  assert.deepEqual(row,{sessions:+configured,receipts:+(hasCounter&&variant!=='disabled'),lifetime:total,week:total,month:total});
  console.log(variant, row,'retained',ctx.queue.legacy.size,'lab replies',common.map(([id,ok])=>ok));
}

