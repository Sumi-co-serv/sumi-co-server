import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createCtfServer, parseOrigins } from '../src/server.js';
import { MemoryStore, mysqlPoolConfig } from '../src/store.js';
import { createDemoAuthenticator, identityFromClaims } from '../src/auth.js';
import { metadata, getInstance, challengeIds } from '../src/catalog.js';

const secret='unit-test-only-not-a-production-key';
const local='http://127.0.0.1:5173';
const alice='demo-alice', bob='demo-bob';

async function fixture(run,opts={}) {
  const store=new MemoryStore();
  const server=createCtfServer({store, authenticate:createDemoAuthenticator(),secret,
    allowedOrigins:[local],attemptLimit:500,logger:{error(){}},...opts});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const base='http://127.0.0.1:'+server.address().port;
  const call=async (path,opts={})=>{
    const headers={...(opts.token===null?{}:{Authorization:'Bearer '+(opts.token||alice)}),...opts.headers};
    if (opts.body!==undefined) headers['Content-Type']??='application/json';
    const response=await fetch(base+path,{method:opts.method||(opts.body===undefined?'GET':'POST'), headers,
      ...(opts.body!==undefined?{body:typeof opts.body==='string'?opts.body:JSON.stringify(opts.body)}:{})});
    return {status:response.status,headers:response.headers,data:response.status===204?null:await response.json()};
  };
  try {await run(call,store);}
  finally {await new Promise(resolve=>server.close(resolve));}
}

test('production cannot start in demo mode; demo is explicit and refuses production NODE_ENV',()=>{
  const root=new URL('..',import.meta.url);
  for (const [file,env] of [
    ['src/index.js',{...process.env,CTF_MODE:'demo'}],
    ['src/demo.js',{...process.env,CTF_MODE:'',NODE_ENV:'development'}],
    ['src/demo.js',{...process.env,CTF_MODE:'demo',NODE_ENV:'production'}],
  ]) {
    const result=spawnSync(process.execPath,[file],{cwd:root,env,timeout:3000});
    assert.equal(result.status,1);
  }
});

test('profile identity sanitizes display name and fails closed for invalid UID',()=>{
  assert.deepEqual(identityFromClaims({uid:'uid-1',name:'  Алина  Иванова  ',email:'never-return@example.invalid'}),{uid:'uid-1',displayName:'Алина Иванова'});
  assert.equal(identityFromClaims({uid:'uid-1',name:'name@example.invalid'}).displayName,'Участник');
  assert.throws(()=>identityFromClaims({uid:'x\0',name:'name'}));
  assert.throws(()=>identityFromClaims({uid:'x'.repeat(129)}));
  assert.throws(()=>identityFromClaims({uid:undefined}));
});

test('MySQL configuration requires credentials and TLS off may only use loopback in production',()=>{
  const env={DB_HOST:'mysql.example.invalid',DB_USER:'ctf',DB_NAME:'ctf',DB_PASSWORD:'test-only'};
  const config=mysqlPoolConfig(env);
  assert.equal(config.ssl.rejectUnauthorized,true);
  assert.equal(config.multipleStatements,false);
  assert.throws(()=>mysqlPoolConfig({...env,DB_TLS:'off'}));
  assert.equal(mysqlPoolConfig({...env,DB_HOST:'127.0.0.1',DB_TLS:'off'}).ssl,undefined);
  assert.throws(()=>mysqlPoolConfig({...env,DB_PASSWORD:''}));
});

test('CORS exact origins only, malformed preflight and unauthenticated requests denied',async ()=>{
  assert.deepEqual(parseOrigins('https://sumi-co.web.app,https://sumi-co.firebaseapp.com'),['https://sumi-co.web.app','https://sumi-co.firebaseapp.com']);
  assert.throws(()=>parseOrigins('*'));
  assert.throws(()=>parseOrigins('https://sumi-co.web.app/path'));
  assert.throws(()=>parseOrigins('http://example.invalid'));
  await fixture(async call=>{
    const denied=await call('/api/ctf/challenges',{headers:{Origin:'https://example.invalid'}});
    assert.equal(denied.status,403);
    assert.equal(denied.headers.get('Access-Control-Allow-Origin'),null);
    const unauth=await call('/api/ctf/challenges',{token:null});
    assert.equal(unauth.status,401);
    assert.equal((await call('/api/ctf/me',{token:'invalid'})).status,401);
    assert.equal((await call('/api/ctf/challenges/v2-999')).status,404);
    const preflight=await call('/api/ctf/challenges/v2-001/submit',{method:'OPTIONS',headers:{
      'Origin':local,'Access-Control-Request-Method':'POST',
      'Access-Control-Request-Headers':'authorization, content-type',
    }});
    assert.equal(preflight.status,204);
    assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),local);
    const invalidPreflight=await call('/api/ctf/challenges/v2-001/submit',{method:'OPTIONS',headers:{
      'Origin':local,'Access-Control-Request-Method':'DELETE',
    }});
    assert.equal(invalidPreflight.status,405);
  });
});

