import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../play-start.js',import.meta.url),'utf8');
const fixture=async (source, fault='none')=>{
 const slug='rotation_reversi',start=1798729000000, minute=60000; let now=start,retrying=['404','lost','partial'].includes(fault);const rows=new Map(),posts=[],records=new Set();const options=[];
 const ids=Array.from({length:fault==='partial'?17:3},(_,i)=>`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);
 const local={get length(){return rows.size},key:i=>[...rows.keys()][i],getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
 const w={location:{origin:'https://chameleonjp-lab.github.io'},addEventListener(){},dispatchEvent(){}};
 const inject=new Function("window","globalThis","document","navigator","Date","localStorage","setTimeout","clearTimeout","fetch",source.replace(/^export /gm,'')+"\nreturn {recordPlayStart,drainLegacy};");
 const api=inject(w,{location:w.location,window:w},{addEventListener(){}},{onLine:true},class extends Date{static now(){return now;}},local,()=>1,()=>{},async (url,p)=>{const body=JSON.parse(p.body);posts.push([url.split('/').at(-1),body]);const list=body.p_play_ids??[body.p_play_id];if(retrying){retrying=false;if(fault==='lost'){for(const id of list)records.add(id);throw Error('fixture accepted then lost response');}if(fault==='partial'){for(const id of list.slice(0,-1))records.add(id);return {ok:true,headers:{get:()=>null},json:async()=>list.slice(0,-1)};}return {status:404,ok:false,headers:{get:()=>null}};}for(const id of list)records.add(id);return {ok:true,headers:{get:()=>null},json:async()=>body.p_play_ids??true};});
 for(const [i,id] of ids.entries()){now=start+i*1000; options.push(api.recordPlayStart(slug,{id,startedAt:now}));}
 await api.drainLegacy(true);const early=posts.length;
 now=start+minute-1;await api.drainLegacy(false);const near=posts.length;
 now=start+minute;await api.drainLegacy(false);const at=posts.length;
 if(fault!=='none'){now+=10*minute;await api.drainLegacy(false);}
 return {early,near,at,posts,receiptCount:records.size,pending:[...rows.keys()].filter(k=>k.startsWith('chameleonjp-lab:play-start-retained:v2:')).length,options};
};
test('Rotation waits a minute even on close and sends three starts in one list',async()=>{
 const m=await fixture(source);
 assert.deepEqual([m.early,m.near,m.at,m.receiptCount,m.pending],[0,0,1,3,0]);
 assert.deepEqual(m.posts.map(([name,{p_play_ids}])=>[name,p_play_ids.length]),[['lab_record_play_start_list_v1',3]]);
});
test('Rotation retries a missing list route without falling back to individual requests',async()=>{
 const m=await fixture(source,'404');
 assert.deepEqual([m.early,m.near,m.at,m.receiptCount],[0,0,1,3]);
 assert.equal(m.posts.length,2);
 assert.deepEqual(m.posts[0],m.posts[1]);
 assert.equal(m.posts[0][0],'lab_record_play_start_list_v1');
});

test('a lost acknowledgment retries the same IDs without inflating the count',async()=>{
 const m=await fixture(source,'lost');
 assert.deepEqual([m.posts.length,m.receiptCount,m.pending],[2,3,0]);
 assert.deepEqual(m.posts[0],m.posts[1]);
});
test('list size stays at sixteen and only the explicitly accepted IDs are removed',async()=>{
 const m=await fixture(source,'partial');
 assert.deepEqual(m.posts.map(([,p])=>p.p_play_ids.length),[16,2]);
 assert.equal(m.posts[0][1].p_play_ids.at(-1),m.posts[1][1].p_play_ids[0]);
 assert.deepEqual([m.receiptCount,m.pending],[17,0]);
});
