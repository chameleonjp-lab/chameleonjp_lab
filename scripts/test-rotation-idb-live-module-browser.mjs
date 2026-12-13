
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const root=new URL('./',import.meta.url);

const original=await readFile(new URL('../play-start.js',root),'utf8');
const sender=original.replace(/^const path = .*;$/m,"const path = '/rpc/';")
 .replace(/^const publishableKey = .*;$/m,"const publishableKey = 'fixture';")
 .replace("const officialOrigin = 'https://chameleonjp-lab.github.io';","const officialOrigin = window.location.origin;");
assert.notEqual(original,sender);
const activeJournal=await readFile(new URL('../play-start-backup.mjs',root),'utf8');
assert.ok(activeJournal.includes('export async function reserveRotationLegacyList'));
const oldJournal=activeJournal.replace(/export async function (reserveRotationLegacyList|finishRotationLegacyList|promoteRotationLegacyRow)/g,'async function $1');
async function exercise(engine,mode,attack){
const journal=mode==='old'?oldJournal:activeJournal;
const page="<!doctype html><meta charset=\"utf-8\"><title>Rotation start integration</title><script type=\"module\">\nconst t=Date.parse('2026-12-12T14:59:59Z'),ids=Array.from({length:17},(_,i)=>'e0000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));\nconst check=(x,msg)=>{if(!x)throw Error(msg)};\nconst until=async(f,c,msg)=>{for(let i=0;i<150;i++){let r=await f();if(c(r))return r;await new Promise(resolve=>setTimeout(resolve,40));}throw Error(msg);};\nconst read=()=>fetch('/snapshot').then(x=>x.json());\nconst add=async()=>{const el=document.createElement('iframe');el.src='/worker';document.body.append(el);const api=await until(()=>el.contentWindow.io,Boolean,'worker start');return {api,el};};\nconst wake=(handles,clock)=>handles.forEach(({api})=>api.wake(clock));\ntry{\n const {mode,attack}=await fetch('/config').then(x=>x.json());\n let a=await add(),b=await add();\n if(mode==='group'){\n   let guarded=false;\n   const wrong={id:ids[0],time:t,slug:'liquid_reversi',mode:'default',batch:false};\n   try{await a.api.promote(wrong,t,()=>{throw Error('foreign row handoff callback ran');});}\n   catch(e){guarded=e.name==='TypeError';}\n   check(guarded,'group promotion must reject foreign collector inputs');\n }\n for(const id of ids)check(await a.api.recordPlayStart.durable('rotation_reversi',{id,mode:'default',startedAt:t,legacyOwned:true}),'persist rejected');\n check((await a.api.listFallback()).length===17,'not all receipts persisted');\n wake([a,b],t+59_999);\n await new Promise(resolve=>setTimeout(resolve,120));check((await read()).count===0,'early network');\n let clock=t+60_000;\n wake([a,b],clock);\n if(attack==='partial'){\n   const tail=await until(()=>a.api.listFallback(),rows=>rows.length===16,'partial reply did not remove exactly one receipt');\n   const first=(await read()).rounds[0];\n   const firstAck=first.keys[0];\n   check(tail.every(row=>row.time===t)&&!tail.some(row=>row.id===firstAck),'partial ACK changed original receipt or failed to remove exact ID');\n   const parked=tail.filter(row=>first.keys.includes(row.id));\n   check(parked.length===15&&parked.every(row=>row.retryNotBefore>=clock+120_000),'partial refusal must park exactly the submitted IDs');\n   const other=tail.find(row=>!first.keys.includes(row.id));\n   check(other&&other.retryNotBefore===undefined,'unsubmitted receipt was wrongly parked');\n   clock+=60_001;wake([a,b],clock);\n   await until(()=>a.api.listFallback(),rows=>rows.length===15,'unsubmitted receipt was blocked by partial refusal');\n   check((await read()).rounds[1].keys.join(',')===other.id,'expected only unsubmitted receipt at second window');\n   clock=Math.max(...parked.map(row=>row.retryNotBefore));wake([a,b],clock);\n   await until(()=>a.api.listFallback(),rows=>rows.length===0,'partial retry did not finish');\n   const det=await read();\n   check(det.count===3&&det.accepted.length===17&&ids.every(id=>det.accepted.includes(id)),'partial retry did not reconcile exact IDs');\n   await fetch('/result',{method:'POST',body:JSON.stringify({ok:true,unique:det.accepted.length})});\n }else{\n if(attack!=='none'){\n   const retry=await until(()=>a.api.readLegacyRetry(),x=>x?.attempts===1,'missing durable backoff');\n   const recovered=await a.api.listFallback();\n   check(recovered.length===17&&recovered.every(row=>row.time===t&&ids.includes(row.id)),'bad reply discarded or changed a receipt');\n   check((await read()).count===1,'parallel duplicate send');\n   check(retry.due>=clock+(attack==='throttle'?120_000:60_000),'retry floor');\n   a.el.remove();b.el.remove();\n   a=await add();b=await add();\n   wake([a,b],retry.due-1);\n   await new Promise(resolve=>setTimeout(resolve,120));check((await read()).count===1,'retry sent early');\n   clock=retry.due;wake([a,b],clock);\n }\n let remaining=17;\n const expected=mode==='group' ? 2 : 17;\n for(let i=0;i<expected;i++){\n   remaining=mode==='group'?Math.max(0,remaining-16):remaining-1;\n   await until(()=>a.api.listFallback(),x=>x.length===remaining,'remaining '+remaining);\n   if(remaining){clock+=60_001;wake([a,b],clock);}\n }\n const info=await read();\n check(info.count===expected+(attack==='none'?0:1),'unexpected network calls '+info.count);\n check(ids.every(id=>info.accepted.includes(id))&&info.accepted.length===17,'incorrect dedup');\n await fetch('/result',{method:'POST',body:JSON.stringify({ok:true,unique:info.accepted.length})});\n }\n}catch(e){await fetch('/result',{method:'POST',body:JSON.stringify({ok:false,message:e.message})});}\n</script>";
const worker="<!doctype html><meta charset=\"utf-8\"><script>\nwindow.now=Date.parse('2026-12-12T14:59:59Z');\nwindow.connected=false;\nconst args=new URLSearchParams(location.search);\nif(args.get('storage')!=='ok')Object.defineProperty(window,'localStorage',{get(){throw new DOMException('fixture','SecurityError');}});\nObject.defineProperty(navigator,'locks',{get:()=>undefined});\nObject.defineProperty(navigator,'onLine',{get:()=>window.connected});\nDate.now=()=>window.now;\n</script><script type=\"module\">\nimport {recordPlayStart} from '/play-start.js';\nimport * as journal from '/play-start-backup.mjs';\nwindow.io={recordPlayStart,listFallback:journal.listFallback,readLegacyRetry:journal.readLegacyRetry,promote:journal.promoteRotationLegacyRow,wake(t){window.now=t;window.connected=true;window.dispatchEvent(new Event('online'));}};\n</script>";
let seen=new Set(), count=0, report, rounds=[];
let server=createServer(async(req,res)=>{
 if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end(page);}
 if(req.url?.startsWith('/worker')){res.setHeader('Content-Type','text/html');return res.end(worker);}
 if(req.url==='/play-start.js'||req.url==='/play-start-backup.mjs'){res.setHeader('Content-Type','text/javascript');return res.end(req.url==='/play-start.js'?sender:journal);}
 if(req.url==='/config'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({mode,attack}));}
 if(req.url==='/snapshot'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({count,rounds,accepted:[...seen]}));}
 if(req.url==='/result'){let data='';for await(const b of req)data+=b;report=JSON.parse(data);return res.end('ok');}
 if(req.url==='/rpc/lab_record_play_start_list_v1'&&req.method==='POST'){
   let body='';for await(const b of req)body+=b;
   const x=JSON.parse(body);
   assert.equal(x.p_game_slug,'rotation_reversi');
   const keys=x.p_play_ids;
   assert.ok(keys.length>0&&keys.length<=16);
   count++;
   if(count===1&&attack==='throttle'){
     rounds.push({keys,upload:Buffer.byteLength(body),download:0,receipt:429});
     res.writeHead(429,{'retry-after':'120'});return res.end('');
   }
   const admitted=count===1&&attack==='partial'?keys.slice(0,1):keys;
   for(const id of admitted)seen.add(id);
   const decision=count===1&&attack==='malformed'?[admitted[0],'unexpected ID']:admitted;
   const output=JSON.stringify(decision);rounds.push({keys,upload:Buffer.byteLength(body),download:Buffer.byteLength(output),receipt:200});
   if (count===1&&attack==='lost') return req.socket.destroy();
   res.setHeader('Content-Type','application/json');return res.end(output);
 }
 res.writeHead(404);res.end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const address='http://127.0.0.1:'+server.address().port;
