import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import * as browsers from 'playwright';
import {PGlite} from '@electric-sql/pglite';

const check=process.env.CHINCHIRO_CHECKOUT;
assert.ok(check, 'A fixed game checkout is required');
const engine=process.env.START_COUNT_ENGINE||'chromium';
const home='https://chameleonjp-lab.github.io/otoshidama_chinchiro/';
const rpc='https://mlpnjgezrnhdxsxolyzj.supabase.co/rest/v1/rpc/';
const exact=(s,a,b)=>{assert.equal(s.split(a).length,2,'source anchor: '+a);return s.replace(a,b);};
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const sql=p=>read('../docs/chameleonjp-lab/sql/'+p);
const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
const renderer='export function createDiceScene(){let throws=0;return {roll:async()=>({faces:throws++%2?[2,2,4]:[2,2,3]}),highlight(){},setTimeScale(){}};}';
const browser=await browsers[engine].launch(engine==='chromium'?{args:['--no-sandbox']}:{});
async function waitFor(read,predicate,label){
 let latest;
 for(let i=0;i<200;i++){latest=await read();if(predicate(latest))return latest;await new Promise(r=>setTimeout(r,40));}
 assert.fail(label+': '+JSON.stringify(latest));
}
const extra=`
alter table public.games add column title text,add column game_url text,
 add column description text,add column share_text text,add column release_date date,
 add column display_order integer,add column score_label text,add column best_score_label text,
 add column score_unit text,add column submission_mode text,add column score_min bigint,
 add column score_max bigint;
alter table private.game_play_sessions add column display_name text,add column client_version text,
 add column result_type text,add column finished_at timestamptz,add column updated_at timestamptz;
create table public.players(normalized_name text primary key,display_name text not null);
create table public.game_scores(normalized_name text,game_slug text,ranking_status text);
`;
async function createDB(){
 const db=await PGlite.create();
 await db.exec(await read('./fixtures/lab-batch-foundation.sql'));
 await db.exec(extra);
 for(const name of ['lab-counted-starts-v1.sql','20261128_lab_monthly_game_plays_v1.sql','20261130_lab_play_summary_v1.sql',
  'lab-play-start-batch-v1.sql','otoshidama-chinchiro-v1.sql','chinchiro-start-batch-v1.sql'])await db.exec(await sql(name));
 await db.exec("update public.games set is_active=true where game_slug='otoshidama_chinchiro'; select private.set_chinchiro_batch_v1(true); update private.chinchiro_batch_policy_v1 set first_play_day=(now() at time zone 'Asia/Tokyo')::date-2;");
 return db;
}
const calls={
 chinchiro_start_v1:['select public.chinchiro_start_v1($1::uuid) as reply',['p_play_id']],
 chinchiro_start_batch_v1:['select public.chinchiro_start_batch_v1($1::uuid,$2::bigint,$3::uuid[],$4::date[]) as reply',['p_producer_id','p_from','p_play_ids','p_play_days']],
 chinchiro_finish_v1:['select public.chinchiro_finish_v1($1::uuid,$2::text,$3::integer,$4::integer,$5::integer,$6::integer,$7::bigint,$8::bigint,$9::bigint) as reply',['p_play_id','p_name','p_wins','p_losses','p_draws','p_streak','p_single','p_winnings','p_loss']]
};
const cors={'access-control-allow-origin':'*','access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'apikey,content-type','access-control-expose-headers':'retry-after'};
try{
 for(const mode of ['legacy','cumulative','cumulative-lost-reopen']){
  const cumulative=mode!=='legacy', lose=mode==='cumulative-lost-reopen';
  const db=await createDB(), ctx=await browser.newContext({locale:'ja-JP',viewport:{width:402,height:874},hasTouch:true,serviceWorkers:'block'});
  const posted=[],errors=[]; let online=false, dropped=false;
  const [{day}]=(await db.query("select (now() at time zone 'Asia/Tokyo')::date::text as day")).rows;
  const beginAt=Date.parse(day+'T07:00:00+09:00');
  const query=async(q,args)=>(await db.query(q,args)).rows;
  const counted=async()=>(await query("select play_id::text from private.lab_counted_starts_v1 where game_slug='otoshidama_chinchiro' order by play_id")).map(x=>x.play_id);
  try{
   await ctx.addInitScript(({beginAt})=>{
     window.fixtureStarts=[];
     window.fixtureDeferred=[];
     window.fixtureNow=beginAt;
     window.fixtureOnline=false;
     Date.now=()=>window.fixtureNow;
     Object.defineProperty(navigator,'onLine',{get:()=>window.fixtureOnline});
   },{beginAt});
   await ctx.routeWebSocket('**/*',ws=>ws.close());
   await ctx.route('**/*',async route=>{
    try{
     const req=route.request(),u=new URL(req.url());
     if(u.href.startsWith(rpc)){
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
      const name=u.pathname.split('/').at(-1);
      assert.equal(req.method(),'POST');
      assert.ok(Object.hasOwn(calls,name),'Unexpected fixture RPC: '+name);
      if(!online)return route.fulfill({status:503,headers:{...cors,'retry-after':'60'},json:{offline:true}});
      const args=req.postDataJSON(), [statement,keys]=calls[name];
      assert.deepEqual(Object.keys(args).sort(),[...keys].sort());
      const tick=performance.now();
      const reply=(await query(statement,keys.map(k=>Array.isArray(args[k])?'{'+args[k].join(',')+'}':args[k])))[0].reply;
      posted.push({name,args,reply,us:Math.round((performance.now()-tick)*1000),tx:Buffer.byteLength(req.postData()),rx:Buffer.byteLength(JSON.stringify(reply))});
      if(lose && name==='chinchiro_start_batch_v1' && !dropped){
       assert.equal(reply.status,'accepted');
       dropped=true;
       return route.abort('failed'); // Commit in the isolated DB, then drop the acknowledgement.
      }
      return route.fulfill({json:reply,headers:cors});
     }
     if(req.method()!=='GET'||!u.href.startsWith(home))return route.abort();
     const raw=decodeURIComponent(u.pathname.slice('/otoshidama_chinchiro/'.length)||'index.html');
     const path=resolve(check,raw);
     if(!path.startsWith(resolve(check)+sep))return route.abort();
     if(raw==='src/dice/dice.js')return route.fulfill({contentType:'text/javascript',body:renderer});
     let bytes=await readFile(path).catch(()=>null);
     if(!bytes)return route.fulfill({status:404});
     if(raw==='src/game/ranking.js'){
      let module=exact(bytes.toString('utf8'),'      return id;','      window.fixtureStarts.push({id,startedAt:now()});\n      return id;');
      module=exact(module,
       '        due.set(key,now()+Math.min(300_000,5_000*2**Math.min(6,n)));',
       '        const retryAt=now()+Math.min(300_000,5_000*2**Math.min(6,n)); due.set(key,retryAt); window.fixtureDeferred.push({key,retryAt});');
      if(cumulative)module=exact(module,'const batchNewStartsEnabled = false','const batchNewStartsEnabled = true');
      bytes=module;
     }
     return route.fulfill({contentType:types[extname(path)]??'application/octet-stream',body:bytes});
    }catch(e){errors.push(e);await route.abort().catch(()=>{});}
   });
   let page=await ctx.newPage();
   await page.goto(home);
   await page.locator('#startGameBtn').waitFor();
   assert.deepEqual(await page.evaluate(()=>fixtureStarts),[]);
   const act=page.locator('#act'), leave=page.locator('#finish'), ending=page.locator('#ending');
   await page.locator('#startGameBtn').click();
   for(let i=0;i<3;i++){
    await act.click(); await leave.click(); await ending.waitFor();
    assert.equal((await page.evaluate(()=>fixtureStarts)).length,i+1);
    if(i<2)await act.click();
   }
   const orig=await page.evaluate(()=>fixtureStarts);
   assert.equal(new Set(orig.map(r=>r.id)).size,3);
   assert.deepEqual(await counted(),[]);
   const last=orig.at(-1).id;
   const forbidden=(await query("select public.chinchiro_finish_v1($1::uuid,'Unowned',0,1,0,0,0,0,-100) as ok",[last]))[0].ok;
   assert.equal(forbidden,false,'the exact latest result must be rejected until its start is accepted');
   await page.locator('#playerNameInput').fill('Fixture');
   await page.locator('#playerNameSave').click();
   await page.locator('#playerNamePrinted').waitFor();
   online=true;
   await page.evaluate(t=>{window.fixtureNow=t;window.fixtureOnline=true;window.dispatchEvent(new Event('online'));},beginAt+121000);
   await waitFor(counted,x=>x.length===3,mode+' counts');
   let readyAt=beginAt+121000;
   const readNamed=()=>query("select play_id::text,normalized_name from private.game_play_sessions where game_slug='otoshidama_chinchiro' and normalized_name<>''");
   if(lose){
    const journal=await waitFor(()=>page.evaluate(()=>new Promise((yes,no)=>{
     const opening=indexedDB.open('otoshidama-start-receipts:v2',1);
     opening.onerror=()=>no(opening.error);
     opening.onsuccess=()=>{
      const db=opening.result, tx=db.transaction('meta','readonly'), get=tx.objectStore('meta').get('s');
      tx.oncomplete=()=>{db.close();yes(get.result);};
      tx.onerror=()=>{db.close();no(tx.error);};
     };
    })),v=>v?.failures>=1&&v.ack===0&&v.due>readyAt,mode+' durable retry');
    assert.equal(dropped,true);
    assert.deepEqual(await readNamed(),[],'no score while the original receipt response was lost');
    await page.close();
    page=await ctx.newPage();
    await page.goto(home);
    await page.locator('#startGameBtn').waitFor();
    assert.deepEqual(await page.evaluate(()=>fixtureStarts),[],'the reopened home creates no start');
    const poke=at=>page.evaluate(t=>{window.fixtureNow=t; window.fixtureOnline=true; window.dispatchEvent(new Event('online'));},at);
    await poke(journal.due-1);
    // Short observation interval with the synthetic clock fixed just before the actual retry.
    await page.waitForTimeout(200);
    assert.equal(posted.filter(x=>x.name==='chinchiro_start_batch_v1').length,1);
    readyAt=journal.due;
    await poke(readyAt);
    await waitFor(()=>posted.filter(x=>x.name==='chinchiro_start_batch_v1'),v=>v.length>=2,mode+' replay');
    console.log(JSON.stringify({engine,mode,retryAfterMs:readyAt-(beginAt+121000)}));
   }
   if(cumulative){
    const readiness=await waitFor(async()=>({
     results:await readNamed(),
     defer:await page.evaluate(id=>window.fixtureDeferred.findLast(x=>x.key.endsWith('result.'+id)&&x.retryAt>Date.now()),last),
    }),v=>v.results.length>0||v.defer,mode+' results or measured retry time');
    if(readiness.defer){
     assert.equal(posted.some(x=>x.name==='chinchiro_finish_v1'),false,'held result must not POST before its actual deadline');
     await page.evaluate(at=>{
       window.fixtureNow=at;
       window.dispatchEvent(new Event('online'));
     },readiness.defer.retryAt);
     console.log(JSON.stringify({engine,mode,deferredNamedRetryByMs:readiness.defer.retryAt-readyAt}));
    }
   }
   const named=await waitFor(readNamed,x=>x.some(y=>y.play_id===last&&y.normalized_name==='Fixture'),mode+' named result');
   assert.deepEqual(await counted(),orig.map(r=>r.id).sort());
   assert.equal(named.filter(x=>x.play_id===last).length,1);
   const starts=posted.filter(x=>x.name!=='chinchiro_finish_v1');
   if(cumulative){
    assert.deepEqual(starts.map(x=>x.name),Array(lose?2:1).fill('chinchiro_start_batch_v1'));
    if(lose){assert.deepEqual(starts[1].args,starts[0].args);assert.equal(starts[1].reply.accepted_through,3);}
    assert.deepEqual(starts[0].args.p_play_ids,orig.map(x=>x.id));
    assert.deepEqual(starts[0].args.p_play_days,[day,day,day]);
   }else{
    assert.deepEqual(starts.map(x=>x.name),Array(3).fill('chinchiro_start_v1'));
    assert.deepEqual(starts.map(x=>x.args.p_play_id).sort(),orig.map(x=>x.id).sort());
   }
   assert.deepEqual(posted.filter(x=>x.name==='chinchiro_finish_v1').map(x=>[x.args.p_play_id,x.reply]),[[last,true]]);
   const sent=posted.find(x=>x.name==='chinchiro_finish_v1').args;
   const board=await query("select rank_no::integer, display_name, wins::integer, losses::integer, draws::integer, streak, single_win::text, winnings::text, loss_money::text, settlement::text from public.chinchiro_board_v1('net',0,10)");
   assert.ok(BigInt(sent.p_loss) < 0n, 'the fixture must exercise a signed loss');
   assert.deepEqual(board,[{rank_no:1,display_name:'Fixture',wins:sent.p_wins,losses:sent.p_losses,
    draws:sent.p_draws,streak:sent.p_streak,single_win:sent.p_single,winnings:sent.p_winnings,
    loss_money:sent.p_loss,settlement:String(BigInt(sent.p_winnings)+BigInt(sent.p_loss))}]);
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({engine,mode,requests:posted.map(({name,args,reply,us,tx,rx})=>[name,args.p_play_ids?.length??1,reply,us,tx,rx]),count:3,named:1}));
  }finally{await ctx.close();await db.close();}
 }
}finally{await browser.close();}
