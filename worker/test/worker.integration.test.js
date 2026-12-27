import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync,mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import miniflare from 'miniflare';
const {Miniflare,convertV4MiniflareOptions,Response:MFResponse}=miniflare;
import { D1Store } from '../src/d1-store.js';
import { getInstance } from '../../backend/src/catalog.js';

const secret='offline-miniflare-fixture-secret(not production)';
const apiKey='offline-public-key';
const origin='https://sumi-co.web.app';
function keys() {
  const dir=mkdtempSync(join(tmpdir(),'ctf-test-cert-'));
  try {
    const key=join(dir,'key.pem'),cert=join(dir,'cert.pem');
    execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=offline-test.invalid','-keyout',key,'-out',cert],{stdio:'ignore'});
    return {privateKey:readFileSync(key),pem:readFileSync(cert,'utf8')};
  } catch {
    const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
    return {privateKey,pem:publicKey.export({type:'spki',format:'pem'})};
  } finally {rmSync(dir,{recursive:true,force:true});}
}
const {privateKey,pem}=keys();
const part=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url');
const uidA='test-worker-alice',uidB='test-worker-bob',uidR='test-worker-rate';
const now=Math.floor(Date.now()/1000),ts=now*1000;
function mint(uid,claims={}) {
  const body=part({alg:'RS256',kid:'worker-test'})+'.'+part({sub:uid,aud:'sumi-co',iss:'https://securetoken.google.com/sumi-co',iat:now-30,auth_time:now-50,exp:now+3300,...claims});
  return body+'.'+sign('RSA-SHA256',Buffer.from(body),privateKey).toString('base64url');
}
const tokens=new Map([[uidA,mint(uidA)],[uidB,mint(uidB)],[uidR,mint(uidR)]]);
const lookupCount={n:0};

