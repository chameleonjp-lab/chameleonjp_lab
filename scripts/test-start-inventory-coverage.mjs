import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const root=new URL('../',import.meta.url);
const read=path=>readFile(new URL(path,root),'utf8');

test('every public catalog title maps to a repository and each archived counting key once',async()=>{
 const [html,raw,inventory]=await Promise.all([
  read('games.html'),read('catalog/games.json'),
  read('docs/chameleonjp-lab/27_start_batch_title_inventory.md')
 ]);
 const visible=[...html.matchAll(/<h3 id="title-([^"]+)"><a[^>]+href="\/([a-zA-Z0-9_-]+)\/"/g)];
 // The archived portfolio predates this separate play-only candidate.
 assert.equal((html.match(/<h3 id="title-head_spinner"><a itemprop="url" href="https:\/\/chameleonjp\.com\/head_spinner\/"/g)||[]).length,1);
 assert.doesNotMatch(html, /inu_to_amayadori|#story/);
 assert.equal(visible.length+1,(html.match(/<h3 id="title-/g)||[]).length,'only Head Spinner uses its canonical absolute path');
 assert.ok(visible.length>0,'catalog headings and repository URLs must remain parseable');
 assert.equal(new Set(visible.map(m=>m[1])).size,visible.length);
 const list=inventory.split('\n').flatMap(line=>{
   const m=/^\| (.+?) \| \[([^\]]+)\]\(https:\/\/github\.com\/chameleonjp-lab\/([^/)]+)\) \| ([^|]+) \|([^|]+)\|$/.exec(line);
   return m?[{repo:m[3],label:m[2],keys:[...m[4].matchAll(/`([a-z0-9_]+)`/g)].map(x=>x[1]),note:m[5]}]:[];
 });
 assert.equal(new Set(list.map(r=>r.repo)).size,list.length,'duplicated repository row');
 assert.ok(list.every(row=>row.repo===row.label));
 assert.deepEqual(list.map(row=>row.repo),visible.map(m=>m[2]),'catalog order/repository inventory are out of sync');
 const expected=JSON.parse(raw).games.filter(row=>row.is_active).map(row=>row.game_slug).sort();
 const inventoried=list.flatMap(r=>r.keys).sort();
 assert.deepEqual(inventoried,expected,'an archived key is omitted, assigned twice, or invented');
 const only=list.filter(r=>r.note.includes('対象外：'));
 assert.deepEqual(only.map(r=>r.repo),['rotation_reversi']);
 assert.deepEqual(only[0].keys,[]);
 const aliases={
  himatubushi:'nayuta_no_himatsubushi',suitekicatch:'suiteki_catch',juuden_ga:'juden_ga',
  kodomodemo_toketyau:'kodomo_demo_tokechau',toraniyasashiku:'torani_yasashiku'
 };
 for(const [repo,key] of Object.entries(aliases))assert.deepEqual(list.find(r=>r.repo===repo)?.keys,[key]);
 const archivedGap=list.filter(r=>!r.keys.length && !r.note.includes('対象外：')).map(r=>r.repo);
 assert.ok(archivedGap.length>0,'keep a nonempty control group apart from play-only games');
 const supplemental=inventory.split('\n').flatMap(line=>{
   const row=/^\| `([a-z0-9_]+)` \| `([a-z0-9_]+)` \| \[固定ソース\]\(https:\/\/github\.com\/chameleonjp-lab\/([a-z0-9_]+)\/blob\/([a-f0-9]{40})\/([^\s)]+)\) \| [^|]+ \|$/.exec(line);
   return row?[{repo:row[1],key:row[2],sourceRepo:row[3]}]:[];
 });
 assert.deepEqual(supplemental.map(row=>row.repo),archivedGap,'every gap needs one fixed source, in publication order');
 assert.equal(new Set(supplemental.map(row=>row.key)).size,supplemental.length,'duplicate active candidate key');
 assert.ok(supplemental.every(row=>row.repo===row.sourceRepo && !expected.includes(row.key)),
   'candidate evidence must refer to its own repository and must not be counted in the archived set');
 console.log(`inventory: ${list.length} public titles, ${list.length-only.length} tracked, ${expected.length} archived keys`);
});

test('rollout evidence covers the public portfolio without claiming a production cutover',async()=>{
 const [inventory,snapshot]=await Promise.all([
   read('docs/chameleonjp-lab/27_start_batch_title_inventory.md'),
   read('docs/chameleonjp-lab/31_start_count_evidence_snapshot_20261211.md')
 ]);
 const repos=inventory.split('\n').flatMap(line=>{
    const row=/^\| (.+?) \| \[([^\]]+)\]\(https:\/\/github\.com\/chameleonjp-lab\/([^/)]+)\) \| ([^|]+) \|([^|]+)\|$/.exec(line);
    return row?[{repo:row[3],playOnly:row[5].includes('対象外：')}]:[];
 });
 const evidence=snapshot.split('\n').filter(l=>/^\| `[a-z0-9_]+` \|/.test(l)).map(x=>x.split('|').slice(1,-1).map(s=>s.trim()));
 assert.deepEqual(evidence.map(x=>x[0].slice(1,-1)),repos.map(x=>x.repo),'portfolio order drift');
 let switched=0;
 for(const [i,row] of evidence.entries()){
   const {repo,playOnly}=repos[i];
   if(playOnly){
     assert.deepEqual(row.slice(2,6),['対象外','—','—','—']);
     continue;
   }
   assert.match(row[3],new RegExp('^\\[#\\d+\\]\\(https://github\\.com/chameleonjp-lab/'+repo+'/pull/\\d+\\) (?:未マージ|マージ済み) · `[a-f0-9]{12}`$'));
   assert.ok(row[3].split(`/${repo}/pull/`)[1].startsWith(row[3].match(/\[#(\d+)\]/)[1]+')'),'PR label and URL must agree');
   if(row[3].includes('未マージ'))assert.equal(row[5],'未配備','no published receipt for a non-merged PR');
   if(/本番受理済み|本番切替済み/.test(row.slice(3).join(' ')))switched++;
 }
 assert.equal(switched,0,'no live acceptance or rollout claim belongs in this snapshot');
});

const followup='docs/chameleonjp-lab/32_start_count_followup_20261211.json';
const validatedScopes={
 ikagetto:['釣り','解体','調理'],
 liquid_reversi:['CPU戦（3テーマ）','同端末2人戦（3テーマ）','オンラインのホスト再戦'],
 chameleol:['通常','タイムアタック'],
 masumen:['戦闘開始'],
 sainome:['300秒'],
 sabasaba:['通常','エンドレス'],
};
const acceptableKinds={
 ikagetto:'client-fixture',liquid_reversi:'client-fixture',chameleol:'package-rehearsal',
 masumen:'client-fixture',sainome:'client-fixture',sabasaba:'client-fixture',chameleonjp_lab:'database-fixture',
};
function verifyFollowup(data, catalog, visible){
 assert.equal(data.revision,1);
 assert.match(data.checkedAt,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/);
 assert.equal(data.activation,'not-authorized','a fixture snapshot cannot approve activation');
 assert.equal(data.acceptance,'not-verified','a fixture snapshot cannot attest to live acceptance');
 const seen=new Set();
 for(const entry of data.records){
  assert.ok(Object.hasOwn(acceptableKinds,entry.repo),'title must be part of this followup');
  assert.ok(entry.repo==='chameleonjp_lab'||catalog.has(entry.repo),'game must exist in baseline scope');
  assert.ok(!seen.has(entry.repo),'duplicate followup title');
  seen.add(entry.repo);
  assert.equal(entry.kind,acceptableKinds[entry.repo]);
  assert.deepEqual(entry.modes,validatedScopes[entry.repo],'mode evidence must match the fixture scope');
  assert.equal(entry.liveDb,'not-contacted','live service check is not part of this followup');
  assert.equal(entry.physicalPhone,'not-tested','browser engine is not a physical iPhone');
  assert.equal(entry.publication,'not-from-this-head','publishing is not part of this followup');
  assert.equal(entry.merged,false,'this followup refers to open PR heads');
  assert.match(entry.head,/^[a-f0-9]{40}$/);
  assert.equal(entry.runHead,entry.head,'workflow must refer to the exact head');
  assert.equal(entry.conclusion,'success');
  for(const key of ['pr','run','attempt'])assert.ok(Number.isSafeInteger(entry[key])&&entry[key]>0);
  assert.ok(entry.checks.length>0);
  assert.equal(new Set(entry.checks.map(j=>j.job)).size,entry.checks.length);
  assert.ok(entry.checks.every(j=>Number.isSafeInteger(j.job)&&j.job>0&&typeof j.name==='string'&&j.name.length>0&&['success','skipped'].includes(j.outcome)));
  const publishing=j=>/^(deploy|publish)\b/i.test(j.name);
  assert.ok(entry.checks.filter(publishing).every(j=>j.outcome==='skipped'),'published job cannot appear in an unpublished record');
  assert.ok(entry.checks.some(j=>!publishing(j)&&j.outcome==='success'),'at least one real test must be successful');
 }
 assert.deepEqual([...seen].sort(),Object.keys(acceptableKinds).sort(),'followup omitted a verified repository');
 assert.doesNotMatch(visible,/本番切替済み|本番受理済み|実機合格/,'visible report claims production or a physical device');
 const visibleEvidence=visible.split('\n').filter(line=>line.startsWith('| ')&&line.includes('/pull/'));
 const wantRows=data.records.map(entry=>{
  const repoUrl='https://github.com/chameleonjp-lab/'+entry.repo;
  const title=entry.name+(entry.modes?'：'+entry.modes.join('・'):'');
  const runUrl=repoUrl+'/actions/runs/'+entry.run+(entry.attempt>1?'/attempts/'+entry.attempt:'');
  return '| '+title+' | [#'+entry.pr+']('+repoUrl+'/pull/'+entry.pr+') · `'+entry.head.slice(0,12)+'` | [成功]('+runUrl+') | '+entry.boundary+' |';
 });
 assert.deepEqual(visibleEvidence,wantRows,'visible evidence mismatch');
}
const scopeFrom=html=>new Set([...html.matchAll(/<h3 id="title-[^"]+"><a[^>]+href="\/([a-zA-Z0-9_-]+)\/"/g)].map(m=>m[1]));
test('followup pins open PR checks to the correct source without certifying deployment',async()=>{
 const [raw,html,visible]=await Promise.all([read(followup),read('games.html'),read(followup.replace(/\.json$/,'.md'))]);
 verifyFollowup(JSON.parse(raw),scopeFrom(html),visible);
});
test('followup rejects changed head, omitted mode, unsupported live claim and skipped checks',async()=>{
 const [raw,html,visible]=await Promise.all([read(followup),read('games.html'),read(followup.replace(/\.json$/,'.md'))]);
 const scope=scopeFrom(html);
 const invalid=[
  [r=>r.records[0].runHead='0'.repeat(40),/exact head/],
  [r=>r.records[0].modes.pop(),/fixture scope/],
  [r=>r.records[0].publication='published',/publishing is not part/],
  [r=>r.records[0].checks[1].outcome='success',/published job/],
  [r=>r.records[0].checks.forEach(j=>{j.outcome='skipped';}),/real test/],
  [r=>r.records.pop(),/omitted/],
  [r=>r.acceptance='verified',/cannot attest/],
 ];
 for(const [mutate,reason] of invalid){
  const copy=JSON.parse(raw);mutate(copy);
  assert.throws(()=>verifyFollowup(copy,scope,visible),reason);
 }
});
test('a visible report cannot link to a different run or mark a fixture as published',async()=>{
 const [raw,html,visible]=await Promise.all([read(followup),read('games.html'),read(followup.replace(/\.json$/,'.md'))]);
 const data=JSON.parse(raw), scope=scopeFrom(html);
 verifyFollowup(data,scope,visible);
 const run=String(data.records[0].run);
 assert.throws(()=>verifyFollowup(data,scope,visible.replace('/actions/runs/'+run,'/actions/runs/1')),/visible evidence mismatch/);
 assert.throws(()=>verifyFollowup(data,scope,visible.replace('本番切替なし','本番切替済み')),/visible report claims production/);
});

const realFlow = 'docs/chameleonjp-lab/33_start_count_real_flow_20261211';
function verifyRealFlow(data, visible, catalog) {
 assert.equal(data.cutover,false,'fixture evidence must not imply a cutover');
 assert.equal(data.scope.representative,catalog.size-1,'representative count must exclude play-only Rotation Reversi');
 assert.equal(data.scope.merged+data.scope.unmerged,data.scope.representative,'representatives must not double-count followups');
 assert.match(data.observedJst,/^2026-12-11T\d\d:\d\d:\d\d\+09:00$/);
 const expectedRepositories=['ikagetto','masumen','sabasaba','sainome','yume_wo_mitandakedosa','paripari','saisupi','hanabin','chameleonjp_lab'];
 assert.deepEqual(data.rows.map(r=>r.repo),expectedRepositories,'omitted or duplicate fixture');
 const url='https://github.com/chameleonjp-lab/';
 const wants=data.rows.map(r=>{
  assert.ok(catalog.has(r.repo)||r.repo==='chameleonjp_lab');
  for(const key of ['merged','published','liveDbChecked','physicalDeviceChecked']) assert.equal(r[key],false,'unverified state: '+key);
  assert.match(r.head,/^[a-f0-9]{40}$/);
  assert.equal(r.runHead,r.head,'selected run must match exact head');
  assert.equal(new Set(r.checks.map(j=>j.id)).size,r.checks.length,'duplicate job');
  assert.ok(r.checks.every(j=>Number.isSafeInteger(j.id)&&j.id>0&&typeof j.name==='string'&&j.name.length>0));
  for(const n of [r.pr,r.runId,r.runAttempt]) assert.ok(Number.isSafeInteger(n)&&n>0);
  assert.ok(r.checks.some(j=>j.result==='success'&&!/^(deploy|publish)\b/i.test(j.name)),'needs executed verification');
  assert.ok(r.checks.every(j=>/^(deploy|publish)\b/i.test(j.name)?j.result==='skipped':['skipped','success'].includes(j.result)),'publishing or failed verification');
  const attempt=r.runAttempt>1?'/attempts/'+r.runAttempt:'';
  return '| '+r.name+'：'+r.modes+' | [#'+r.pr+']('+url+r.repo+'/pull/'+r.pr+') · `'+r.head.slice(0,12)+'` | [成功]('+url+r.repo+'/actions/runs/'+r.runId+attempt+') | '+r.observation+' |';
 });
 const hana=data.rows.find(r=>r.repo==='hanabin');
 assert.equal(data.core.head,hana.head,'separate Core run must match the browser commit');
 assert.notEqual(data.core.runId,hana.runId);
 assert.ok(data.core.checks.every(j=>['success','in_progress'].includes(j.result)));
 assert.equal(data.core.result,data.core.checks.every(j=>j.result==='success')?'success':'in_progress','pending simulation is not success');
 assert.ok(visible.includes('/hanabin/actions/runs/'+data.core.runId));
 assert.doesNotMatch(visible,/本番切替済み|本番受理済み|実機合格/);
 assert.deepEqual(visible.split('\n').filter(l=>l.startsWith('| ')&&l.includes('/pull/')),wants,'displayed run or scope mismatch');
}
test('second followup separates browser success, pending simulation and deployment',async()=>{
 const [raw,visible,html]=await Promise.all([read(realFlow+'.json'),read(realFlow+'.md'),read('games.html')]);
 const catalog=scopeFrom(html);
 verifyRealFlow(JSON.parse(raw),visible,catalog);
 for(const [change,reason] of [
  [d=>d.scope.merged++,/double-count/],
  [d=>d.rows.pop(),/omitted/],
  [d=>d.rows[0].runHead='a'.repeat(40),/exact head/],
  [d=>d.rows[0].checks.forEach(j=>{j.result='skipped';}),/executed verification/],
  [d=>d.rows[0].published=true,/unverified state/],
  [d=>d.core.head='a'.repeat(40),/match the browser/],
  [d=>d.core.checks[0].result=d.core.result==='success'?'in_progress':'success',/pending simulation/],
 ]){
  const sample=JSON.parse(raw);change(sample);assert.throws(()=>verifyRealFlow(sample,visible,catalog),reason);
 }
 assert.throws(()=>verifyRealFlow(JSON.parse(raw),visible.replace(/(\[成功\]\([^)]+\/actions\/runs\/)\d+/, '$11'),catalog),/displayed run/);
});


test('representative table matches the catalog, exact recorded run links, and success totals', async()=>{
 const root='docs/chameleonjp-lab/35_start_count_latest_prs_20261211';
 const [source, md, html]=await Promise.all([read(root+'.json'),read(root+'.md'),read('games.html')]);
 const snapshot=JSON.parse(source);
 const catalog=scopeFrom(html);
 assert.ok(catalog.delete('rotation_reversi'));
 assert.equal(snapshot.rows.length,catalog.size);
 assert.equal(snapshot.newEnrollmentEnabledByThisWork,false);
 assert.equal(snapshot.productionSupabaseContacted,false);
 const visible=md.split('\n').filter(l=>l.startsWith('| [')&&l.includes('/pull/'));
 assert.equal(visible.length,snapshot.rows.length);
 const counts={successful_run_present:0,failure_or_hold:0,in_progress:0};
 for (const [i,row] of snapshot.rows.entries()) {
  assert.ok(catalog.delete(row.repository),'missing repository or duplicate');
  assert.match(row.checkedCommit,/^[a-f0-9]{40}$/);
  assert.equal(row.productionAcceptance,'not_verified');
  assert.equal(row.physicalIPhone,'not_verified');
  assert.ok(row.workflows.length);
  const computed=row.workflows.some(w=>w.status==='completed'&&!['success','skipped','neutral'].includes(w.conclusion))?'failure_or_hold'
   :row.workflows.some(w=>w.status!=='completed')?'in_progress'
   :row.workflows.some(w=>w.conclusion==='success')?'successful_run_present':'failure_or_hold';
  assert.equal(row.runStatus,computed);
  counts[computed]++;
  const base='https://github.com/chameleonjp-lab/'+row.repository;
  assert.ok(visible[i].includes(base+'/pull/'+row.prNumber+')'));
  assert.ok(visible[i].includes(row.checkedCommit.slice(0,12)));
  assert.deepEqual([...visible[i].matchAll(/\/actions\/runs\/(\d+)/g)].map(m=>Number(m[1])),row.workflows.map(w=>w.id));
 }
 assert.ok(md.includes('成功実行あり'+counts.successful_run_present+'、失敗・保留'+counts.failure_or_hold+'、実行中'+counts.in_progress));
});


const currentRosterFixture = 'scripts/fixtures/public-start-roster-20261213.json';
const afterArchive = {
 kakomare:'kakomare', masumen:'masumen', saisupi:'saisupi',
 hanabin:'hanabin', takkeu:'takkeu', rotation_reversi:'rotation_reversi', porch_pirate:'porch_pirate'
};
const publicRouteByRepo = {
  toraniyasashiku:'torani_yasashiku', himatubushi:'nayuta_no_himatsubushi',
  suitekicatch:'suiteki_catch', jouzunikakerukana:'jouzuni_kakerukana',
  juuden_ga:'juden_ga', maketara_omaenoseidakara:'maketara_omae_no_sei_dakara',
  kodomodemo_toketyau:'kodomo_demo_tokechau', torebaiinoyo:'toreba_iinoyo',
  matigaimikke:'machigai_mikke', medjedshin_ha_mamotteru:'Medjedshin_ha_mamotteru'
};
function verifyPublicRoster(snapshot, archived) {
 assert.equal(snapshot.observedSource,'https://chameleonjp.com/chameleonjp_lab/public-stats.json');
 assert.equal(new Date(snapshot.generatedAt).toISOString(),snapshot.generatedAt);
 assert.equal(snapshot.sourceSha256,'753edae983429d51a2efd25b245c01f1d05d79ac624f2bce3abc0e60b082db14','unexpected source snapshot digest');
 assert.equal(snapshot.generatedAt,'2026-12-12T15:00:00.034Z','unexpected source snapshot time');
 const expected = new Map(archived);
 for (const [key,repo] of Object.entries(afterArchive)) {
   assert.ok(!expected.has(key),'supplement no longer distinct: '+key);
   expected.set(key,repo);
 }
 const published = new Map();
 for (const {key,path,active} of snapshot.rows) {
   assert.equal(active,true,'fixture contains an inactive row: '+key);
   assert.ok(expected.has(key),'no expected mapping: '+key);
   const repo=expected.get(key);
   assert.equal(path,'/'+(publicRouteByRepo[repo]??repo)+'/','repository path mismatch: '+key);
   assert.ok(!published.has(key),'duplicate published key: '+key);
   published.set(key,repo);
 }
 assert.deepEqual([...published.keys()].sort(),[...expected.keys()].sort(),'published keys missing from audit');
 assert.deepEqual([...snapshot.statsKeys].sort(),[...published.keys()].sort(),'stats keys differ from published keys');
 return {titles:new Set(published.values()).size,keys:published.size};
}
test('fixed public snapshot covers newer counted sites without changing archived gates',async()=>{
 const [archive,snapshot] = await Promise.all([
   read('docs/chameleonjp-lab/27_start_batch_title_inventory.md'),
   read(currentRosterFixture).then(JSON.parse)
 ]);
 const archived=archive.split('\n').flatMap(line=>{
   const row=/^\| (.+?) \| \[([^\]]+)\]\(https:\/\/github\.com\/chameleonjp-lab\/([^/)]+)\) \| ([^|]+) \|([^|]+)\|$/.exec(line);
   return row?[...row[4].matchAll(/`([a-z0-9_]+)`/g)].map(x=>[x[1],row[3]]):[];
 });
 assert.equal(archived.length,new Set(archived.map(([key])=>key)).size);
 assert.deepEqual(verifyPublicRoster(snapshot,archived),{titles:55,keys:61});
 for (const key of ['rotation_reversi','porch_pirate']) {
   const lost=structuredClone(snapshot);
   lost.rows=lost.rows.filter(row=>row.key!==key);
   lost.statsKeys=lost.statsKeys.filter(x=>x!==key);
   assert.throws(()=>verifyPublicRoster(lost,archived),/published keys missing/);
 }
 const spoof=structuredClone(snapshot);spoof.sourceSha256='0'.repeat(64);
 assert.throws(()=>verifyPublicRoster(spoof,archived),/unexpected source snapshot digest/);
 const wrongDate=structuredClone(snapshot);wrongDate.generatedAt='2026-12-12T16:00:00.034Z';
 assert.throws(()=>verifyPublicRoster(wrongDate,archived),/unexpected source snapshot time/);
 const duplicate=structuredClone(snapshot);
 duplicate.rows.push(duplicate.rows[0]);
 assert.throws(()=>verifyPublicRoster(duplicate,archived),/duplicate published key/);
 const wrongRoute=structuredClone(snapshot);
 wrongRoute.rows.find(x=>x.key==='sabasaba_endless').path='/hanabin/';
 assert.throws(()=>verifyPublicRoster(wrongRoute,archived),/repository path mismatch/);
 const noStats=structuredClone(snapshot);noStats.statsKeys.pop();
 assert.throws(()=>verifyPublicRoster(noStats,archived),/stats keys differ/);
});

test('a stale public snapshot cannot restore the withdrawn story',async()=>{
 const {withPlayOnlyGames,isVisibleGame,areas}= (await import('../lab-catalog.js')).default;
 const stale={slug:'inu_to_amayadori',isActive:true};
 for(const live of [true,false]){
  assert.equal(isVisibleGame(stale,live),false);
  for(const rows of [[],[stale,stale]]){
   const visible=withPlayOnlyGames(rows).filter(game=>isVisibleGame(game,live));
   assert.ok(!visible.some(game=>game.slug===stale.slug));
   assert.equal(visible.filter(game=>game.slug==='head_spinner').length,1);
  }
 }
 assert.ok(!areas.story);
});
