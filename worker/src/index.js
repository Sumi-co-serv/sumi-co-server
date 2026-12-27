// Production is the only entrypoint. No demo identities, trust switches,
// token bypass, client-side answers, or external Firebase database writes.
import { Buffer } from 'node:buffer';
import { createFirebaseVerifier } from './firebase-auth.js';
import { createCtfHandler, parseOrigins } from './api.js';
import { D1Store } from './d1-store.js';

let verifier,verifierKey;
function authenticateFor(key) {
  if(!verifier||verifierKey!==key) {
    verifier=createFirebaseVerifier({apiKey:key});verifierKey=key;
  }
  return verifier;
}

export default {
  async fetch(request,env) {
    try {
      const secret=env.CTF_SECRET;
      if(typeof secret!=='string'||secret.trim()!==secret||Buffer.byteLength(secret,'utf8')<32) throw new Error('Missing server secret');
      const store=new D1Store(env.DB);
      return await createCtfHandler({
        store,secret,authenticate:authenticateFor(env.FIREBASE_WEB_API_KEY),allowedOrigins:parseOrigins(env.ALLOWED_ORIGINS),
      })(request);
    } catch {
      // Configuration errors fail closed. Never expose environment values.
      const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
      try {
        const origin=request.headers.get('origin');
        if(origin&&parseOrigins(env.ALLOWED_ORIGINS).includes(origin)) headers['Access-Control-Allow-Origin']=origin;
      } catch {}
      return new Response(JSON.stringify({error:'unavailable',message:'Сервис временно недоступен.'}),{status:503,headers});
    }
  }
};
