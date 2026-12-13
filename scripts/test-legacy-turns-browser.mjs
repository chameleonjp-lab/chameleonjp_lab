// Local storage integration only. No deployed origin, API, server claim or device test.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
const engine=process.argv[2];
assert.ok(['chromium','webkit'].includes(engine));
const origin='http://127.0.0.1:17943';
const load=name=>readFile(new URL('../'+name,import.meta.url),'utf8');
const backup=await load('play-start-backup.mjs');
const core=(await load('play-start.js'))
  .replace(/^const path = .*;$/m,"const path = '/mock/';")
  .replace(/^const publishableKey = .*;$/m,"const publishableKey = 'offline';")
  .replace(/^const officialOrigins = .*;$/m,'const officialOrigins = new Set([location.origin]);')
  +'\nexport {recoverFallback,drainLegacy,fallbackWrites};';
assert.ok(!core.includes('supabase.co')&&!core.includes('sb_publishable_'));
const browser=await ({chromium,webkit})[engine].launch();
const t=Date.parse('2026-12-31T14:59:59.999Z'),min=60000;
const receipt=(slug,n)=>({slug,id:'aaaaaaaa-1111-4111-8111-'+String(n).padStart(12,'0'),time:t-20+n});
try{
 for(const lane of ['local','kakomare','rotation_reversi']){
  const local=lane==='local', list=lane==='rotation_reversi';
  const seed=local?[...Array.from({length:16},(_,i)=>receipt('kakomare',i)),receipt('other',16)]:
    [receipt('a',1),receipt('a',2),receipt(lane,3),receipt(lane,4)];
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const unexpected=[];
  await ctx.routeWebSocket('**/*',ws=>{unexpected.push(ws.url());void ws.close()});
  await ctx.route('**/*',route=>{
    const r=route.request();
    if(r.method()==='GET'){
      if(r.url()===origin+'/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>offline</title><link rel="icon" href="data:,">'});
      if(r.url()===origin+'/play-start.js'||r.url()===origin+'/play-start-backup.mjs')
        return route.fulfill({contentType:'text/javascript',body:r.url().endsWith('backup.mjs')?backup:core});
    }
    unexpected.push(r.url());return route.abort();
  });
  // The old page really closes, but an in-flight response is simulated by a
  // never-resolved fetch promise. The wall clock and wake are explicit.
  let page;
  async function reopen(at){
    if(page)await page.close();
    page=await ctx.newPage();await page.goto(origin+'/');
    await page.evaluate(async({at,local})=>{
      Date.now=()=>at;Math.random=()=>0;
      if(!local)Object.defineProperty(window,'localStorage',{value:undefined});
      Object.defineProperty(navigator,'onLine',{get:()=>window.online===true});
      window.requests=[];
      window.fetch=async(path,opts)=>{
        const body=JSON.parse(opts.body);
        requests.push({method:opts.method,path,body,at:Date.now()});
        if(window.reply==='interrupt')return new Promise(()=>{});
        if(window.reply==='busy')return {ok:false,status:503,headers:new Headers({'retry-after':'600'})};
        return {ok:true,json:async()=>body.p_play_ids?[]:window.reply==='accept'};
      };
      window.m=await import('/play-start.js');
      window.j=await import('/play-start-backup.mjs');
      await m.recoverFallback();
    },{at,local});
  }
  async function snapshot(expected){
    const state=await page.evaluate(async local=>{
      await m.fallbackWrites;
      const {rows}=await j.readFallbackState();
      const prefix='chameleonjp-lab:play-start-retained:v2:';
      if(local&&rows.length)throw Error('unexpected journal copies');
      return {rows:local?Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>JSON.parse(localStorage.getItem(k))):rows,
        retry:local?JSON.parse(localStorage.getItem('chameleonjp-lab:play-start-legacy-retry:v2')):await j.readLegacyRetry()};
    },local);
    const actual=state.rows.map(({slug,id,time})=>({slug,id,time})).sort((a,b)=>a.time-b.time);
    assert.deepEqual(actual,expected);
    return state.retry;
  }
  async function dispatch(at,reply,expected){
    await reopen(at);
    await page.evaluate(async reply=>{
      window.reply=reply;window.online=true;
      const sending=m.drainLegacy(false);
      if(reply!=='interrupt'){await sending;window.online=false}
    },reply);
    if(reply==='interrupt')await page.waitForFunction(()=>window.requests.length>0);
    const requests=await page.evaluate(()=>window.requests);
    const body=expected&&{p_game_slug:expected[0].slug,...(list&&expected[0].slug===lane?
      {p_play_ids:expected.map(x=>x.id)}:{p_play_id:expected[0].id})};
    assert.deepEqual(requests,body?[{at,body,method:'POST',path:body.p_play_ids?'/mock/lab_record_play_start_list_v1':'/mock/lab_record_play_start_v1'}]:[]);
  }
  await reopen(t);
  await page.evaluate(async({seed,local})=>{
    for(const {slug,id,time} of seed){
      const store=local?m.recordPlayStart:m.recordPlayStart.durable;
      if(!await store(slug,{id,startedAt:time}))throw Error('missing seed');
    }
    await m.recoverFallback();
  },{seed,local});
  await snapshot(seed);
  await dispatch(t+min,'refuse',[seed[0]]);
  const turn={slug:seed[0].slug,at:t+min};
  assert.deepEqual((await snapshot(seed)).turn,turn);
  if(local){
    await dispatch(t+2*min,'accept',[seed[16]]);
    await snapshot(seed.slice(0,16));
  }else{
    const target=list?seed.slice(2):[seed[2]];
    await dispatch(t+2*min,'interrupt',target);
    const reserved=await snapshot(seed);
    assert.deepEqual(reserved.turn,turn);assert.equal(reserved.due,t+3*min);
    await dispatch(reserved.due-1,'none',null);
    assert.deepEqual(await snapshot(seed),reserved);
    await dispatch(reserved.due,'busy',target);
    const retry=await snapshot(seed);
    assert.deepEqual(retry.turn,turn);assert.equal(retry.due,t+13*min);
    await dispatch(retry.due-1,'none',null);
    assert.deepEqual(await snapshot(seed),retry);
    await dispatch(retry.due,'refuse',target);
    assert.deepEqual((await snapshot(seed)).turn,{slug:lane,at:retry.due});
    await dispatch(retry.due+min,'accept',[seed[0]]);
    await snapshot(seed.slice(1));
  }
  await ctx.close();assert.deepEqual(unexpected,[]);
  console.log(engine,lane,'PASS');
 }
}finally{await browser.close()}
