import { createPublicKey, verify } from 'node:crypto';
import { Buffer } from 'node:buffer';

// Official Firebase ID-token verification requirements:
// https://firebase.google.com/docs/auth/admin/verify-id-tokens
const PROJECT='sumi-co';
const ISSUER='https://securetoken.google.com/'+PROJECT;
const CERTS='https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const ACCOUNT_LOOKUP='https://identitytoolkit.googleapis.com/v1/accounts:lookup';

export class AuthUnavailable extends Error {}
export class InvalidToken extends Error {}
const invalid=()=>new InvalidToken('Invalid Firebase ID token');
const unavailable=()=>new AuthUnavailable('Firebase Auth temporarily unavailable');

function decodePart(part) {
  if (!/^[A-Za-z0-9_-]+$/.test(part)) throw invalid();
  const bin=Buffer.from(part,'base64url');
  if (!bin.length||bin.toString('base64url')!==part) throw invalid();
  return bin;
}
function decodeJson(part) {
  try {
    const result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decodePart(part)));
    if (!result||Array.isArray(result)||typeof result!=='object') throw invalid();
    return result;
  } catch {throw invalid();}
}

function cleanName(value) {
  if (typeof value!=='string') return 'Участник';
  const cleaned=value.normalize('NFC').replace(/[\p{Cc}\p{Cf}<>]/gu,'').replace(/\s+/gu,' ').trim();
  return cleaned&&!cleaned.includes('@')?Array.from(cleaned).slice(0,80).join(''):'Участник';
}

function validateClaims(claims,now) {
  const uid=claims.sub;
  const validTime=n=>Number.isSafeInteger(n)&&n>0;
  if (claims.aud!==PROJECT || claims.iss!==ISSUER ||
      typeof uid!=='string' || !uid || uid.length>128 || uid.trim()!==uid ||
      /[\p{Cc}\p{Cf}]/u.test(uid) ||
      !validTime(claims.exp) || !validTime(claims.iat) || !validTime(claims.auth_time) ||
      claims.exp<=now || claims.iat>now || claims.auth_time>claims.iat ||
      claims.exp<=claims.iat || (claims.nbf!==undefined&&(!validTime(claims.nbf)||claims.nbf>now))) {
    throw invalid();
  }
  // This application uses a single Firebase project, not Identity Platform tenants.
  if (claims.firebase?.tenant!==undefined) throw invalid();
  return uid;
}

function maxAge(headers) {
  const match=/(?:^|,)\s*max-age\s*=\s*(\d+)\s*(?:,|$)/i.exec(headers.get('cache-control')||'');
  if (!match) return 0;
  const ttl=Number(match[1]);
  const age=Number(headers.get('age')||0);
  if (!Number.isSafeInteger(ttl)||!Number.isFinite(age)||age<0) return 0;
  return Math.max(0,Math.min(ttl-age,21600))*1000;
}

export function createFirebaseVerifier({apiKey,fetcher=fetch,now=Date.now}={}) {
  if (typeof apiKey!=='string'||!apiKey.trim()||apiKey.length>200) throw unavailable();
  let certCache=new Map(),expires=0,lastFetch=0;
  async function refresh() {
    lastFetch=now();
      try {
        const resp=await fetcher(CERTS,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(5000)});
        if (!resp.ok) throw unavailable();
        const map=await resp.json();
        if (!map||Array.isArray(map)||typeof map!=='object') throw unavailable();
        const keys=new Map();
        for (const [kid,pem] of Object.entries(map)) {
          if (!/^[A-Za-z0-9_-]{1,128}$/.test(kid)||typeof pem!=='string') continue;
          const key=createPublicKey(pem);
          if (key.asymmetricKeyType==='rsa') keys.set(kid,key);
        }
        if (!keys.size) throw unavailable();
        certCache=keys;lastFetch=now();expires=lastFetch+maxAge(resp.headers);
      } catch {throw unavailable();}
  }

  return async function authenticate(token) {
    if (typeof token!=='string'||token.length>8192) throw invalid();
    const parts=token.split('.');
    if(parts.length!==3) throw invalid();
    const header=decodeJson(parts[0]),claims=decodeJson(parts[1]),signature=decodePart(parts[2]);
    if(header.alg!=='RS256'||typeof header.kid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(header.kid)||
      header.crit!==undefined||header.b64===false) throw invalid();
    const uid=validateClaims(claims,Math.floor(now()/1000));
    // Reject cheaply before upstream lookup; one cache refresh per isolate
    // every 30s at most for unknown kids to prevent key-fetch amplification.
    if (!certCache.size||now()>=expires) await refresh();
    else if(!certCache.has(header.kid)&&now()-lastFetch>=30000) await refresh();
    const key=certCache.get(header.kid);
    if(!key) throw invalid();
    let valid=false;
    try {valid=verify('RSA-SHA256',Buffer.from(parts[0]+'.'+parts[1]),key,signature);} catch {throw invalid();}
    if(!valid) throw invalid();

    // Only send a signature/claims-verified ID token to its intended Google
    // Identity Toolkit endpoint. No service-account key is required. Never
    // cache account state, store the token, log the lookup, or return user data.
    let resp;
    try {
      const url=new URL(ACCOUNT_LOOKUP);url.searchParams.set('key',apiKey);
      resp=await fetcher(url.href,{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token}),
        redirect:'manual',signal:AbortSignal.timeout(5000),
      });
    } catch {throw unavailable();}
    if((resp.status>=300&&resp.status<400)||resp.status===429||resp.status>=500) throw unavailable();
    if(!resp.ok) throw invalid();
    let data;
    try {data=await resp.json();} catch {throw unavailable();}
    const user=Array.isArray(data?.users)&&data.users.length===1?data.users[0]:null;
    if(!user||user.localId!==uid||user.disabled===true) throw invalid();
    // Firebase's Admin revocation check compares auth_time with validSince.
    // If Google does not return the revocation field, deny rather than assume.
    const validSince=typeof user.validSince==='string'&&/^\d+$/.test(user.validSince)?Number(user.validSince):NaN;
    if(!Number.isSafeInteger(validSince)||validSince<0) throw unavailable();
    if(claims.auth_time<validSince) throw invalid();
    return {uid,displayName:cleanName(user.displayName||claims.name)};
  };
}
