import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const browser=await createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')[engine].launch();
const origin='https://chameleonjp.com';
const files=new Map(await Promise.all(['play-start.js','play-start-batch.mjs','play-start-backup.mjs'].map(async name=>
  ['/chameleonjp_lab/'+name,await readFile(new URL('../'+name,import.meta.url))])));
try{
 for(const slug of ['kubitori_hyakushou','porch_pirate','usagi_no_hoshihiroi','irregular','santa_-flyingdisc','korenanda','inu_to_amayadori','rotation_reversi']){
  const ctx=await browser.newContext({serviceWorkers:'block'}), posts=[];
  await ctx.route('**/*',route=>{
    const req=route.request(), u=new URL(req.url());
    if(u.origin===origin){
      if(files.has(u.pathname))return route.fulfill({body:files.get(u.pathname),contentType:'text/javascript'});
      return route.fulfill({body:'<!doctype html><title>test</title>',contentType:'text/html'});
    }
    const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'apikey,content-type'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(!u.pathname.endsWith('/lab_record_play_start_batch_v1')){posts.push(u.pathname);return route.abort();}
    const payload=req.postDataJSON();posts.push(payload);
    return route.fulfill({headers,json:{status:'accepted',accepted_total:payload.p_total}});
  });
  const page=await ctx.newPage();
  await page.addInitScript(()=>{
    const started=performance.now();
    Date.now=()=>1798101360000+Math.floor(performance.now()-started);
  });
  await page.goto(origin+'/'+(slug==='santa_-flyingdisc'?'santa_flyingdisc':slug)+'/');
  await page.evaluate(async slug=>{
    const {recordPlayStart:start}=await import('/chameleonjp_lab/play-start.js');
    const ids=Array.from({length:20},()=>crypto.randomUUID());
    const startedAt=Date.now();
    for(const id of [...ids,ids[0]]){
      const ok=slug==='rotation_reversi'?await start.durable(slug,{id,startedAt}):start(slug,{id,startedAt});
      if(!ok)throw Error('handoff failed');
    }
  },slug);
  let acked=false;
  for(let i=0;i<120&&!acked;i++){
    await page.waitForTimeout(150);
    if(!posts.length)continue;
    acked=await page.evaluate(async ()=>{
      const db=await new Promise((resolve,reject)=>{
        const request=indexedDB.open('chameleonjp-lab-play-start-batch-v2');
        request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
      });
      try {
        if(!db.objectStoreNames.contains('buckets'))return false;
        return await new Promise(resolve=>{
          const q=db.transaction('buckets').objectStore('buckets').getAll();
          q.onsuccess=()=>resolve(q.result.some(b=>b.total===20&&b.ack===20));
        });
      } finally {db.close();}
    });
  }
  assert.ok(acked,slug+' missing acknowledgment: '+JSON.stringify(posts));
  assert.equal(posts.length,1);assert.equal(posts[0].p_game_slug,slug);assert.equal(posts[0].p_total,20);
  assert.ok(!('p_play_ids' in posts[0]));
  console.log(engine,slug,'20 distinct starts + duplicate -> one accepted total');
  await ctx.close();
 }
}finally{await browser.close();}