test('all 20 tasks: authenticated details, wrong answers, correct awards, no duplicates, users isolated',async ()=>{
  await fixture(async call=>{
    const listing=await call('/api/ctf/challenges');
    assert.equal(listing.status,200);assert.equal(listing.data.challenges.length,20);
    assert.ok(listing.data.challenges.every(c=>!c.solved&&!Object.hasOwn(c,'answer')&&!Object.hasOwn(c,'hints')));
    let total=0;
    for(const id of challengeIds) {
      const endpoint='/api/ctf/challenges/'+id;
      const detail=await call(endpoint);
      assert.equal(detail.status,200);
      const instance=getInstance(secret,alice,id);
      assert.equal(detail.data.challenge.artifact,instance.artifact);
      assert.ok(detail.data.challenge.hints.length);
      assert.equal(Object.hasOwn(detail.data.challenge,'answer'),false);
      assert.deepEqual((await call(endpoint+'/submit',{body:{answer:'INCORRECT_VALUE'}})).data,{status:'wrong',points:0,totalPoints:total});
      total+=instance.points;
      assert.deepEqual((await call(endpoint+'/submit',{body:{answer:'SUMI{'+instance.answer+'}'}})).data,{status:'correct',points:instance.points,totalPoints:total});
      assert.deepEqual((await call(endpoint+'/submit',{body:{answer:instance.answer}})).data,{status:'already',points:0,totalPoints:total});
      assert.equal((await call(endpoint)).data.challenge.solved,true);
    }
    assert.equal(total,metadata.reduce((n,c)=>n+c.points,0));
    assert.deepEqual((await call('/api/ctf/me')).data,{points:total,solvedCount:20,completed:challengeIds});
    assert.deepEqual((await call('/api/ctf/me',{token:bob})).data,{points:0,solvedCount:0,completed:[]});
    assert.notEqual((await call('/api/ctf/challenges/v2-002',{token:bob})).data.challenge.artifact,
      (await call('/api/ctf/challenges/v2-002')).data.challenge.artifact);
    const leader=(await call('/api/ctf/leaderboard',{token:bob})).data;
    assert.deepEqual(leader,{users:[{uid:alice,displayName:'Тестовый участник А',points:total,solvedCount:20}]});
  });
});

test('concurrent same-answer submissions are awarded once; injected client points/name are rejected', async ()=>{
  await fixture(async call=>{
    const id='v2-001', endpoint='/api/ctf/challenges/'+id+'/submit';
    const answer=getInstance(secret,alice,id).answer;
    assert.equal((await call(endpoint,{body:{answer,points:9999,uid:bob}})).status,400);
    assert.equal((await call(endpoint,{body:'{"answer":false}'})).status,400);
    assert.equal((await call(endpoint,{body:'broken'})).status,400);
    assert.equal((await call(endpoint,{body:'x'.repeat(5000)})).status,413);
    assert.equal((await call(endpoint,{body:'value',headers:{'Content-Type':'text/plain'}})).status,415);
    const results=await Promise.all(Array.from({length:10},()=>call(endpoint,{body:{answer}})));
    assert.equal(results.filter(r=>r.data.status==='correct').length,1);
    assert.equal(results.filter(r=>r.data.status==='already').length,9);
    assert.equal((await call('/api/ctf/me')).data.points,100);
  });
});

test('rate limits apply across tasks per uid, reset after window, other users independent',async ()=>{
  let now=100_000;
  await fixture(async call=>{
    const endpoint=id=>'/api/ctf/challenges/'+id+'/submit';
    for(const id of ['v2-001','v2-002']) assert.equal((await call(endpoint(id),{body:{answer:'incorrect'}})).status,200);
    const blocked=await call(endpoint('v2-003'),{body:{answer:'incorrect'}});
    assert.equal(blocked.status,429);
    assert.equal(blocked.data.error,'rate_limited');
    assert.equal(blocked.headers.get('Retry-After'),'60');
    assert.equal((await call(endpoint('v2-001'),{body:{answer:'incorrect'},token:bob})).status,200);
    now+=60_001;
    assert.equal((await call(endpoint('v2-003'),{body:{answer:'incorrect'}})).status,200);
  },{now:()=>now,windowMs:60_000,attemptLimit:2});
});