async function fixture() {
  const outboundService=async request=>{
    const url=new URL(request.url);
    const response=(data,status=200,headers={})=>new MFResponse(JSON.stringify(data),{status,headers:{'Content-Type':'application/json',...headers}});
    if(request.method==='GET'&&url.href==='https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com') {
      return response({'worker-test':pem},200,{'Cache-Control':'public, max-age=3600'});
    }
    if(request.method==='POST'&&url.href==='https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+apiKey) {
      const body=await request.json();
      const entry=[...tokens].find(([,token])=>token===body.idToken);
      if(!entry||Object.keys(body).length!==1) return response({error:'invalid synthetic token'},401);
      const [uid]=entry;lookupCount.n++;
      return response({users:[{localId:uid,validSince:String(now-60),displayName:'Offline '+uid,email:'never-returned@example.invalid'}]});
    }
    throw new Error('Unexpected outbound request blocked in test');
  };
  const mf=new Miniflare(convertV4MiniflareOptions({
    modules:true,scriptPath:new URL('../dist/index.js',import.meta.url).pathname,
    compatibilityDate:'2025-04-15',compatibilityFlags:['nodejs_compat'],
    cf:false,outboundService,
    bindings:{CTF_SECRET:secret,FIREBASE_WEB_API_KEY:apiKey,ALLOWED_ORIGINS:origin},
    d1Databases:{DB:'local-ctf-test'},
  }));
  const db=await mf.getD1Database('DB');
  const sql=readFileSync(new URL('../migrations/0001_ctf.sql',import.meta.url),'utf8');
  await db.batch(sql.split(';').map(s=>s.trim()).filter(Boolean).map(s=>db.prepare(s)));
  async function call(path,{uid=uidA,token,method,body,headers={}}={}) {
    const auth=token??(uid===null?null:tokens.get(uid));
    const opts={method:method||(body===undefined?'GET':'POST'),headers:{Origin:origin,...(auth?{Authorization:'Bearer '+auth}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers}};
    if(body!==undefined) opts.body=typeof body==='string'?body:JSON.stringify(body);
    const response=await mf.dispatchFetch('http://127.0.0.1'+path,opts);
    return {status:response.status,headers:response.headers,data:response.status===204?null:await response.json()};
  }
  return {mf,db,call};
}

test('actual bundled Worker with Workerd, mocked Google Auth, real isolated D1 migrations and HTTP contract',async()=>{
  const {mf,db,call}=await fixture();
  try {
    assert.equal((await call('/healthz',{uid:null})).status,200);
    assert.equal((await call('/api/ctf/me',{uid:null})).status,401);
    const invalid=await call('/api/ctf/me',{token:'demo-alice'});
    assert.equal(invalid.status,401);
    assert.equal((await call('/api/ctf/me',{token:mint(uidA,{aud:'foreign'})})).status,401);
    assert.equal(lookupCount.n,0);
    const cors=await call('/api/ctf/me',{headers:{Origin:'https://attacker.invalid'}});
    assert.equal(cors.status,403);assert.equal(cors.headers.get('Access-Control-Allow-Origin'),null);
    const preflight=await call('/api/ctf/challenges/v2-001/submit',{method:'OPTIONS',uid:null,headers:{
      'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization, content-type'
    }});
    assert.equal(preflight.status,204);assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),origin);
    const list=await call('/api/ctf/challenges');
    assert.equal(list.status,200);
    assert.equal(list.data.challenges.length,44);
    assert.ok(list.data.challenges.every(c=>!c.solved&&!Object.hasOwn(c,'answer')&&!Object.hasOwn(c,'artifact')&&!Object.hasOwn(c,'hints')));
    assert.equal(list.headers.get('Cache-Control'),'no-store');
    const detail=await call('/api/ctf/challenges/v2-001');
    const instance=getInstance(secret,uidA,'v2-001');
    assert.equal(detail.data.challenge.artifact,instance.artifact);
    assert.ok(detail.data.challenge.hints.length>0);
    assert.ok(!Object.hasOwn(detail.data.challenge,'answer'));
    assert.equal((await call('/api/ctf/challenges/v2-001',{uid:uidB})).data.challenge.artifact,getInstance(secret,uidB,'v2-001').artifact);
    const endpoint='/api/ctf/challenges/v2-001/submit';
    assert.equal((await call(endpoint,{body:{answer:'false',points:10000}})).status,400);
    assert.equal((await call(endpoint,{body:'x'.repeat(5000)})).status,413);
    assert.equal((await call(endpoint,{body:'not json'})).status,400);
    assert.deepEqual((await call(endpoint,{body:{answer:'WRONG-OFFLINE'}})).data,{status:'wrong',points:0,totalPoints:0});
    const outcomes=await Promise.all(Array.from({length:5},()=>call(endpoint,{body:{answer:instance.answer}})));
    assert.equal(outcomes.filter(r=>r.data.status==='correct').length,1);
    assert.equal(outcomes.filter(r=>r.data.status==='already').length,4);
    assert.deepEqual((await call('/api/ctf/me')).data,{points:100,solvedCount:1,completed:['v2-001']});
    assert.deepEqual((await call('/api/ctf/me',{uid:uidB})).data,{points:0,solvedCount:0,completed:[]});
    const board=(await call('/api/ctf/leaderboard')).data;
    assert.deepEqual(board,{users:[{uid:uidA,displayName:'Offline '+uidA,points:100,solvedCount:1}]});
    assert.equal(Object.hasOwn(board.users[0],'email'),false);
    const classic=await call('/api/ctf/challenges/v2-021');
    assert.equal(classic.status,200);assert.equal(classic.data.challenge.legacyLevel,1);
    const recovered=classic.data.challenge.artifact.match(/data-state="review" data-ref="([^"]+)"/)[1];
    assert.deepEqual((await call('/api/ctf/challenges/v2-021/submit',{body:{answer:recovered}})).data,{status:'correct',points:100,totalPoints:200});
    assert.deepEqual((await call('/api/ctf/me')).data,{points:200,solvedCount:2,completed:['v2-001','v2-021']});
    assert.deepEqual((await call('/api/ctf/challenges/v2-021/submit',{body:{answer:recovered}})).data,{status:'already',points:0,totalPoints:200});
    const store=new D1Store(db);
    const u='direct-d1-concurrency';
    const direct=await Promise.all(Array.from({length:20},()=>store.award(u,'D1 test','v2-002',100,ts)));
    assert.equal(direct.filter(r=>r.status==='correct').length,1);
    assert.ok(direct.every(r=>r.totalPoints===100));
    const rates=await Promise.all(Array.from({length:10},()=>store.takeAttempt(u,ts,2,60_000)));
    assert.equal(rates.filter(r=>r===null).length,2);
    assert.equal(rates.filter(r=>r===60).length,8);
    assert.equal(await store.takeAttempt(u,ts+60_001,2,60_000),null);
    // HTTP attempt limit in a separate synthetic UID. No real account calls.
    for(let i=0;i<12;i++) assert.equal((await call(endpoint,{uid:uidR,body:{answer:'WRONG'}})).status,200);
    const limited=await call(endpoint,{uid:uidR,body:{answer:'WRONG'}});
    assert.equal(limited.status,429);assert.equal(limited.data.error,'rate_limited');
    assert.ok(Number(limited.headers.get('Retry-After'))>=1);
  } finally {await mf.dispose();}
});
