import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { publishStatistics } from './publish-statistics.mjs';

test('publishes the public fields and fails before marking an incomplete build', async () => {
  const generated_at=new Date().toISOString();
  const stats={game:{total_play_count:8,player_count:1,private_field:'internal'}};
  const summary={ranked_players:1,total_plays:8,today_plays:1,last_7_plays:1,last_30_plays:1};
  const data={schema_version:1,generated_at,summary,stats,monthly:[],games:[
    {game_slug:'game',title:'Game',game_url:'https://chameleonjp-lab.github.io/game_path/',share_text:'Play https://chameleonjp-lab.github.io/game_path/',is_active:true,private_field:'internal'}
  ]};
  const row={rank_no:1,display_name:'example',best_score:4,first_score:2,play_count:8,private_field:'internal'};
  const tabs=Object.fromEntries(['first','best','plays'].map(k=>[k,{rows:[row],more:false}]));
  async function fixture() {
    const dir=await mkdtemp(join(tmpdir(),'published-lab-'));
    await writeFile(join(dir,'index.html'),'<head><script defer src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script></head>const SUPABASE_URL = "https://mlpnjgezrnhdxsxolyzj.supabase.co"; const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_fixture";');
    await writeFile(join(dir,'ranking.html'),'<head></head>');
    await writeFile(join(dir,'inubo-ranking.html'),'<head></head>');
    return dir;
  }
  let reads=0;
  const request=async url=>({ok:true,json:async()=>{reads++;if(url.pathname==='/rest/v1/games')return data.games;return url.pathname.endsWith('lab_public_stats_v1') ? data : {game:{generated_at,tabs}};}});
  const dir=await fixture();
  await publishStatistics(dir,request);
  assert.equal(reads,3);
  const counts=JSON.parse(await readFile(join(dir,'public-stats.json'),'utf8'));
  const ranks=JSON.parse(await readFile(join(dir,'ranking-index.json'),'utf8')).data;
  for(const document of [counts,ranks]) {
    assert.equal(document.games[0].game_slug,'game');
    assert.equal(document.games[0].game_url,'https://chameleonjp.com/game_path/');
    assert.equal(document.games[0].share_text,'Play https://chameleonjp.com/game_path/');
    assert.equal(document.stats.game.total_play_count,8);
  }
  assert.equal(data.games[0].game_url,'https://chameleonjp-lab.github.io/game_path/');
  for (const bad of ['https://chameleonjp-lab.github.io.invalid/game/','https://chameleonjp.com/game/?other=1']) {
    data.games[0].game_url=bad;
    await assert.rejects(publishStatistics(await fixture(),request),/Unexpected game URL/);
  }
  data.games[0].game_url='https://chameleonjp.com/game_path/';
  for(const file of ['boards/game.json','public-stats.json','ranking-index.json']) assert.doesNotMatch(await readFile(join(dir,file),'utf8'),/internal|private_field/);
  assert.match(await readFile(join(dir,'ranking.html'),'utf8'),/lab-public-statistics/);
  assert.doesNotMatch(await readFile(join(dir,'index.html'),'utf8'),/cdn.jsdelivr.net/);
  const spinner=await fixture();
  data.games.push({game_slug:'head_spinner',title:'ヘッドスピナー',is_active:true,game_url:'https://chameleonjp.com/head_spinner/'});
  stats.head_spinner={total_play_count:0};
  await publishStatistics(spinner,request);
  const published=JSON.parse(await readFile(join(spinner,'public-stats.json'),'utf8'));
  assert.deepEqual(published.stats.head_spinner,{total_play_count:0});
  assert.doesNotMatch(await readFile(join(spinner,'ranking-index.json'),'utf8'),/head_spinner/);
  await assert.rejects(readFile(join(spinner,'boards/head_spinner.json')), {code:'ENOENT'});
  stats.head_spinner.player_count=0;
  await assert.rejects(publishStatistics(await fixture(),request),/invalid public statistics/);
  delete stats.head_spinner;
  data.games.pop();
  const story=await fixture();
  data.games.push({game_slug:'inu_to_amayadori',title:'とある村で犬を雨宿りさせる事になった',is_active:true,game_url:'https://chameleonjp.com/inu_to_amayadori/'});
  stats.inu_to_amayadori={total_play_count:2,player_count:0};
  await publishStatistics(story,request);
  assert.deepEqual(JSON.parse(await readFile(join(story,'public-stats.json'),'utf8')).stats.inu_to_amayadori,{total_play_count:2});
  assert.doesNotMatch(await readFile(join(story,'ranking-index.json'),'utf8'),/inu_to_amayadori/);
  await assert.rejects(readFile(join(story,'boards/inu_to_amayadori.json')), {code:'ENOENT'});
  data.games.pop();
  delete stats.inu_to_amayadori;
  for(const [slug,title] of [['kubitori_hyakushou','首獲り百姓'],['usagi_no_hoshihiroi','うさぎの星拾い'],['irregular','イレギュラー'],['santa_-flyingdisc','12月26日のサンタ'],['korenanda','コレナンダ'],['100m_hashigo','100mのはしご'],['sruatnec','スロウタンケ'],['bonnoumekkyaku_joyanokane','煩悩滅却の一打　除夜の鐘']]) {
    const stage=await fixture();
    data.games.push({game_slug:slug,title,is_active:true,game_url:'https://chameleonjp.com/'+(slug==='santa_-flyingdisc'?'santa_flyingdisc':slug)+'/'});
    stats[slug]={total_play_count:5,player_count:0};
    data.monthly.push({game_slug:slug,play_count:4});
    await publishStatistics(stage,request);
    const doc=JSON.parse(await readFile(join(stage,'public-stats.json'),'utf8'));
    assert.deepEqual(doc.stats[slug],{total_play_count:5});
    assert.deepEqual(doc.monthly,data.monthly);
    assert.doesNotMatch(await readFile(join(stage,'ranking-index.json'),'utf8'),new RegExp(slug));
    await assert.rejects(readFile(join(stage,'boards/'+slug+'.json')), {code:'ENOENT'});
    data.games.pop();
    data.monthly.pop();
    delete stats[slug];
  }
  const incomplete=await fixture();
  data.games.push({...data.games[0],game_slug:'missing'});
  stats.missing=stats.game;
  await assert.rejects(publishStatistics(incomplete,request),/Missing ranking for missing/);
  assert.doesNotMatch(await readFile(join(incomplete,'ranking.html'),'utf8'),/lab-public-statistics/);
  data.games.pop();
  await assert.rejects(publishStatistics(await fixture(),async url=>url.pathname.endsWith('lab_common_board_exports_v1')
    ? Response.json({game:{generated_at,tabs},missing:{generated_at,tabs}}) : request(url)),/Inactive ranking/);
  const bad=await fixture();
  tabs.best.more=true;
  await assert.rejects(publishStatistics(bad,request),/Invalid ranking size/);
  assert.doesNotMatch(await readFile(join(bad,'ranking.html'),'utf8'),/lab-public-statistics/);
});

