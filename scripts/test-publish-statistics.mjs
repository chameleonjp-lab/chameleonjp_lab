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
    {game_slug:'game',title:'Game',game_url:'https://example.org/',is_active:true,private_field:'internal'}
  ]};
  const row={rank_no:1,display_name:'example',best_score:4,first_score:2,play_count:8,private_field:'internal'};
  const tabs=Object.fromEntries(['first','best','plays'].map(k=>[k,{rows:[row],more:false}]));
  async function fixture() {
    const dir=await mkdtemp(join(tmpdir(),'published-lab-'));
    await writeFile(join(dir,'index.html'),'<head><script defer src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script></head>const SUPABASE_URL = "https://mlpnjgezrnhdxsxolyzj.supabase.co"; const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_fixture";');
    await writeFile(join(dir,'ranking.html'),'<head></head>');
    return dir;
  }
  let reads=0;
  const request=async url=>({ok:true,json:async()=>{reads++;return url.pathname.endsWith('lab_public_stats_v1') ? data : {game:{generated_at,tabs}};}});
  const dir=await fixture();
  await publishStatistics(dir,request);
  assert.equal(reads,2);
  for(const file of ['boards/game.json','public-stats.json']) assert.doesNotMatch(await readFile(join(dir,file),'utf8'),/internal|private_field/);
  assert.match(await readFile(join(dir,'ranking.html'),'utf8'),/lab-public-statistics/);
  assert.doesNotMatch(await readFile(join(dir,'index.html'),'utf8'),/cdn.jsdelivr.net/);
  const bad=await fixture();
  tabs.best.more=true;
  await assert.rejects(publishStatistics(bad,request),/Invalid ranking size/);
  assert.doesNotMatch(await readFile(join(bad,'ranking.html'),'utf8'),/lab-public-statistics/);
});
