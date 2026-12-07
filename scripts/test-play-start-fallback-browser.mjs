import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE??'@playwright/test');
const origin='https://chameleonjp-lab.github.io';
const id='12345678-1234-4123-8123-123456789abc';
const original=Date.now()-86400000;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
try{
 {
  const main=await readFile(new URL('../play-start.js',import.meta.url),'utf8');
  const journal=await readFile(new URL('../play-start-backup.mjs',import.meta.url),'utf8');
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const calls=[];let holding=true;
  await ctx.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.pathname.endsWith('/lab_record_play_start_v1')&&r.request().method()==='POST'){
    calls.push(r.request().postDataJSON());
    return holding?r.fulfill({status:503,body:'null'}):r.fulfill({status:200,contentType:'application/json',body:'true'});
   }
   if(u.origin!==origin)return r.abort();
   if(u.pathname==='/play-start.js')return r.fulfill({contentType:'text/javascript',body:main});
   if(u.pathname==='/play-start-backup.mjs')return r.fulfill({contentType:'text/javascript',body:journal});
   if(u.pathname==='/fixture')return r.fulfill({contentType:'text/html',body:`
    <script type="module">
     import {recordPlayStart} from '/play-start.js';window.record=recordPlayStart;
     window.journal=()=>import('/play-start-backup.mjs').then(m=>m.listFallback());
    </script>`});
   return r.abort();
  });
  await ctx.addInitScript(()=>{
   if(location.search.includes('blocked')){
    Object.defineProperty(window,'localStorage',{get(){throw new DOMException('blocked','SecurityError');}});
    Object.defineProperty(navigator,'onLine',{get:()=>false});
   }
  });
  try{
   async function open(q=''){const p=await ctx.newPage();await p.goto(origin+'/fixture'+q);await p.waitForFunction(()=>window.record);return p;}
   const a=await open('?blocked');
   assert.equal(await a.evaluate(({id,t})=>record('fixture_game',{mode:'normal',id,startedAt:t,legacyOwned:true}),{id,t:original}),false);
   {
    await a.waitForFunction(async()=> (await journal()).length===1);
    assert.deepEqual(await a.evaluate(()=>journal()),[{id,slug:'fixture_game',mode:'normal',time:original,batch:false}]);
   }
   await a.close();assert.equal(calls.length,0);
   const b=await open();
   await b.waitForFunction(id=>localStorage.getItem('chameleonjp-lab:play-start-retained:v2:'+id),id);
   const restored=await b.evaluate(id=>JSON.parse(localStorage.getItem('chameleonjp-lab:play-start-retained:v2:'+id)),id);
   assert.equal(restored.id,id);assert.equal(restored.time,original);assert.equal(restored.mode,'normal');
   await b.waitForFunction(async()=> (await journal()).length===0);
   assert.deepEqual(calls,[{p_play_id:id,p_game_slug:'fixture_game'}]);
   assert.equal(await b.evaluate(id=>localStorage.getItem('chameleonjp-lab:play-start-retained:v2:'+id)!==null,id),true);
   // Keep the same item across a failed real response. This proof uses a
   // synthetic browser clock advance to pass the exponential backoff.
   await b.close();holding=false;
   const c=await ctx.newPage();await c.addInitScript(()=>{const base=Date.now.bind(Date);Date.now=()=>base()+600000;});
   await c.goto(origin+'/fixture');await c.waitForFunction(()=>window.record);
   await c.waitForFunction(id=>!localStorage.getItem('chameleonjp-lab:play-start-retained:v2:'+id),id);
   assert.deepEqual(calls,[{p_play_id:id,p_game_slug:'fixture_game'},{p_play_id:id,p_game_slug:'fixture_game'}]);
   console.log('PASS fixed: IndexedDB fallback retains ID/time during storage failure and offline close, reopens, replay uses the same legacy ID only');
  }finally{await ctx.close();}
 }
}finally{await browser.close();}
