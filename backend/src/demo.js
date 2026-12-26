// Local development only. This never binds a public interface and uses isolated in-memory data.
// Production npm start refuses demo mode, so this cannot be mistaken for a deployed API.
import { randomBytes } from 'node:crypto';
import { createDemoAuthenticator } from './auth.js';
import { MemoryStore } from './store.js';
import { createCtfServer } from './server.js';

if (process.env.NODE_ENV==='production' || process.env.CTF_MODE!=='demo') {
  console.error('Demo requires CTF_MODE=demo and must not use NODE_ENV=production.');
  process.exit(1);
}
const port=Number(process.env.PORT||8081);
if (!Number.isSafeInteger(port)||port<1||port>65535) throw new Error('Invalid PORT');
const server=createCtfServer({
  store:new MemoryStore(),
  authenticate:createDemoAuthenticator(),
  secret:randomBytes(32),
  allowedOrigins:['http://localhost:5173','http://127.0.0.1:5173','http://localhost:4173','http://127.0.0.1:4173'],
});
server.listen(port,'127.0.0.1',()=>console.log(`LOCAL DEMO ONLY http://127.0.0.1:${port}; non-production test tokens, scores reset on restart.`));
