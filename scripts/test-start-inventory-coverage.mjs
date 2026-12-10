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
 const visible=[...html.matchAll(/<h3 id="title-([^"]+)"><a[^>]+href="https:\/\/chameleonjp-lab\.github\.io\/([^"/]+)\/"/g)];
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
 assert.ok(list.filter(r=>!r.keys.length && !r.note.includes('対象外：')).length>0,
  'public cards without an archived key must not be confused with play-only cards');
 console.log(`inventory: ${list.length} public titles, ${list.length-only.length} tracked, ${expected.length} archived keys`);
});
