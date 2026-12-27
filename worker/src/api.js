import { timingSafeEqual, createHash } from 'node:crypto';
import { metadata, getInstance, normalizeAnswer, asPublic } from '../../backend/src/catalog.js';
import { AuthUnavailable } from './firebase-auth.js';

const BODY_LIMIT=4096;
const routes={list:'/api/ctf/challenges',me:'/api/ctf/me',leaderboard:'/api/ctf/leaderboard',health:'/healthz',apiHealth:'/api/ctf/healthz'};

class ApiError extends Error {
  constructor(status,code,message,extra={}){super(message);this.status=status;this.code=code;this.extra=extra;}
}
const notFound=()=>new ApiError(404,'not_found','Ресурс не найден.');
const unauthorized=()=>new ApiError(401,'unauthorized','Войдите в аккаунт.');
const unavailable=()=>new ApiError(503,'unavailable','Сервис временно недоступен. Попробуйте позже.');
const invalidBody=()=>new ApiError(400,'invalid_body','Ожидается JSON с одним непустым полем answer.');
const hash=s=>createHash('sha256').update(s).digest();

export function parseOrigins(value) {
  if(typeof value!=='string'||!value.trim()) throw new Error('Missing allowed origins');
  const origins=value.split(',').map(value=>{
    const candidate=value.trim(),url=new URL(candidate);
    if(url.protocol!=='https:'||url.origin!==candidate||url.origin==='null') throw new Error('Require exact HTTPS origins');
    return url.origin;
  });
  return [...new Set(origins)];
}

async function readJson(request) {
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||'')) {
    throw new ApiError(415,'unsupported_media_type','Используйте application/json.');
  }
  if(Number(request.headers.get('content-length')||0)>BODY_LIMIT) throw new ApiError(413,'body_too_large','Слишком большой запрос.');
  if(!request.body) throw invalidBody();
  const reader=request.body.getReader(),chunks=[];
  let size=0;
  try {
    for(;;) {
      const {done,value}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      if(size>BODY_LIMIT) {await reader.cancel();throw new ApiError(413,'body_too_large','Слишком большой запрос.');}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  let data;
  try {
    const bytes=new Uint8Array(size);
    let offset=0;
    for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  } catch {throw invalidBody();}
  if(!data||Array.isArray(data)||typeof data!=='object'||Object.keys(data).length!==1||
     !Object.hasOwn(data,'answer')||typeof data.answer!=='string'||!data.answer.trim()||data.answer.length>200) {
    throw invalidBody();
  }
  return data;
}

export function createCtfHandler({store,authenticate,secret,allowedOrigins,attemptLimit=12,windowMs=60_000,now=Date.now,logger=console}) {
  if(!store||typeof authenticate!=='function'||!secret||!Array.isArray(allowedOrigins)) throw new Error('Missing worker dependencies');
  const allow=new Set(allowedOrigins);
  return async request=>{
    const headers=new Headers({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'});
    const json=(status,data)=>{headers.set('Content-Type','application/json; charset=utf-8');return new Response(JSON.stringify(data),{status,headers});};
    try {
      const origin=request.headers.get('origin');
      if(origin!==null) {
        if(!allow.has(origin)) throw new ApiError(403,'origin_not_allowed','Этот источник запросов не разрешён.');
        headers.set('Access-Control-Allow-Origin',origin);
      }
      const path=new URL(request.url).pathname;
      const detailMatch=/^\/api\/ctf\/challenges\/(v2-\d{3})$/.exec(path);
      const submitMatch=/^\/api\/ctf\/challenges\/(v2-\d{3})\/submit$/.exec(path);
      if(!Object.values(routes).includes(path)&&!detailMatch&&!submitMatch) throw notFound();
      const method=submitMatch?'POST':'GET';
      if(request.method==='OPTIONS') {
        if(!origin) throw new ApiError(400,'bad_preflight','Origin обязателен для предварительного запроса.');
        if(request.headers.get('access-control-request-method')!==method) throw new ApiError(405,'method_not_allowed','Метод не разрешён.');
        const requested=(request.headers.get('access-control-request-headers')||'').split(',').filter(Boolean).map(h=>h.trim().toLowerCase());
        if(requested.some(h=>!['authorization','content-type'].includes(h))) throw new ApiError(403,'headers_not_allowed','Заголовки запроса не разрешены.');
        headers.set('Access-Control-Allow-Methods',method);
        headers.set('Access-Control-Allow-Headers','Authorization, Content-Type');
        headers.set('Access-Control-Max-Age','600');
        return new Response(null,{status:204,headers});
      }
      if(request.method!==method) {
        headers.set('Allow',method+', OPTIONS');
        throw new ApiError(405,'method_not_allowed','Метод не разрешён.');
      }
      if(path===routes.health||path===routes.apiHealth) return json(200,{ok:true});
      const bearer=/^Bearer ([^\s]+)$/i.exec(request.headers.get('authorization')||'');
      if(!bearer||bearer[1].length>8192) throw unauthorized();
      let user;
      try {user=await authenticate(bearer[1]);}
      catch(error){if(error instanceof AuthUnavailable) throw unavailable();throw unauthorized();}
      if(!user||typeof user.uid!=='string'||!user.uid||user.uid.length>128) throw unauthorized();
      if(path===routes.me) return json(200,await store.me(user.uid));
      if(path===routes.leaderboard) return json(200,{users:await store.leaderboard()});
      if(path===routes.list) {
        const done=new Set((await store.me(user.uid)).completed);
        // Metadata only: the UI loads artifacts on detail. Do not spend Free-plan CPU on all 20 HMAC instances.
        return json(200,{challenges:metadata.map(challenge=>({...challenge,solved:done.has(challenge.id)}))});
      }
      const id=(detailMatch||submitMatch)[1],instance=getInstance(secret,user.uid,id);
      if(!instance) throw notFound();
      const progress=await store.me(user.uid);
      if(detailMatch) return json(200,{challenge:asPublic(instance,progress.completed.includes(id),true)});
      const {answer}=await readJson(request);
      if(progress.completed.includes(id)) return json(200,{status:'already',points:0,totalPoints:progress.points});
      const retryAfter=await store.takeAttempt(user.uid,now(),attemptLimit,windowMs);
      if(retryAfter!==null) {
        headers.set('Retry-After',String(retryAfter));
        throw new ApiError(429,'rate_limited','Слишком много попыток. Повторите позже.',{retryAfter});
      }
      const correct=timingSafeEqual(hash(normalizeAnswer(answer)),hash(normalizeAnswer(instance.answer)));
      if(!correct) return json(200,{status:'wrong',points:0,totalPoints:(await store.me(user.uid)).points});
      return json(200,await store.award(user.uid,user.displayName||'Участник',instance.id,instance.points,now()));
    } catch(error) {
      if(error instanceof ApiError) return json(error.status,{error:error.code,message:error.message,...error.extra});
      // Do not leak token, answer, request body or exception text.
      logger.error?.('CTF Worker internal error');
      return json(500,{error:'internal_error',message:'Сервис временно недоступен. Попробуйте позже.'});
    }
  };
}
