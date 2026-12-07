import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../play-start-retain.js',import.meta.url),'utf8');
const v1='chameleonjp-lab:play-start:v1:', copy='chameleonjp-lab:play-start-retained:v2:';
const uuid=n=>'531de11f-6bbf-4436-b790-'+String(n).padStart(12,'0');
const r=(n,extra={})=>JSON.stringify({id:uuid(n),slug:'fixture',time:1796569199000,...extra});
const local=(rows=[])=>{
 const map=new Map(rows); const api={get length(){return map.size;},key:i=>[...map.keys()][i],
  getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 return {map,api};
};
function launch(api,origin='https://chameleonjp-lab.github.io',throws=false){
 const event={},doc={visibilityState:'hidden',addEventListener:(name,fn)=>{event[name]=fn;}};
 let net=0;
 const denied=()=>{net++;throw Error('network is not allowed');};
 const context={location:{origin},document:doc,addEventListener:(name,fn)=>{event[name]=fn;},fetch:denied,XMLHttpRequest:denied,
  navigator:{sendBeacon:denied},get localStorage(){if(throws)throw Error('private browsing');return api;}};
 vm.runInNewContext(src,context);
 return {event,doc,network:()=>net};
}
test('the directory mirrors valid preexisting receipts byte-for-byte but leaves existing copies and unrelated values alone',()=>{
 const {map,api}=local([[v1+uuid(1),r(1)],[v1+uuid(2),r(2)],[copy+uuid(2),r(2,{time:123})],
    [v1+uuid(3),r(3,{id:uuid(4)})],[v1+uuid(4),r(4,{slug:'../invalid'})],[v1+uuid(5),'invalid json'],
    [v1+uuid(6),r(6,{time:-1})],['other-data','untouched']]);
 const p=launch(api);
 assert.equal(map.get(copy+uuid(1)),r(1));assert.equal(map.get(v1+uuid(1)),r(1));
 assert.equal(map.get(copy+uuid(2)),r(2,{time:123}));
 for(const i of [3,4,5,6])assert.equal(map.has(copy+uuid(i)),false);
 assert.equal(map.get('other-data'),'untouched');assert.equal(p.network(),0);
});
test('pageshow/visible/storage preserve newly available receipts, but delayed or untrusted events cannot restore removed receipts',()=>{
 const {map,api}=local();const p=launch(api);
 map.set(v1+uuid(1),r(1));p.event.pageshow({persisted:false});assert.equal(map.has(copy+uuid(1)),false);
 p.event.pageshow({persisted:true});assert.equal(map.get(copy+uuid(1)),r(1));
 map.set(v1+uuid(2),r(2));p.event.visibilitychange();assert.equal(map.has(copy+uuid(2)),false);
 p.doc.visibilityState='visible';p.event.visibilitychange();assert.equal(map.get(copy+uuid(2)),r(2));
 map.set(v1+uuid(3),r(3));p.event.storage({storageArea:{},key:v1+uuid(3),newValue:r(3)});assert.equal(map.has(copy+uuid(3)),false);
 p.event.storage({storageArea:api,key:v1+uuid(3),newValue:r(3)});assert.equal(map.get(copy+uuid(3)),r(3));
 p.event.storage({storageArea:api,key:v1+uuid(4),newValue:r(4)});assert.equal(map.has(copy+uuid(4)),false);
 assert.equal(p.network(),0);
});
test('other origins and storage denial do not create copies; quota exhaustion never alters the source',()=>{
 const {map,api}=local([[v1+uuid(1),r(1)]]);
 assert.equal(launch(api,'https://not-the-lab.invalid').network(),0);
 assert.equal(launch(api,undefined,true).network(),0);
 const original=api.setItem;
 api.setItem=()=>{throw Error('quota');};const p=launch(api);
 assert.equal(map.get(v1+uuid(1)),r(1));assert.equal(map.has(copy+uuid(1)),false);
 api.setItem=original;p.event.pageshow({persisted:true});
 assert.equal(map.get(copy+uuid(1)),r(1));assert.equal(p.network(),0);
});
test('both real HTML entrypoints include the non-sending script',()=>{
 for(const f of ['index.html','games.html']){
  const html=readFileSync(new URL('../'+f,import.meta.url),'utf8');
  assert.equal([...html.matchAll(/<script defer src="\.\/play-start-retain\.js"><\/script>/g)].length,1,f);
 }
});