import {firstPages,digest} from '../ranking-files.mjs';
import {publicRows} from './publish-detail.mjs';
import {logWindow} from './log-window.mjs';

test('log investigations reject a missing time bound, a broad scan and unrecognized sources',()=>{
  const source='edge_logs', start='2026-01-01T09:00:00+09:00',end='2026-01-01T09:05:00+09:00';
  const q=logWindow(source,start,end);
  assert.equal(q.iso_timestamp_start,'2026-01-01T00:00:00.000Z');
  assert.equal(q.iso_timestamp_end,'2026-01-01T00:05:00.000Z');
  for(const args of [[source,start],[source,end,start],[source,start,'2026-01-01T09:15:01+09:00'],
    ['*',start,end],[source,start,end,Date.parse(start)],[source,start.slice(0,19),end]]) {
    assert.throws(()=>logWindow(...args));
  }
});

test('dedicated first pages exclude private fields and reject bad ranks, waves and cursors',()=>{
  for (const spec of firstPages) {
    const row=Object.fromEntries(spec.fields.map(k=>[k,1]));
    Object.assign(row,{display_name:'public',has_more:false,losses:0,draws:0,length_meters:50,secret:'private'});
    assert.equal(publicRows(spec,[row])[0].secret,undefined);
    assert.throws(()=>publicRows(spec,[{...row,rank_no:0,rank:0}]));
    if(spec.slug==='ikagetto') assert.throws(()=>publicRows(spec,[{...row,has_more:true}]));
    if(spec.slug==='medjedshin_ha_mamotteru') assert.throws(()=>publicRows(spec,[{...row,wave:0}]));
  }
});

