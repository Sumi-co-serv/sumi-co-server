const PROJECT_ID = 'sumi-co';

function cleanDisplayName(value) {
  if (typeof value !== 'string') return 'Участник';
  const cleaned = value.normalize('NFC').replace(/[\p{Cc}\p{Cf}<>]/gu,'').replace(/\s+/gu,' ').trim();
  if (!cleaned || cleaned.includes('@')) return 'Участник';
  return Array.from(cleaned).slice(0,80).join('');
}

export function identityFromClaims(claims) {
  const uid=claims?.uid;
  if (typeof uid !== 'string' || !uid || uid.length > 128 || uid.trim() !== uid || /\p{Cc}/u.test(uid)) {
    throw new Error('Invalid identity');
  }
  return { uid, displayName: cleanDisplayName(claims.name) };
}

export async function createFirebaseAuthenticator() {
  const { initializeApp, getApps, applicationDefault } = await import('firebase-admin/app');
  const { getAuth } = await import('firebase-admin/auth');
  const app = getApps().find(a=>a.name==='sumi-co-ctf') ||
    initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID },'sumi-co-ctf');
  const auth=getAuth(app);
  return async token => {
    // Verification includes signature, issuer, audience, expiry, revocation and disabled user.
    const claims=await auth.verifyIdToken(token,true);
    if (claims.aud!==PROJECT_ID || claims.iss!==`https://securetoken.google.com/${PROJECT_ID}`) {
      throw new Error('Invalid project');
    }
    return identityFromClaims(claims);
  };
}

// Deliberately separate local-only authentication; never imported/used by index.js.
export function createDemoAuthenticator() {
  const users={
    'demo-alice':{uid:'demo-alice',displayName:'Тестовый участник А'},
    'demo-bob':{uid:'demo-bob',displayName:'Тестовый участник Б'},
  };
  return async token=>{
    if (!Object.hasOwn(users,token)) throw new Error('Invalid demo identity');
    return users[token];
  };
}
