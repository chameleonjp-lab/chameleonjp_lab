const utf8 = new TextEncoder();
const asHex = bytes => Array.from(new Uint8Array(bytes), b=>b.toString(16).padStart(2,'0')).join('');
export async function sha256(bytes) {
  return asHex(await crypto.subtle.digest('SHA-256',bytes));
}
export async function subjectKey(game, name) {
  return sha256(utf8.encode(game+'\u0000'+name));
}
export async function readRecord({game,name,locator,authToken,fetcher=fetch}) {
  const {drive_file_id:file,start_byte:start,byte_length:size,row_sha256:hash}=locator;
  if (typeof file!=='string'||!/^[A-Za-z0-9_-]{10,150}$/.test(file)||!Number.isSafeInteger(start)||start<0||
      !Number.isInteger(size)||size<1||size>65536||!Number.isSafeInteger(start+size)||!/^[a-f0-9]{64}$/.test(hash)) {
    throw Error('invalid locator');
  }
  const end=start+size-1;
  const res=await fetcher('https://www.googleapis.com/drive/v3/files/'+file+'?alt=media',{
    headers:{authorization:'Bearer '+authToken,range:'bytes='+start+'-'+end},
    signal:AbortSignal.timeout(8000),redirect:'error',
  });
  const range=res.headers.get('content-range')||'';
  if (res.status!==206 || !new RegExp('^bytes '+start+'-'+end+'/[0-9]+$').test(range) ||
      Number(range.split('/')[1]) <= end || !res.body) {
    await res.body?.cancel();throw Error('range not confirmed');
  }
  const reader=res.body.getReader();
  const bytes=new Uint8Array(size);
  let pos=0;
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      if(pos+value.length>size)throw Error('oversized response');
      bytes.set(value,pos);pos+=value.length;
    }
  } finally {await reader.cancel().catch(()=>{});}
  if(pos!==size || await sha256(bytes)!==hash)throw Error('incomplete or changed record');
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(data.game_slug!==game || data.normalized_name!==name ||
      !Number.isSafeInteger(data.first_score)||!Number.isSafeInteger(data.best_score)||
      !Number.isSafeInteger(data.play_count)||data.play_count<1)throw Error('record identity or values changed');
  return {game_slug:game,normalized_name:name,display_name:data.display_name,first_score:data.first_score,
    best_score:data.best_score,play_count:data.play_count,first_score_at:data.first_score_at,
    best_score_at:data.best_score_at,updated_at:data.updated_at,first_clear_wave:data.first_clear_wave,
    best_clear_wave:data.best_clear_wave};
}

const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
export function driveTokenProvider(readConfig, fetcher=fetch) {
  let cached, pending;
  async function refresh(){
    const conf=JSON.parse(readConfig());
    if(typeof conf.client_email!=='string'||typeof conf.private_key!=='string')throw Error('drive identity missing');
    const pem=conf.private_key.replace('-----BEGIN PRIVATE KEY-----','').replace('-----END PRIVATE KEY-----','').replace(/\s/g,'');
    const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),
      {name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
    const now=Math.floor(Date.now()/1000);
    const grantUrl='https://oauth2.googleapis.com/token';
    const jwt=[{alg:'RS256',typ:'JWT'}, {iss:conf.client_email,scope:'https://www.googleapis.com/auth/drive.readonly',
      aud:grantUrl,iat:now,exp:now+600}].map(part=>b64url(utf8.encode(JSON.stringify(part)))).join('.');
    const signed=jwt+'.'+b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,utf8.encode(jwt)));
    const response=await fetcher(grantUrl,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:signed})});
    if(!response.ok)throw Error('drive authorization failed');
    const data=await response.json();
    if(typeof data.access_token!=='string'||!Number.isFinite(data.expires_in)||data.expires_in<=0)throw Error('missing token');
    cached={value:data.access_token,until:Date.now()+Math.min(data.expires_in,3600)*1000-60000};
    return cached.value;
  }
  return ()=>cached?.until>Date.now()?Promise.resolve(cached.value):(pending??=refresh().finally(()=>{pending=undefined;}));
}
