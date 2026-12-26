// Production entrypoint. It cannot select demo mode from any environment variable.
import { createFirebaseAuthenticator } from './auth.js';
import { createMysqlPool, MysqlStore } from './store.js';
import { createCtfServer, parseOrigins } from './server.js';

async function start() {
  if (process.env.CTF_MODE && process.env.CTF_MODE!=='production') {
    throw new Error('Production entrypoint refuses non-production mode');
  }
  const secret=process.env.CTF_SECRET;
  if (!secret || secret.trim()!==secret || Buffer.byteLength(secret,'utf8')<32) {
    throw new Error('CTF_SECRET must be at least 32 bytes, randomly generated and kept private');
  }
  const port=Number(process.env.PORT||8080);
  if (!Number.isSafeInteger(port)||port<1||port>65535) throw new Error('Invalid PORT');
  const allowedOrigins=parseOrigins(process.env.ALLOWED_ORIGINS);
  const pool=await createMysqlPool();
  try {
    // Fail closed if migration hasn't run; no schema changes performed by normal startup.
    await pool.query('SELECT uid FROM ctf_users LIMIT 0');
    await pool.query('SELECT challenge_id FROM ctf_solves LIMIT 0');
    await pool.query('SELECT uid FROM ctf_attempt_windows LIMIT 0');
    const authenticate=await createFirebaseAuthenticator();
    const store=new MysqlStore(pool);
    const server=createCtfServer({store,authenticate,secret,allowedOrigins});
    server.listen(port,'0.0.0.0',()=>console.log(`CTF API ready on port ${port} (MySQL, Firebase Auth)`));
    const stop=()=>server.close(async()=>{await store.close();process.exit(0);});
    process.on('SIGTERM',stop);
    process.on('SIGINT',stop);
  } catch (error) {
    await pool.end();
    throw error;
  }
}
try {await start();} catch {
  console.error('CTF startup failed. Check the required configuration, Firebase credentials, network and SQL migration.');
  process.exitCode=1;
}
