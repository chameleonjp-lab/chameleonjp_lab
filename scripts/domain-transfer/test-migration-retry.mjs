import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';

const script = await readFile(new URL('./migration-retry.mjs',import.meta.url),'utf8');
const old = 'https://chameleonjp-lab.github.io';
const site = 'https://chameleonjp.com';

async function fixture({origin=old, source=old, scan={games:[], incomplete:false}, fail, blocked=false}={}) {
  const imports=[], events=[], effects=[];
  const storage = Object.freeze({});
  const window = {
    location:Object.freeze({origin}),
    get localStorage() {
      if (blocked) throw Error('Storage blocked');
      return storage;
    },
    dispatchEvent(event) { events.push(event); }
  };
  const context=createContext({
    window, URL, setTimeout, clearTimeout,
    CustomEvent:class { constructor(type,{detail}) { this.type=type;this.detail=detail; } }
  });
  const retry=new SourceTextModule(script,{
    context,
    initializeImportMeta(meta) {meta.url=source+'/chameleonjp_lab/migration-retry.mjs';},
    async importModuleDynamically(path) {
      imports.push(path);
      if(path===fail) throw Error('offline');
      const mod=new SyntheticModule(['inspectQueues','recordPlayStart'],function() {
        this.setExport('inspectQueues',async value=>{
          assert.equal(value,storage);
          return scan;
        });
        this.setExport('recordPlayStart',()=>effects.push('created start'));
      },{context});
      await mod.link(()=>{throw Error('unexpected import');});
      await mod.evaluate();
      return mod;
    }
  });
  await retry.link(()=>{throw Error('no eager imports');});
  await retry.evaluate();
  assert.deepEqual(imports,[]);
  return {retry:retry.namespace.retryPending,imports,events,effects};
}

test('new host, a different origin and a foreign helper do nothing',async()=>{
  for(const options of [{origin:site},{origin:old+'.example.org'},{source:site}]) {
    const {retry,imports,events}=await fixture(options);
    assert.equal((await retry()).status,'skipped');
    assert.deepEqual(imports,[]);
    assert.deepEqual(events,[]);
  }
});

for(const [label,options,expected] of [
  ['clean',{},'clear'],
  ['pending',{scan:{games:['private title'],incomplete:true}},'pending'],
  ['incomplete',{scan:{games:[],incomplete:true}},'unknown'],
  ['blocked',{blocked:true},'unknown'],
  ['sender unavailable',{fail:'./play-start.js'},'unknown'],
  ['scanner unavailable',{fail:'./records/pending.mjs'},'unknown'],
  ['slow storage',{scan:new Promise(()=>{})},'unknown']
]) test(label,async()=>{
  const {retry,imports,events,effects}=await fixture(options);
  const [a,b]=await Promise.all([retry(),retry()]);
  assert.equal(a,b);
  assert.deepEqual({...a},{status:expected,pending:expected==='pending'});
  assert.deepEqual(imports.sort(),['./play-start.js','./records/pending.mjs']);
  assert.deepEqual(effects,[]);
  assert.equal(events.length,1);
  assert.equal(events[0].type,'chameleonjp-migration-status');
  assert.equal(events[0].detail,a);
  assert.equal(Object.isFrozen(a),true);
});
