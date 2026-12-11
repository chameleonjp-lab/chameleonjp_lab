import {driveTokenProvider,readRecord,subjectKey} from './lookup.mjs';
const driveToken = driveTokenProvider(()=>Deno.env.get('RANK_ARCHIVE_DRIVE_READER_JSON')||'');
const json=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{
  'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'}});
Deno.serve(async req=>{
  const secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!secret || req.headers.get('authorization')!=='Bearer '+secret) return json(403,{error:'forbidden'});
  if(req.method!=='POST')return json(405,{error:'POST required'});
  try {
    const {game_slug:game,normalized_name:name}=await req.json();
    if(typeof game!=='string'||!/^[a-z0-9_-]{1,100}$/.test(game)||typeof name!=='string'||
        !name.length||name.length>512||name.includes('\u0000'))return json(400,{error:'invalid identity'});
    const key=await subjectKey(game,name);
    const response=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/lab_operator_rank_locator_v1',{
      method:'POST',headers:{apikey:secret,authorization:'Bearer '+secret,'content-type':'application/json'},
      body:JSON.stringify({p_subject_sha256:key}),redirect:'error',signal:AbortSignal.timeout(5000)});
    if(!response.ok)return json(503,{error:'lookup unavailable'});
    const locators=await response.json();
    if(!Array.isArray(locators)||locators.length>1)return json(503,{error:'lookup unavailable'});
    if(!locators.length)return json(200,{state:'no_active_locator'});
    const record=await readRecord({game,name,locator:locators[0],authToken:await driveToken()});
    return json(200,{state:'verified',record});
  } catch {return json(503,{error:'lookup unavailable'});}
});
