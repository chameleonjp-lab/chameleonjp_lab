// Test-only shadow. No transfer implementation and no live app import.
import assert from 'node:assert/strict';
import {createRequire,stripTypeScriptTypes} from 'node:module';
import {readFileSync,mkdtempSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const [engine,game,phase,variant]=process.argv.slice(2);
assert.ok(['node','chromium','webkit'].includes(engine));
const pins={
  "game/src/app/AppController.ts": "b75fa4a96bcf7a9b2595ad2e80d0d0804c839b98eba1cc18e98990522fb7e225",
  "game/src/services/RankingRunStore.ts": "6fc9446764ed88957b66967048aea2f3ff6fe14c414d9f7c8d241ca6e697f0a6",
  "game/src/services/RankingClient.ts": "a32b4517ca2c4166594edfc6476b79da3988f60f3665f5245730bd2dd56c69f1",
  "game/src/data/competitiveRules.ts": "a759c51b530e1e9ab600669c0dd6bd19478e08f4b080d92e804025bdb40661ef",
  "game/src/data/rankingConfig.ts": "20df3d51922e77d5e20a06e69f4201bfa72a38615f478d251bffb995e4a4a658",
  "game/ranking-manifest.json": "c9765ee4643bbf7e452e6f5490bd540b74519fde87eefce7d15a8ad1b7c57f13",
  "game/src/app/start-handoff.mjs": "0c6b228dac20402f4fd8cd85270a0acea68defe808a9cbda8c3e0939dba13ba7"
};
const files={};
for(const [name,hash] of Object.entries(pins)){
 const path=name.slice(5),data=readFileSync(join(game,path));
 assert.equal(createHash('sha256').update(data).digest('hex'),hash,path);
 files[path]=data.toString();
}
const app=files['src/app/AppController.ts'];
const excerpt=(a,b)=>{const i=app.indexOf('  private '+a+'('),j=app.indexOf('  private '+b+'(',i);assert.ok(i>0&&j>i);return app.slice(i,j)};
const methods=excerpt('createRankingContext','settingsView')+excerpt('startStage','renderBattle');
const types=['data/competitiveRules','data/rankingConfig','services/RankingClient','services/RankingRunStore']
 .map(f=>files['src/'+f+'.ts'].replace(/^import [\s\S]*?;\n/gm,'').replace(/^export /gm,'')).join('\n');
const oldHandoff=files['src/app/start-handoff.mjs'].replace(/^export /gm,'');
const env=stripTypeScriptTypes(types+'\nclass Game {\n'+methods.replace('import(/* @vite-ignore */ playCounterUrl)','loadCounter()')+'\n}',{mode:'transform'});
// Actual begin() calls the existing scoped store before awaiting the named response.
// The test uses the existing import boundary to observe that request, NOT to issue another.
function rehearsal(phase,variant,source,manifest,storage){
 const check=(value,message)=>{if(!value)throw Error(message)};
 const stamp=Date.parse('2026-12-31T14:59:59.999Z')+(phase==='new'?0:5000);
 const key='isolated:kakomare:named-hold:v1:';
 const synthetic=n=>'12345678-1234-4123-8123-'+String(n).padStart(12,'0');
 const rows=()=>Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(k=>k?.startsWith(key)).sort().map(k=>JSON.parse(storage.getItem(k)));
 const initial=rows(),named=[],common=[],imports=[],faults=[];
 let tick,active,seq=phase==='new'?0:phase==='again'?10:30;
 const globals={location:{origin:'https://chameleonjp.com',hostname:'chameleonjp.com'},
    __KAKOMARE_RANKING__:{endpoint:'http://127.0.0.1:4173',publishableKey:'fixture'},
    setTimeout:()=>0,clearTimeout(){},fetch:async(url,opts)=>{
      if(url!=='http://127.0.0.1:4173/rest/v1/rpc/start_game_play_v1'||opts.method!=='POST'){faults.push(url);throw Error('unexpected')};
      const p=JSON.parse(opts.body);named.push(p.p_start_id);
      if(phase==='new')return new Promise(()=>{}); // simulate unacknowledged ranking
      return {ok:true,json:async()=>({accepted:true,duplicate:phase==='resume',start_id:p.p_start_id,
        play_id:synthetic(90+seq),game_slug:'kakomare',client_version:p.p_client_version,display_name:'Alice',normalized_name:'Alice'})};
    }};
 const store=(k,raw)=>{
   if(variant==='full')throw Error('injected quota fault for shadow only');
   storage.setItem(k,raw);
 };
 const shadow=(record,scoped,write=store)=>{
    try{
      const pending=JSON.parse(scoped.getItem('kakomare-ranking-start-pending-v1'));
      if(!pending||pending.gameSlug!=='kakomare'||pending.displayName!==record.name||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(pending.startId))return 'hold';
      const k=key+pending.startId,raw=JSON.stringify({id:pending.startId,run:record.id,startedAt:stamp,slug:'kakomare'});
      const found=storage.getItem(k);
      if(found!==null)return found===raw?'same':'conflict';
      write(k,raw);return storage.getItem(k)===raw?'saved':'hold';
    }catch{return 'hold'}
 };
 const inspect=[];
 const loadCounter=()=>{
   imports.push(phase);
   if(variant==='held'||variant==='full'){
     const r=active.activeRankingContext.record,scoped=active.rankingRunStore.scopedStorage(r.id);
     check(shadow(r,scoped,()=>{})==='hold','silent storage loss claimed a save');
     inspect.push(shadow(r,scoped),shadow(r,scoped));
   }
   if(phase==='new')return new Promise(()=>{}); // close before old common module loads
   return Promise.resolve({recordPlayStart:slug=>common.push(slug)});
 };
 const locals={globalThis:globals,manifest,isLocalTestHost:()=>false,localStorage:storage,
   crypto:{randomUUID:()=>synthetic(++seq)},window:{setInterval:f=>{tick=f;return 1}},
   document:{visibilityState:'visible'},element:()=>({dataset:{},append(){}}),t:x=>x,
   runStageIsCompatible:()=>true,isValidPlayerName:()=>true,loadCounter,fetch:globals.fetch};
 globals.crypto=locals.crypto;
 const {Game,RankingRunStore,makeStartHandoff}=Function(...Object.keys(locals),source+';return {Game,RankingRunStore,makeStartHandoff} ')(...Object.values(locals));
 return (async()=>{
   const count=()=>rows().length;
   if(phase==='old'){
      // Real old reader must notice its own receipt but never a shadow receipt.
      const old=makeStartHandoff({slug:'kakomare',host:{...globals,navigator:{onLine:true}},storage,
        enabled:true,legacyOnly:true,newId:()=>synthetic(89),now:()=>stamp,
        load:async()=>({recordPlayStart:Object.assign((s,p)=>{common.push(p.id);return true},{batchOnlyProtocol:1})})});
      await old.resume();check(!common.length,'old reader picked up shadow');
      old.recordStart();await old.resume();old.dispose();
      check(common.length===1&&common[0]===synthetic(89),'old control not dispatched');
   }else if(['new','resume','again','restore'].includes(phase)){
     active=Object.assign(new Game(),{
      state:{save:{profile:{name:'Alice'},statistics:{playCount:0}}},
      audio:{start(){},cue(){}},root:{append(){}},addNotice(){},clearCountdown(){tick=null},
      runLifecycle:{active:false,start:()=>true},runSaveService:{load:()=>({data:{rankingRunId:synthetic(1),stageId:'endless'}})},
      rankingRunStore:new RankingRunStore({storage}),
      commitSave(save){this.state.save=save},render(scene){this.scene=scene;if(scene==='countdown')this.renderCountdown()}
     });
     if(phase==='resume'||phase==='restore'){
       active.resumeSavedRun();
       const snap=await active.activeRankingContext.start;
       check(snap.session?.startId===synthetic(2)&&snap.session.playId===synthetic(120),'session restoration');
       check(!imports.length&&!common.length&&!inspect.length,'resume counted');
     }else{
       active.startStage('endless');tick();tick();
       check(count()===initial.length&&!named.length&&!imports.length,'early capture');tick();
       if(phase==='again')await active.activeRankingContext.start;
       check(active.state.save.statistics.playCount===1&&active.scene==='battle','battle not entered');
       check(imports.length===1,'unexpected common import');
       if(variant==='full')check(inspect.join()==='hold,hold','quota fault must not claim a save');
       if(variant==='held')check(inspect.join()==='saved,same','save identity');
     }
   }else if(phase==='gate'){
     // No actual owner-acceptance API exists. Check missing, not-ready and mismatched evidence; never send.
     const r=initial[0];
     if(r){
       const record={id:r.run,name:'Alice'},scoped={getItem:()=>JSON.stringify({startId:r.id,displayName:'Alice',gameSlug:r.slug})};
       check(shadow(record,scoped)==='conflict','different original time overwrote prior receipt');
       const disposition=(receipt,gate)=>{
         if(!gate||gate.phase!=='ready'||gate.epoch!==3)return 'hold';
         if(gate.slug!==receipt.slug||gate.startId!==receipt.id||gate.originalMs!==receipt.startedAt)return 'unmatched';
         return 'needs-owner-approval'; // Even an exact match cannot send.
       };
       const complete={phase:'ready',slug:r.slug,startId:r.id,originalMs:r.startedAt,epoch:3};
       for(const gate of [null,{...complete,phase:'preparing'},{...complete,phase:'disabled'},{...complete,epoch:2},true])
         check(disposition(r,gate)==='hold','invalid capability');
       check(disposition(r,{...complete,startId:synthetic(12)})==='unmatched','other run');
       check(disposition(r,complete)==='needs-owner-approval','proof is not permission');
     }
   }else throw Error('phase');
   check(!faults.length,'unexpected request');
   if(!['new','again'].includes(phase))check(JSON.stringify(initial)===JSON.stringify(rows()),'shadow changed');
   return {named,common,imports,rows:rows()};
 })();
}
function setup(phase,variant){
 return [phase,variant,env+'\nconst makeStartHandoff=(()=>{'+oldHandoff+'\nreturn makeStartHandoff})();',JSON.parse(files['ranking-manifest.json'])];
}
if(phase){
 assert.equal(engine,'node');
 // Storage is provided only by a child with a new, parent-owned file.
 assert.ok(process.execArgv.some(a=>a.startsWith('--localstorage-file=')));
 const result=await vm.runInNewContext('('+rehearsal.toString()+')(...args, storage)',{args:setup(phase,variant),storage:localStorage,AbortController,DOMException});
 console.log(JSON.stringify(result));
}else{
 const outcomes=[];
 for(const mode of ['baseline','full','held']){
   const profile=mkdtempSync(join(tmpdir(),'kako-hold-'));
   const trace=[];
   for(const step of ['new','old','resume','restore','again','gate']){
     let data;
     if(engine==='node'){
       const r=spawnSync(process.execPath,['--experimental-webstorage','--disable-warning=ExperimentalWarning','--localstorage-file='+join(profile,'isolated.db'),fileURLToPath(import.meta.url),engine,game,step,mode],{ encoding:'utf8',timeout:10000});
       assert.equal(r.status,0,r.stderr);data=JSON.parse(r.stdout);
     }else{
       const { [engine]:tool }=createRequire(join(process.cwd(),'package.json'))('playwright');
       const ctx=await tool.launchPersistentContext(profile,{headless:true,serviceWorkers:'block'}),unexpected=[];
       try{
         await ctx.routeWebSocket('**/*',ws=>{unexpected.push('socket');return ws.close()});
         await ctx.route('**/*',route=>{
           const u=route.request().url();
           if(route.request().resourceType()==='document'&&u==='http://127.0.0.1:4173/'&&route.request().method()==='GET')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>isolated</title>'});
           unexpected.push(u);return route.abort();
         });
         const page=ctx.pages()[0]??await ctx.newPage();await page.goto('http://127.0.0.1:4173/');
         data=await page.evaluate(({body,args})=>Function('args','return ('+body+')(...args,localStorage)')(args),{body:rehearsal.toString(),args:setup(step,mode)});
       }finally{await ctx.close()}
       assert.deepEqual(unexpected,[]);
     }
     const {rows,...calls}=data;trace.push(calls);
     assert.equal(rows.length,mode!=='held'?0:['again','gate'].includes(step)?2:1);
     if(rows.length){
       assert.deepEqual(rows,[
         {id:trace[0].named[0],run:'12345678-1234-4123-8123-000000000001',startedAt:Date.parse('2026-12-31T14:59:59.999Z'),slug:'kakomare'},
         {id:trace[4]?.named[0],run:'12345678-1234-4123-8123-000000000011',startedAt:Date.parse('2026-12-31T15:00:04.999Z'),slug:'kakomare'}
       ].slice(0,rows.length));
     }
   }
   assert.deepEqual(trace.map(x=>[x.named.length,x.common.length,x.imports.length]),[[1,0,1],[0,1,0],[1,0,0],[0,0,0],[1,1,1],[0,0,0]]);
   assert.equal(trace[0].named[0],trace[2].named[0]);assert.notEqual(trace[0].named[0],trace[4].named[0]);
   outcomes.push(trace);
 }
 for(const outcome of outcomes)assert.deepEqual(outcome,outcomes[0]);
 console.log('PASS',engine,'6 processes × 3 policies, fresh count 2, held across interruption 1 then 2, same named and common calls as control');
}
