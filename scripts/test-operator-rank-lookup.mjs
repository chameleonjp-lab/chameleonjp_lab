import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readRecord,subjectKey,sha256,driveTokenProvider} from '../supabase/functions/internal-rank-lookup/lookup.mjs';

test('retrieve just the chosen UTF-8 byte range and verify its identity and checksum',async()=>{
  const name='テスト',game='fixture';
  const row={game_slug:game,normalized_name:name,display_name:name,first_score:30,best_score:41,play_count:3,
    first_score_at:'2026-12-01',best_score_at:'2026-12-02',updated_at:'2026-12-02',first_clear_wave:null,best_clear_wave:null};
  const bytes=new TextEncoder().encode(JSON.stringify(row));const size=bytes.length;
  const locator={drive_file_id:'fixture_drive_id',start_byte:18,byte_length:size,row_sha256:await sha256(bytes)};
  const valid='bytes 18-'+(17+size)+'/'+(size+100);
  const get=(status,range,body,overrides={})=>readRecord({game,name,locator,authToken:'fixture',...overrides,
    fetcher:async(url,init)=>{
      assert.equal(new URL(url).hostname,'www.googleapis.com');assert.equal(init.headers.range,'bytes=18-'+(17+size));
      assert.equal(init.redirect,'error');return new Response(body,{status,headers:{'content-range':range}});
    }});
  assert.deepEqual(await get(206,valid,bytes),row);
  await assert.rejects(get(200,valid,bytes));await assert.rejects(get(206,'bytes 0-0/1',bytes));
  await assert.rejects(get(206,valid,bytes.slice(0,-1)));await assert.rejects(get(206,valid,new Uint8Array(size+1)));
  await assert.rejects(get(206,valid,new Uint8Array(size)));await assert.rejects(get(206,valid,bytes,{name:'other'}));
  assert.notEqual(await subjectKey('ab','c'),await subjectKey('a','bc'));
});

test('coalesce token exchange and sign a read-only Google audience grant with a short lifetime',async()=>{
  const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,
    publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
  const der=await crypto.subtle.exportKey('pkcs8',keys.privateKey);
  const cfg=JSON.stringify({client_email:'fixture@example.invalid',private_key:Buffer.from(der).toString('base64')});
  let calls=0;
  const get=driveTokenProvider(()=>cfg,async(url,init)=>{
    calls++;const [head,claim,sig]=init.body.get('assertion').split('.');
    assert.equal(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',keys.publicKey,Buffer.from(sig,'base64url'),
      new TextEncoder().encode(head+'.'+claim)),true);
    const parsed=JSON.parse(Buffer.from(claim,'base64url'));assert.equal(url,parsed.aud);
    assert.equal(parsed.scope,'https://www.googleapis.com/auth/drive.readonly');assert.equal(parsed.exp-parsed.iat,600);
    return Response.json({access_token:'fixture-token',expires_in:3600});
  });
  assert.deepEqual(await Promise.all([get(),get(),get()]),Array(3).fill('fixture-token'));
  assert.equal(await get(),'fixture-token');assert.equal(calls,1);
});