try{
 const browser=await engine.launch();
 try{
  const context=await browser.newContext({serviceWorkers:'block'});
  const tab=await context.newPage();
  const failures=[];
  tab.on('pageerror',e=>failures.push(e.message));
  await context.route('**/*',route=>new URL(route.request().url()).origin===address?route.continue():route.abort());
  await tab.goto(address+'/');
  const end=Date.now()+20000;
  while(!report&&Date.now()<end)await new Promise(resolve=>setTimeout(resolve,70));
  assert.ok(report,'fixture result missing: '+JSON.stringify({failures,rounds}));
  assert.ok(report.ok,JSON.stringify({report,count,rounds:rounds.map(x=>x.keys.length)}));
  assert.deepEqual(failures,[]);
  assert.equal(seen.size,17);
  console.log(JSON.stringify({engine:engine.name(),mode,attack,count,batches:rounds.map(x=>x.keys.length),sent:rounds.reduce((a,x)=>a+x.upload,0),receiverResponseJson:rounds.reduce((a,x)=>a+x.download,0),...report}));
 }finally{await browser.close();}
}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
}
for(const engine of process.argv.includes('--webkit')?[webkit]:[chromium]){
 for(const [mode,attack] of [['old','none'],['group','none'],['group','lost'],['group','throttle'],['group','partial'],['group','malformed']]){
  await exercise(engine,mode,attack);
 }
}
