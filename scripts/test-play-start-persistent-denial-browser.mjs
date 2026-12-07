import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';

const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const original=await read('../play-start.js');
const backup=await read('../play-start-backup.mjs');
const batch=await read('../play-start-batch.mjs');
const profile=await mkdtemp(join(tmpdir(),'lab-persistent-denial-'));
const midnight=Date.parse('2026-12-06T15:00:00Z');
const fixtures=[
 {id:'ab130000-4321-4abc-8abc-012345678901',mode:'normal',startedAt:midnight-1000,requireBatch:true},
 {id:'ab130000-4321-4abc-8abc-012345678902',mode:'easy',startedAt:midnight+1000,requireBatch:true},
];
const wire=[], accepted=new Map(), unexpected=[];
let origin, sendLost=true, context;
const html=`<script type="module">
const q=new URLSearchParams(location.search);
window.record=(await import(q.has('off')?'/off.js':'/on.js')).recordPlayStart;
window.journal=()=>import('/play-start-backup.mjs').then(m=>m.listFallback());
</script>`;
function source(on){
 assert.ok(original.includes('const BATCH_MODES = Object.freeze({})'), 'fixture must not activate a production mode');
 let js=original.replace(/const officialOrigin = '[^']+'/,"const officialOrigin = '"+origin+"'")
   .replace(/const path = '[^']+'/,"const path = '"+origin+"/rpc/'");
 if(on)js=js.replace('const BATCH_MODES = Object.freeze({})',"const BATCH_MODES = Object.freeze({fixture_game:['normal','easy']})");
 return js;
}
const server=http.createServer((q,r)=>{
 if(q.url==='/on.js'||q.url==='/off.js')return r.writeHead(200,{'Content-Type':'text/javascript'}).end(source(q.url==='/on.js'));
 if(q.url==='/play-start-backup.mjs'||q.url==='/play-start-batch.mjs')return r.writeHead(200,{'Content-Type':'text/javascript'}).end(q.url.includes('backup')?backup:batch);
 if(q.url?.startsWith('/fixture?'))return r.writeHead(200,{'Content-Type':'text/html'}).end(html);
 if(q.url==='/favicon.ico')return r.writeHead(204).end();
 if(q.url!=='/rpc/lab_record_play_start_batch_v1'||q.method!=='POST'){unexpected.push([q.method,q.url]);return r.writeHead(404).end();}
 let raw='';q.setEncoding('utf8');q.on('data',b=>raw+=b);
 q.on('end',()=>{
  const p=JSON.parse(raw);wire.push(p);
  const k=JSON.stringify([p.p_game_slug,p.p_play_day,p.p_producer_id]);
  const high=Math.max(accepted.get(k)??0,p.p_total);accepted.set(k,high);
  if(sendLost){sendLost=false;r.destroy();return;}
  r.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({status:'accepted',accepted_total:high}));
 });
});
function openProfile(dir){return chromium.launchPersistentContext(dir,{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox'],serviceWorkers:'block'});}
async function open(params,at,dir=profile){
 context=await openProfile(dir);
 await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 await context.addInitScript(t=>{
   Date.now=()=>t;
   const q=new URLSearchParams(location.search);
   if(q.has('denied'))Object.defineProperty(window,'localStorage',{get(){throw new DOMException('unavailable','SecurityError');}});
   if(q.has('offline'))Object.defineProperty(navigator,'onLine',{get:()=>false});
 },at);
 const p=context.pages()[0]??await context.newPage();await p.goto(origin+'/fixture?'+params);
 await p.waitForFunction(()=>window.record);
 return p;
}
async function buckets(page){
 return page.evaluate(async()=>{
  const dbName='chameleonjp-lab-play-start-batch-v2';
  // Read fixture evidence only. Never create the production-shaped outbox.
  if(!(await indexedDB.databases()).some(d=>d.name===dbName))return {rows:[],ids:[]};
  const get=q=>new Promise((resolve,reject)=>{q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
  const db=await get(indexedDB.open(dbName));
  try{
    const tx=db.transaction(['buckets','starts']);
    const [rows,ids]=await Promise.all([get(tx.objectStore('buckets').getAll()),get(tx.objectStore('starts').getAllKeys())]);
    return {rows,ids};
  }
  finally{db.close();}
 });
}
async function close(){await context.close();context=undefined;}
async function until(check,name){
 for(let i=0;i<80;i++){if(await check())return;await new Promise(r=>setTimeout(r,100));}
 assert.fail(name);
}
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 origin='http://127.0.0.1:'+server.address().port;
 const empty=await open('off&denied',midnight+3000,await mkdtemp(join(tmpdir(),'lab-persistent-empty-')));
 await empty.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
 assert.equal((await empty.evaluate(()=>journal())).length,0);
 assert.equal(wire.length,0);await close();

 const first=await open('denied&offline',midnight+3000);
 await first.evaluate(rows=>rows.forEach(x=>record('fixture_game',x)),fixtures);
 await until(async()=>{
   const journalRows=await first.evaluate(()=>journal());
   if(fixtures.every(f=>journalRows.some(r=>r.id===f.id&&r.time===f.startedAt&&r.mode===f.mode&&r.batch)))return true;
   const {rows,ids}=await buckets(first);
   const days=Object.fromEntries(rows.map(r=>[r.mode,r.day]));
   return ids.length===2&&fixtures.every(f=>ids.includes(f.id))&&rows.length===2&&rows.every(r=>r.total===1&&r.ack===0)&&days.normal==='2026-12-06'&&days.easy==='2026-12-07';
 },'original records must be durable with localStorage denied');
 assert.equal(wire.length,0);
 await close();
 const reopened=await open('off&denied',midnight+120000);
 await until(async()=>wire.length===2&&!(await reopened.evaluate(()=>journal())).length&&
     (await buckets(reopened)).rows.filter(r=>r.ack===1).length===1,
  'fresh browser with localStorage still denied must replay and commit outbox handoff');
 await close();

 const retry=await open('off&denied',midnight+600000);
 await until(async()=>wire.length===3&&(await buckets(retry)).rows.filter(r=>r.ack===1).length===2,
   'pending bucket discovered after second restart without new play');
 await retry.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
 assert.equal((await retry.evaluate(()=>journal())).length,0);
 assert.deepEqual([...accepted.values()].sort(),[1,1]);
 assert.deepEqual([...new Set(wire.map(x=>x.p_play_day))].sort(),['2026-12-06','2026-12-07']);
 assert.equal(new Set(wire.map(x=>x.p_producer_id)).size,2);
 assert(wire.every(x=>x.p_game_slug==='fixture_game'&&x.p_total===1));
 const final=await buckets(retry);
 assert.deepEqual(final.ids.slice().sort(),fixtures.map(x=>x.id).sort());
 const lostAndRetried=wire.filter(x=>x.p_play_day===wire[0].p_play_day);
 assert.equal(lostAndRetried.length,2);
 assert.deepEqual(lostAndRetried[0],lostAndRetried[1]);
 assert.equal(wire.length,3);
 assert.deepEqual(unexpected,[]);
 console.log('PASS persistent browser restarts: denied localStorage, JST dates, same producer after lost response, 2 starts total, empty home sends none.');
}finally{
 await context?.close();
 server.closeAllConnections();await new Promise(r=>server.close(r));
}
