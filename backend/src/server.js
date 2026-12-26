import { createServer } from 'node:http';
import { timingSafeEqual, createHash } from 'node:crypto';
import { challengeIds, getInstance, normalizeAnswer, asPublic } from './catalog.js';

const BODY_LIMIT=4096;
const routes = {
  list: '/api/ctf/challenges',
  me: '/api/ctf/me',
  leaderboard: '/api/ctf/leaderboard',
  health: '/healthz',
};
class ApiError extends Error {
  constructor(status,code,message,extra={}) {
    super(message);
    this.status=status;this.code=code;this.extra=extra;
  }
}
const notFound=()=>new ApiError(404,'not_found','Ресурс не найден.');
const unauthorized=()=>new ApiError(401,'unauthorized','Войдите в аккаунт.');
const invalidBody=()=>new ApiError(400,'invalid_body','Ожидается JSON с одним непустым полем answer.');
const hash=s=>createHash('sha256').update(s).digest();

async function readJson(req) {
  if (typeof req.headers['content-type'] !== 'string' || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'])) {
    throw new ApiError(415,'unsupported_media_type','Используйте application/json.');
  }
  const size=Number(req.headers['content-length']||0);
  if (size>BODY_LIMIT) {
    req.resume();
    throw new ApiError(413,'body_too_large','Слишком большой запрос.');
  }
  const body=await new Promise((resolve,reject)=>{
    let n=0, settled=false;
    const chunks=[];
    req.on('data', chunk=>{
      if (settled) return;
      n+=chunk.length;
      if (n>BODY_LIMIT) {
        settled=true;
        reject(new ApiError(413,'body_too_large','Слишком большой запрос.'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end',()=>{
      if (!settled) {settled=true;resolve(Buffer.concat(chunks).toString('utf8'));}
    });
    req.on('error',()=>{
      if (!settled) {settled=true;reject(invalidBody());}
    });
    req.on('aborted',()=>{
      if (!settled) {settled=true;reject(invalidBody());}
    });
  });
  let data;
  try {data=JSON.parse(body);} catch {throw invalidBody();}
  if (!data || Array.isArray(data) || typeof data!=='object' ||
      Object.keys(data).length!==1 || !Object.hasOwn(data,'answer') ||
      typeof data.answer!=='string' || !data.answer.trim() || data.answer.length>200) {
    throw invalidBody();
  }
  return data;
}

function respond(res,status,data) {
  const body=JSON.stringify(data);
  res.statusCode=status;
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Content-Length',Buffer.byteLength(body,'utf8'));
  res.end(body);
}

export function parseOrigins(value, { allowLocal = false } = {}) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('ALLOWED_ORIGINS is required');
  const result=[];
  for (const raw of value.split(',')) {
    const candidate=raw.trim();
    let url;
    try {url=new URL(candidate);} catch {throw new Error('Invalid ALLOWED_ORIGINS');}
    const local=allowLocal && url.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
    if ((!local && url.protocol!=='https:') || url.origin!==candidate || url.origin==='null') {
      throw new Error('ALLOWED_ORIGINS must contain exact HTTPS origins (no wildcard/path)');
    }
    result.push(url.origin);
  }
  return [...new Set(result)];
}

export function createCtfServer({ store, authenticate, secret, allowedOrigins, attemptLimit=12, windowMs=60_000, now=Date.now, logger=console }) {
  if (!store || typeof authenticate!=='function' || !secret || !Array.isArray(allowedOrigins)) {
    throw new Error('Missing CTF server dependencies');
  }
  const allow=new Set(allowedOrigins);
  const server=createServer({maxHeaderSize:16*1024,requestTimeout:15_000,headersTimeout:10_000},async (req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Vary','Origin');
    try {
      const origin=req.headers.origin;
      if (origin !== undefined) {
        if (typeof origin!=='string' || !allow.has(origin)) throw new ApiError(403,'origin_not_allowed','Этот источник запросов не разрешён.');
        res.setHeader('Access-Control-Allow-Origin',origin);
      }
      const url=new URL(req.url||'/', 'http://localhost');
      const path=url.pathname;
      const detailMatch=/^\/api\/ctf\/challenges\/(v2-\d{3})$/.exec(path);
      const submitMatch=/^\/api\/ctf\/challenges\/(v2-\d{3})\/submit$/.exec(path);
      const known=Object.values(routes).includes(path)||detailMatch||submitMatch;
      if (!known) throw notFound();
      if (req.method==='OPTIONS') {
        if (!origin) throw new ApiError(400,'bad_preflight','Origin обязателен для предварительного запроса.');
        const requestedMethod=req.headers['access-control-request-method'];
        const method=submitMatch?'POST':'GET';
        if (requestedMethod!==method) throw new ApiError(405,'method_not_allowed','Метод не разрешён.');
        const headers=String(req.headers['access-control-request-headers']||'').split(',').filter(Boolean).map(h=>h.trim().toLowerCase());
        if (headers.some(h=>!['authorization','content-type'].includes(h))) {
          throw new ApiError(403,'headers_not_allowed','Заголовки запроса не разрешены.');
        }
        res.setHeader('Access-Control-Allow-Methods', method);
        res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
        res.setHeader('Access-Control-Max-Age','600');
        res.statusCode=204;
        res.end();
        return;
      }
      if (req.method!==(submitMatch?'POST':'GET')) {
        res.setHeader('Allow',submitMatch?'POST, OPTIONS':'GET, OPTIONS');
        throw new ApiError(405,'method_not_allowed','Метод не разрешён.');
      }
      if (path===routes.health) return respond(res,200,{ok:true});
      const bearer=typeof req.headers.authorization==='string' &&
        /^Bearer ([^\s]+)$/i.exec(req.headers.authorization);
      if (!bearer || bearer[1].length>8192) throw unauthorized();
      let user;
      try {user=await authenticate(bearer[1]);} catch {throw unauthorized();}
      if (!user || typeof user.uid!=='string' || !user.uid || user.uid.length>128) throw unauthorized();
      if (path===routes.me) return respond(res,200,await store.me(user.uid));
      if (path===routes.leaderboard) return respond(res,200,{users:await store.leaderboard()});
      if (path===routes.list) {
        const done=new Set((await store.me(user.uid)).completed);
        return respond(res,200,{challenges:challengeIds.map(id=>asPublic(getInstance(secret,user.uid,id),done.has(id)))});
      }
      const id=(detailMatch||submitMatch)[1];
      const instance=getInstance(secret,user.uid,id);
      if (!instance) throw notFound();
      const progress=await store.me(user.uid);
      if (detailMatch) return respond(res,200,{challenge:asPublic(instance,progress.completed.includes(id),true)});
      if (submitMatch) {
        const {answer}=await readJson(req);
        if (progress.completed.includes(id)) return respond(res,200,{status:'already',points:0,totalPoints:progress.points});
        const retryAfter=await store.takeAttempt(user.uid,now(),attemptLimit,windowMs);
        if (retryAfter!==null) {
          res.setHeader('Retry-After',String(retryAfter));
          throw new ApiError(429,'rate_limited','Слишком много попыток. Повторите позже.',{retryAfter});
        }
        const correct=timingSafeEqual(hash(normalizeAnswer(answer)),hash(normalizeAnswer(instance.answer)));
        if (!correct) {
          return respond(res,200,{status:'wrong',points:0,totalPoints:(await store.me(user.uid)).points});
        }
        // uid and display name are from authenticating user; points and id are server-controlled.
        return respond(res,200,await store.award(user.uid,user.displayName||'Участник',instance.id,instance.points));
      }
      throw notFound();
    } catch (error) {
      if (res.writableEnded || res.destroyed) return;
      if (error instanceof ApiError) {
        return respond(res,error.status,{error:error.code,message:error.message,...error.extra});
      }
      // Never log answers, request headers, tokens, DB values, or arbitrary exception text.
      logger.error?.('CTF API internal error');
      return respond(res,500,{error:'internal_error',message:'Сервис временно недоступен. Попробуйте позже.'});
    }
  });
  server.maxRequestsPerSocket=50;
  server.keepAliveTimeout=5000;
  return server;
}