test('one first-page read for concurrent tabs, retained on 503, invalid bytes or older release, recovered after retry',async t=>{
  const path='boards/fixture.json', storage=new Map();
  let now=Date.now(),calls=0,status=503;
  const revision=async ms=>{
    const generated_at=new Date(ms).toISOString();
    const tabs={best:{rows:[{rank_no:1}],more:false}};
    return {path,generated_at,tabs,sha256:await digest([path,generated_at,{generated_at,tabs}])};
  };
  let doc=await revision(now);
  const original=doc.generated_at;
  t.mock.method(Date,'now',()=>now);
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url,'./'+path);
    calls++;
    return Response.json(doc,{status});
  });
  globalThis.document={getElementById:()=>null};
  globalThis.sessionStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  t.after(()=>{delete globalThis.document; delete globalThis.sessionStorage;});
  const {board}=await import('../ranking-files.mjs?cache-test');
  await assert.rejects(board('fixture'));
  status=200;
  await Promise.all([board('fixture'),board('fixture'),board('fixture')]);
  assert.equal(calls,2);
  now+=120000;
  status=503;
  const reload=(await import('../ranking-files.mjs?reload-test')).board;
  assert.equal((await reload('fixture')).generated_at,original);
  status=200;
  now+=5001;
  doc={...doc,tabs:{}};
  assert.ok((await reload('fixture')).tabs.best);
  now+=5001;
  doc=await revision(now-200000);
  assert.equal((await reload('fixture')).generated_at,original);
  now+=5001;
  doc=await revision(now);
  assert.equal((await reload('fixture')).generated_at,doc.generated_at);
  now+=7*3600000;
  status=503;
  await assert.rejects(reload('fixture'));
  status=200;
  doc=await revision(now);
  await reload('fixture');
  now+=120000;
  status=429;
  assert.equal((await reload('fixture')).generated_at,doc.generated_at);
  now+=5001;
  status=404;
  await assert.rejects(reload('fixture'),{withdrawn:true});
  assert.equal(storage.size,0);
  status=503;
  await assert.rejects(reload('fixture'));
});

test('an older successful Pages response is labeled without the short retry interval', async () => {
  const source=await readFile(new URL('../ranking-files.mjs',import.meta.url),'utf8');
  const base=Date.parse('2026-12-12T00:00:00Z'), hour=3600000;
  let now=base, calls=0, status=200;
  let generated_at=new Date(base-8*hour).toISOString();
  const banner={hidden:true,textContent:''};
  const document={documentElement:{lang:'en'},getElementById:()=>banner};
  const saved=new Map();
  const store={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
  class Clock extends Date { static now(){return now;} }
  const fetch=async()=>{
    calls++;
    const path='ranking-index.json', data={stats:{}};
    return {ok:status===200,status,json:async()=>({path,data,generated_at,sha256:await digest([path,generated_at,data])})};
  };
  const read=new Function('document','sessionStorage','Date','fetch',
    source.replaceAll(/^export /gm,'')+'\nreturn directory;')(document,store,Clock,fetch);
  await read();
  assert.equal(banner.hidden,false,'an old 200 in a fresh tab must be labeled');
  assert.ok(banner.textContent.includes(new Date(generated_at).toLocaleString('en')));
  now+=5000;
  await read();
  assert.equal(calls,1,'old 200 retains the normal interval');
  now+=110000;
  generated_at=new Date(now).toISOString();
  await read();
  assert.equal(banner.hidden,true);
  now+=8*hour;
  await read();
  assert.equal(banner.hidden,false,'an open tab must label its published snapshot once aged');
  now+=110000;
  generated_at=new Date(now-5*hour).toISOString();
  await read();
  status=503;
  now+=110000;
  await read();
  assert.equal(banner.hidden,false,'a 503 still allows a saved copy within six hours');
  const retries=calls;
  status=404;
  now+=5000;
  await assert.rejects(()=>read(),/no longer available/);
  assert.equal(calls,retries+1,'503 still uses the short interval');
  assert.equal(banner.hidden,true);
  assert.equal(saved.size,0);
  status=503;
  await assert.rejects(()=>read(),/unavailable/,'a withdrawn snapshot must not be restored');
});
