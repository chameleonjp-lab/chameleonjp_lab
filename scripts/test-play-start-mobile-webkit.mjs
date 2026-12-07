import assert from 'node:assert/strict';
import {mkdtemp,readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const engines=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.PLAY_START_BROWSER||'webkit';
assert.ok(['webkit','chromium'].includes(engine));
const attempts=[];
const violations=[];
const root='https://chameleonjp-lab.github.io';
const origin=root+'/chameleonjp_lab/';
const legacyApi='https://mlpnjgezrnhdxsxolyzj.supabase.co/rest/v1/rpc/lab_record_play_start_v1';
const shadow='chameleonjp-lab:play-start-retained:v2:';
const cooldown='chameleonjp-lab:play-start-legacy-retry:v2';
const batch='chameleonjp-lab:play-start-batch-ingress:v2:';
const source=await readFile(process.env.PLAY_START_SOURCE||new URL('../play-start.js',import.meta.url),'utf8');
const fallback=await readFile(new URL('../play-start-backup.mjs',import.meta.url),'utf8');
assert.match(source,/const BATCH_MODES = Object\.freeze\(\{\}\)/,'Do not enable batching in this test');
const beforeMidnight=Date.parse('2026-12-06T14:59:59Z');
const afterMidnight=beforeMidnight+2000;
const first={id:'00000000-1111-4000-8000-000000000011',startedAt:beforeMidnight,mode:'cpu'};
const next={id:'00000000-1111-4000-8000-000000000012',startedAt:afterMidnight,mode:'cpu'};
const dir=await mkdtemp(join(tmpdir(),'lab-play-start-mobile-'));
let context, reply='lose-response';
const use=async()=>{
 context=await engines[engine].launchPersistentContext(dir,{
  ...(engine==='chromium'&&process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),
  viewport:{width:402,height:700},deviceScaleFactor:3,hasTouch:true,isMobile:true,serviceWorkers:'block',
 });
 // The production origin check executes unchanged. All requests are fulfilled or aborted here.
 await context.route('**/*',async route=>{
  const q=route.request();
  if(q.url()===origin) return route.fulfill({contentType:'text/html',body:
   '<meta name="viewport" content="width=device-width,initial-scale=1"><script type="module">window.play = await import("./play-start.js")</script>'});
  if(q.url()===origin+'play-start.js')return route.fulfill({contentType:'text/javascript',body:source});
  if(q.url()===origin+'play-start-backup.mjs'&&q.method()==='GET')return route.fulfill({contentType:'text/javascript',body:fallback});
  if(q.url()===legacyApi&&q.method()==='OPTIONS')return route.fulfill({status:204,headers:{
   'access-control-allow-origin':root,'access-control-allow-methods':'POST','access-control-allow-headers':'apikey, content-type'}});
  if(q.url()===legacyApi&&q.method()==='POST'){
   attempts.push(q.postDataJSON());
   if(reply==='lose-response')return route.abort();
   return route.fulfill({json:true,headers:{'access-control-allow-origin':root}});
  }
  if(q.url()!==root+'/favicon.ico')violations.push([q.method(),q.url()]);
  return route.abort();
 });
 await context.addInitScript(time=>{
  let now=time, online=false;
  Date.now=()=>now;
  Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>online});
  window.changeTestState=({t=now,o=online,event}={})=>{now=t;online=o;if(event)window.dispatchEvent(new Event(event));};
 },afterMidnight);
};
const page=async()=>{
 const p=await context.newPage();
 await p.goto(origin);
 await p.waitForFunction(()=>window.play);
 return p;
};
const put=(p,entry,slug='iroate')=>p.evaluate(([entry,slug])=>play.recordPlayStart(slug,entry),[entry,slug]);
const waitAttempts=async n=>{
 for(let i=0;i<60&&attempts.length<n;i++)await new Promise(r=>setTimeout(r,100));
 assert.equal(attempts.length,n,'unexpected mocked legacy request count');
};
const state=(p,x)=>p.evaluate(x=>window.changeTestState(x),x);
const get=(p,k)=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),k);
try {
 await use();
 let a=await page(),b=await page();
 assert.deepEqual(await Promise.all([put(a,first),put(b,first)]),[true,true]);
 assert.equal(await put(b,first,'ironarabe'),false);
 assert.equal(await put(b,next),true);
 await state(a,{event:'pagehide'});await state(b,{event:'pagehide'});
 assert.equal(attempts.length,0);
 assert.equal((await get(a,shadow+first.id)).time,beforeMidnight);
 assert.equal(await get(a,batch+first.id),null);
 await a.close();await b.close();await context.close();context=null;

 await use();a=await page();b=await page();
 await b.setViewportSize({width:700,height:402});
 assert.equal((await get(a,shadow+first.id)).time,beforeMidnight,'origin storage survives persistent browser relaunch');
 assert.equal((await get(b,shadow+next.id)).time,afterMidnight);
 assert.equal((await get(a,cooldown)).initial,true);
 // Make the never-attempted close attempt before the scheduled due time.
 await state(a,{o:true,event:'pagehide'});
 await waitAttempts(1);
 await a.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).attempts===1,cooldown);
 const due=(await get(a,cooldown)).due;
 await state(b,{t:due-1,o:true,event:'online'});
 assert.ok(await get(b,shadow+first.id),'lost response does not drop the start');
 assert.equal(attempts.length,1);
 reply='ok';
 await Promise.all([state(a,{t:due,event:'online'}),state(b,{t:due,event:'online'})]);
 await waitAttempts(2);
 await a.waitForFunction(k=>!localStorage.getItem(k),shadow+first.id);
 assert.deepEqual(attempts,[first,first].map(x=>({p_play_id:x.id,p_game_slug:'iroate'})));
 const latest=(await get(a,cooldown)).due;
 await state(b,{t:latest,event:'online'});
 await waitAttempts(3);
 await b.waitForFunction(k=>!localStorage.getItem(k),shadow+next.id);
 assert.deepEqual(attempts[2],{p_play_id:next.id,p_game_slug:'iroate'});
 assert.deepEqual(violations,[],'no other endpoints, especially no cumulative endpoint');
 console.log(`PASS ${engine}: actual Lab module, 402×700/700×402 mobile emulation, 2 tabs, offline-like event, persistent profile reopen, JST retention, lost response and same-UUID retry; no external network or iPhone hardware claim`);
} finally {
 await context?.close();
}
