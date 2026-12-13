import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const source=await readFile(new URL('../play-start-backup.mjs',import.meta.url),'utf8');
const name='reserveLegacyRetry(row, now, due)';
const guard='if(!matches(entry,row))return {gone:true};';
const parked='Number.isSafeInteger(entry.retryNotBefore)';
const claimLine='  const value={id:throttleId,startedAt:now,due,attempts:previous?.attempts??0,...turnFields(previous,now)};';
// This comparison only rehearses the old single-record API. Group reservations
// may use the same validation wording; never patch those helpers as well.
const oneStart=source.indexOf('export async function reserveLegacyRetry(');
const oneEnd=source.indexOf('export async function finishLegacyRetry(',oneStart);
assert.ok(oneStart>=0&&oneEnd>oneStart);
const singleReceipt=source.slice(oneStart,oneEnd);
for(const anchor of [name,guard,parked,claimLine])assert.equal(singleReceipt.split(anchor).length,2);
const candidateSingle=singleReceipt.replace(name,'reserveLegacyRetry(row, now, due, verifyPrimary=null)')
 .replace(guard,'if(!matches(entry,row)&&(!verifyPrimary||entry))return {gone:true};')
 .replace(parked,'Number.isSafeInteger(entry?.retryNotBefore)')
 .replace(claimLine,'  if(!entry&&!verifyPrimary())return {gone:true};\n'+claimLine);
const candidate=source.slice(0,oneStart)+candidateSingle+source.slice(oneEnd);
// All routes are local Playwright fulfillments, no production request.
const origin='http://localhost:32093',slug='rotation_reversi',mode='default';
const retained='chameleonjp-lab:play-start-retained:v2:';
const id='bb9981cc-5637-472c-b4b7-a19d556c2718';
const other='87c2a578-18fa-417a-a716-c09a249d250f';
const startedAt=Date.UTC(2026,11,10,14,59,59);
const row={id,slug,mode,time:startedAt,batch:false};
const retryAt=startedAt+125000;
const first=startedAt+60000, until=first+60000;
const engine=process.argv.includes('--webkit')?webkit:chromium;
const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
try{
 const c=await browser.newContext({serviceWorkers:'block'});
 const unexpected=[];
 await c.routeWebSocket('**/*',s=>s.close());
 await c.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin===origin&&req.method()==='GET'){
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<title>local reservation fixture</title>'});
   if(u.pathname==='/old.mjs')return route.fulfill({contentType:'text/javascript',body:source});
   if(u.pathname==='/candidate.mjs')return route.fulfill({contentType:'text/javascript',body:candidate});
  }
  unexpected.push(u.origin+u.pathname);return route.abort();
 });
 const a=await c.newPage(), b=await c.newPage();
 await Promise.all([a.goto(origin),b.goto(origin)]);
 await a.evaluate(({retained,row,other})=>{
  localStorage.setItem(retained+row.id,JSON.stringify(row));
  localStorage.setItem(retained+other,JSON.stringify({...row,id:other}));
 },{retained,row,other});
 const baseline=await a.evaluate(async ({row,first,until})=>{
  return (await import('/old.mjs')).reserveLegacyRetry(row,first,until);
 },{row,first,until});
 assert.equal(baseline.gone,true,'current journal gate must stay strict without explicit primary evidence');
 const book=(page,now,due,verify=true)=>page.evaluate(async ({retained,row,now,due,verify})=>{
  const m=await import('/candidate.mjs');
  const stillExact=()=>{
   const primary=JSON.parse(localStorage.getItem(retained+row.id)||'null');
   return primary?.id===row.id&&primary?.slug===row.slug&&
    primary?.mode===row.mode&&primary?.time===row.time&&primary?.batch===false;
  };
  return m.reserveLegacyRetry(row,now,due,verify?stillExact:null);
 },{retained,row,now,due,verify});
 assert.equal((await book(a,first,until,false)).gone,true);
 const concurrent=await Promise.all([book(a,first,until),book(b,first,until)]);
 const winners=concurrent.filter(x=>x.claim),waiting=concurrent.filter(x=>x.retry);
 assert.equal(winners.length,1);
 assert.equal(waiting.length,1);
 assert.equal(waiting[0].retry.due,until);
 await a.evaluate(async ({claim,retryAt})=>{
  await (await import('/old.mjs')).finishLegacyRetry(claim,retryAt,1);
 },{claim:winners[0].claim,retryAt});
 const reopened=await c.newPage();
 await reopened.goto(origin);
 assert.equal((await book(reopened,retryAt-1,retryAt+60000)).retry?.due,retryAt);
 const second=await book(reopened,retryAt,retryAt+60000);
 assert.equal(second.claim?.attempts,1);
 const verify=await reopened.evaluate(async ({retained,row,other})=>({
  original:JSON.parse(localStorage.getItem(retained+row.id)),
  other:JSON.parse(localStorage.getItem(retained+other)),
  journal:(await (await import('/old.mjs')).listFallback()).length,
 }),{retained,row,other});
 assert.deepEqual(verify,{original:row,other:{...row,id:other},journal:0},
   'reservation and retries must not mutate primary records or invent a journal row');
 await a.evaluate(async row=>{
  await (await import('/old.mjs')).saveFallback({...row,time:row.time+1});
 },row);
 const mismatch=await book(b,retryAt+60000,retryAt+120000);
 assert.equal(mismatch.gone,true,'different journal identity must not be overwritten or reserved');
 const stale=await b.evaluate(async ({retained,row,other,now})=>{
  const m=await import('/candidate.mjs');
  const key=retained+other;
  const verified=JSON.parse(localStorage.getItem(key));
  const delayedClaim=m.reserveLegacyRetry(verified,now,now+60000,()=>{
   const current=JSON.parse(localStorage.getItem(key)||'null');
   return current?.id===verified.id&&current?.time===verified.time&&
    current?.slug===verified.slug&&current?.mode===verified.mode&&current?.batch===false;
  });
  localStorage.setItem(key,JSON.stringify({...verified,time:row.time+1}));
  return {claim:await delayedClaim,stored:JSON.parse(localStorage.getItem(key)),retry:await m.readLegacyRetry()};
 },{retained,row,other,now:retryAt+60001});
 assert.equal(stale.claim.gone,true,'a verified snapshot is not permission to send after the identity changes');
 assert.equal(stale.stored.time,row.time+1);
 assert.equal(stale.retry.due,retryAt+60000,'stale claim must not advance cooldown');
 assert.deepEqual(unexpected,[]);
 console.log(engine.name()+': primary-only reservation races, lost response cooldown, and retained original UUID/time verified');
}finally{
 await browser.close();
}
