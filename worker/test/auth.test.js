import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createFirebaseVerifier, InvalidToken, AuthUnavailable } from '../src/firebase-auth.js';

const now=1_800_000_000;
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const pem=publicKey.export({type:'spki',format:'pem'});
const uid='offline-auth-test';
const base={sub:uid,aud:'sumi-co',iss:'https://securetoken.google.com/sumi-co',iat:now-10,auth_time:now-20,exp:now+3500,name:'Do not trust client'};
const part=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url');
function token(payload={},header={},key=privateKey) {
  const message=part({alg:'RS256',kid:'offline-key',...header})+'.'+part({...base,...payload});
  return message+'.'+sign('RSA-SHA256',Buffer.from(message),key).toString('base64url');
}
const response=(data,{status=200,headers={}}={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json',...headers}});
function fixture() {
  const calls={cert:0,account:0};
  const account={localId:uid,validSince:String(now-30),displayName:'  Test  User ',email:'not-returned@example.invalid'};
  let accountResponse=null,clock=now*1000;
  const authenticate=createFirebaseVerifier({apiKey:'offline-public-key',now:()=>clock,fetcher:async(url,init)=>{
    const u=new URL(url);
    if(u.hostname==='www.googleapis.com'){
      calls.cert++;assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');
      return response({'offline-key':pem},{headers:{'Cache-Control':'public, max-age=3600'}});
    }
    assert.equal(u.origin,'https://identitytoolkit.googleapis.com');
    assert.equal(u.pathname,'/v1/accounts:lookup');assert.equal(u.searchParams.get('key'),'offline-public-key');
    assert.equal(init.method,'POST');assert.equal(init.redirect,'manual');
    assert.equal(Object.keys(JSON.parse(init.body)).join(','),'idToken');
    calls.account++;
    return accountResponse||response({users:[account]});
  }});
  return {authenticate,calls,account,setAccountResponse:r=>accountResponse=r,advance:n=>clock+=n};
}

test('verifies signature and project, exact UID, calls only intended Google endpoints, caches cert but not revocation',async()=>{
  const {authenticate,calls,account}=fixture();
  const t=token();
  assert.deepEqual(await authenticate(t),{uid,displayName:'Test User'});
  assert.deepEqual(await authenticate(t),{uid,displayName:'Test User'});
  assert.deepEqual(calls,{cert:1,account:2});
  account.validSince=String(now-19);
  await assert.rejects(()=>authenticate(t),InvalidToken);
  assert.equal(calls.account,3);
});

test('invalid/foreign/expired tokens never call Google account lookup',async()=>{
  const {authenticate,calls}=fixture();
  const wrongKey=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey;
  for(const t of [
    'demo-alice','broken',
    token({aud:'otro-project'}),token({iss:'https://evil.invalid'}),token({exp:now}),
    token({iat:now+1}),token({auth_time:now+1}),token({sub:''}),token({firebase:{tenant:'other'}}),
    token({},{alg:'HS256'}),token({},{kid:'unknown-kid'}),token({}, {},wrongKey),
    token({},{crit:['anything']}),token({},{b64:false}),
    token().replace(/.$/,'?')
  ]) await assert.rejects(()=>authenticate(t),InvalidToken);
  assert.equal(calls.account,0);
});

test('disabled/deleted/mismatched user and revocation uncertainty fail closed',async()=>{
  const {authenticate,account,setAccountResponse}=fixture();
  account.disabled=true;
  await assert.rejects(()=>authenticate(token()),InvalidToken);
  account.disabled=false;account.localId='another-user';
  await assert.rejects(()=>authenticate(token()),InvalidToken);
  account.localId=uid;delete account.validSince;
  await assert.rejects(()=>authenticate(token()),AuthUnavailable);
  setAccountResponse(response({users:[]}));
  await assert.rejects(()=>authenticate(token()),InvalidToken);
  setAccountResponse(response({error:{message:'test-only'}},{status:500}));
  await assert.rejects(()=>authenticate(token()),AuthUnavailable);
});

test('certificate TTL uses Google cache headers',async()=>{
  const {authenticate,calls,advance}=fixture();
  // Two tokens with adjusted expiry so they remain valid after cache expiry.
  const longToken=token({exp:now+7200});
  await authenticate(longToken);
  advance(3600*1000+1);
  await authenticate(longToken);
  assert.equal(calls.cert,2);
});
