import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createMysqlPool, MysqlStore } from '../src/store.js';

test('isolated MySQL integration: migration, transactional score uniqueness, concurrent rate limit', {
  skip:process.env.RUN_MYSQL_INTEGRATION!=='1'
},async ()=>{
  // Guard against accidentally using a real database. This test writes only to
  // an explicitly named disposable loopback SQL database and generated user rows.
  assert.match(process.env.DB_NAME||'',/^ctf_test_[a-z0-9_]+$/);
  assert.ok(['127.0.0.1','localhost','::1'].includes(process.env.DB_HOST));
  const pool=await createMysqlPool();
  const store=new MysqlStore(pool);
  const uid='integration-'+randomBytes(10).toString('hex');
  const uid2=uid+'b';
  try {
    const sql=readFileSync(new URL('../migrations/001_ctf.sql',import.meta.url),'utf8');
    for (const statement of sql.split(';').map(s=>s.trim()).filter(Boolean)) await pool.query(statement);
    assert.deepEqual(await store.me(uid),{points:0,solvedCount:0,completed:[]});
    const attempts=await Promise.all(Array.from({length:16},()=>
      store.award(uid,'Тест','v2-001',100)));
    assert.equal(attempts.filter(a=>a.status==='correct').length,1);
    assert.equal(attempts.filter(a=>a.status==='already').length,15);
    assert.ok(attempts.every(a=>a.totalPoints===100));
    await Promise.all([
      store.award(uid,'Тест','v2-002',100),
      store.award(uid,'Тест','v2-008',300),
      store.award(uid2,'Другой тест','v2-008',300),
    ]);
    assert.deepEqual(await store.me(uid),{points:500,solvedCount:3,completed:['v2-001','v2-002','v2-008']});
    assert.deepEqual(await store.me(uid2),{points:300,solvedCount:1,completed:['v2-008']});
    const users=await store.leaderboard();
    assert.equal(users.find(r=>r.uid===uid)?.points,500);
    assert.equal(users.find(r=>r.uid===uid2)?.solvedCount,1);
    const now=Date.now();
    const limit=await Promise.all(Array.from({length:8},()=>store.takeAttempt(uid,now,2,60_000)));
    assert.equal(limit.filter(n=>n===null).length,2);
    assert.equal(limit.filter(n=>n===60).length,6);
    assert.equal(await store.takeAttempt(uid,now+60_001,2,60_000),null);
  } finally {
    // Never delete unrelated rows even in a disposable database.
    await pool.execute('DELETE FROM ctf_solves WHERE uid IN (?,?)',[uid,uid2]).catch(()=>{});
    await pool.execute('DELETE FROM ctf_attempt_windows WHERE uid IN (?,?)',[uid,uid2]).catch(()=>{});
    await pool.execute('DELETE FROM ctf_users WHERE uid IN (?,?)',[uid,uid2]).catch(()=>{});
    await store.close();
  }
});
