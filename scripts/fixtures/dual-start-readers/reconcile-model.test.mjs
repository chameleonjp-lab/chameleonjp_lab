// A synthetic model, not a production migration or writer. No connections.
import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
test('shadow reconciliation: same ID counts once, unmatched legacy IDs stay unresolved',async()=>{
 const db=new PGlite();try{
   await db.exec(`
     create table modes(slug text primary key);
     insert into modes values ('iroate'),('ironarabe');
     create table dedicated(slug text, id text, receipt_day date, primary key(slug,id));
     create table common_legacy(slug text, id text, receipt_day date, classified text, primary key(slug,id));
     create table exact_start(slug text, id text, started_day date, primary key(slug,id));
     insert into dedicated select slug,k,day from modes cross join (values
      ('overlap',date '2026-12-09'),('old-only',date '2026-12-09'),
      ('late-dedicated',date '2026-12-10'),('same-namespace',date '2026-12-10')) t(k,day);
     insert into common_legacy select slug,k,day,kind from modes cross join (values
      ('overlap',date '2026-12-10','guest'),('late-dedicated',date '2026-12-09','guest'),
      ('common-known',date '2026-12-10','guest'),('named',date '2026-12-10','named'),
      ('unproven',date '2026-12-10',null)) t(k,day,kind);
     insert into exact_start select slug,k,day from modes cross join (values
      ('overlap',date '2026-12-08'),('common-known',date '2026-12-09'),('new-only',date '2026-12-10')) t(k,day);
   `);
   const rows=(await db.query(`
      with proven as (
       select slug,id,started_day as day, 'exact' as timing, 1 as source_priority from exact_start
       union all select slug,id,receipt_day,'receipt',2 from dedicated
       union all select slug,id,receipt_day,'receipt',3 from common_legacy where classified='guest'
      ), single as (
       select distinct on(slug,id) slug,id,day,timing from proven order by slug,id,source_priority
      ) select slug,day::text,timing,count(*)::int as plays
        from single group by slug,day,timing order by slug,day,timing
   `)).rows;
   for(const slug of ['ironarabe','iroate']){
    assert.deepEqual(rows.filter(x=>x.slug===slug).map(({day,timing,plays})=>[day,timing,plays]),[
     ['2026-12-08','exact',1],['2026-12-09','exact',1],['2026-12-09','receipt',1],
     ['2026-12-10','exact',1],['2026-12-10','receipt',2]]);
   }
   assert.deepEqual((await db.query(`select slug,count(*)::int as unresolved from common_legacy
     where classified is null group by slug order by slug collate "C"`)).rows,
     [{slug:'iroate',unresolved:1},{slug:'ironarabe',unresolved:1}]);
   assert.equal((await db.query("select count(*)::int as n from common_legacy where classified='named'")).rows[0].n,2);
   console.log('6 distinct, 1 held, 1 named preserved per slug; exact start day takes precedence');
 }finally{await db.close();}
});
