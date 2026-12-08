import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE??'playwright');
const origin='https://chameleonjp-lab.github.io';
const [core,backup]=await Promise.all(['../play-start.js','../play-start-backup.mjs'].map(f=>readFile(new URL(f,import.meta.url),'utf8')));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
const receipt={id:'12345678-1234-4123-8123-123456789abc',slug:'fixture_game',mode:'default',time:Date.now()-86_400_000,batch:false};
try{
for(const recover of [true,false]){
 const ctx=await browser.newContext({serviceWorkers:'block'});
 let seed=true;const calls=[],assets=[];
 await ctx.route('**/*',async route=>{
   const r=route.request(),u=new URL(r.url());
   if(u.origin!==origin){
     assert(u.pathname.endsWith('/lab_record_play_start_v1')&&r.method()==='POST');
     calls.push(r.postDataJSON());return route.fulfill({json:true});
   }
   if(u.pathname==='/fixture')return route.fulfill({contentType:'text/html',body:'<script type="module">import "/play-start.js";</script>'});
   if(u.pathname==='/seed')return route.fulfill({contentType:'text/html',body:'<html></html>'});
   if(u.pathname==='/play-start.js')return route.fulfill({contentType:'text/javascript',body:core});
   if(u.pathname==='/play-start-backup.mjs'){
     if(seed)return route.fulfill({contentType:'text/javascript',body:backup});
     assets.push(u.search);
     return !recover||assets.length===1?route.fulfill({status:503,body:'unavailable'}):route.fulfill({contentType:'text/javascript',body:backup});
   }
   return route.abort();
 });
 await ctx.addInitScript(fast=>{
   Math.random=()=>0;
   if(!fast)return;
   const now=Date.now.bind(Date), start=now(), set=window.setTimeout.bind(window);
   Date.now=()=>start+(now()-start)*50;
   window.setTimeout=(fn,delay,...args)=>set(fn,Math.ceil((delay??0)/50),...args);
 },!recover);
 const p=await ctx.newPage();await p.goto(origin+'/seed');
 assert.equal(await p.evaluate(async r=>(await import('/play-start-backup.mjs')).saveFallback(r),receipt),true);
 seed=false;await p.goto(origin+'/fixture');
 if(recover){
   for(let i=0;i<240&&!calls.length;i++)await new Promise(resolve=>setTimeout(resolve,50));
   await p.waitForFunction(id=>!localStorage.getItem('chameleonjp-lab:play-start-retained:v2:'+id),receipt.id);
   const rows=await p.evaluate(async()=> (await import('/play-start-backup.mjs?retry=1')).listFallback());
   assert.deepEqual(rows,[]);
   for(let i=0;i<4;i++)await p.evaluate(()=>window.dispatchEvent(new Event('online')));
   await new Promise(resolve=>setTimeout(resolve,250));
   assert.deepEqual(calls,[{p_game_slug:receipt.slug,p_play_id:receipt.id}]);
   assert.deepEqual(assets,['','?retry=1']);
   console.log('PASS: idle reload sends the retained original once after a one-off module failure');
 }else{
   await new Promise(resolve=>setTimeout(resolve,2500));
   assert.deepEqual(assets,['','?retry=1','?retry=2','?retry=3']);
   assert.deepEqual(calls,[]);
   seed=true;
   await p.goto(origin+'/seed');
   assert.deepEqual(await p.evaluate(async()=>(await import('/play-start-backup.mjs')).listFallback()),[receipt]);
   console.log('PASS: persistent failure caps reload attempts, sends zero records and retains the original');
 }
 await ctx.close();
}
}finally{await browser.close();}
