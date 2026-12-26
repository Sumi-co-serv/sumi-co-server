import { readFileSync } from 'node:fs';

// Explicit development adapter; production index.js always uses MySQLStore.
export class MemoryStore {
  constructor() {
    this.solves = new Map();
    this.names = new Map();
    this.attempts = new Map();
  }
  async me(uid) {
    const completed = [...(this.solves.get(uid)?.keys() || [])].sort();
    const points = [...(this.solves.get(uid)?.values() || [])].reduce((a,b) => a+b,0);
    return { points, solvedCount: completed.length, completed };
  }
  async award(uid, displayName, id, points) {
    // No async operation between existence check and insertion.
    let solves = this.solves.get(uid);
    if (!solves) this.solves.set(uid, solves = new Map());
    this.names.set(uid, displayName);
    const insert = !solves.has(id);
    if (insert) solves.set(id, points);
    return { status: insert ? 'correct' : 'already', points: insert ? points : 0,
      totalPoints: [...solves.values()].reduce((a,b) => a+b,0) };
  }
  async takeAttempt(uid, now, limit, windowMs) {
    let row = this.attempts.get(uid);
    if (!row || now - row.start >= windowMs) {
      row = { start: now, count: 0 };
      this.attempts.set(uid, row);
    }
    if (row.count >= limit) return Math.max(1, Math.ceil((row.start + windowMs - now)/1000));
    row.count++;
    return null;
  }
  async leaderboard() {
    const users = [];
    for (const [uid, solves] of this.solves) {
      users.push({ uid, displayName: this.names.get(uid) || 'Участник',
        points: [...solves.values()].reduce((a,b)=>a+b,0), solvedCount: solves.size });
    }
    return users.sort((a,b)=>b.points - a.points || b.solvedCount - a.solvedCount || (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0)).slice(0,200);
  }
  async close() {}
}

function readEnv(env, name) {
  if (typeof env[name] !== 'string' || !env[name].trim()) throw new Error(`Missing ${name}`);
  return env[name];
}

export function mysqlPoolConfig(env = process.env, { allowLocalInsecure = false } = {}) {
  const host = readEnv(env,'DB_HOST');
  const port = Number(env.DB_PORT || '3306');
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw new Error('Invalid DB_PORT');
  const dbTls = env.DB_TLS || 'required';
  if (dbTls !== 'required' && dbTls !== 'off') throw new Error('Invalid DB_TLS');
  if (dbTls === 'off' && !allowLocalInsecure && !['127.0.0.1','::1','localhost'].includes(host)) {
    throw new Error('DB_TLS=off allowed only for loopback in production');
  }
  const caFile = env.DB_SSL_CA_FILE;
  const ssl = dbTls === 'required' ? {
    minVersion: 'TLSv1.2', rejectUnauthorized: true,
    ...(caFile ? { ca: readFileSync(caFile, 'utf8') } : {}),
  } : undefined;
  return {
    host, port, user: readEnv(env,'DB_USER'), password: readEnv(env,'DB_PASSWORD'),
    database: readEnv(env,'DB_NAME'), ssl,
    waitForConnections: true, connectionLimit: 8, queueLimit: 32,
    connectTimeout: 8000, supportBigNumbers: true, bigNumberStrings: false,
    multipleStatements: false, enableKeepAlive: true, charset: 'utf8mb4'
  };
}
export async function createMysqlPool(env = process.env, opts = {}) {
  const mysql = await import('mysql2/promise');
  return mysql.createPool(mysqlPoolConfig(env, opts));
}

export class MysqlStore {
  constructor(pool) { this.pool = pool; }
  async me(uid) {
    const [result] = await this.pool.execute(
      'SELECT challenge_id, awarded_points FROM ctf_solves WHERE uid=? ORDER BY challenge_id',
      [uid]
    );
    return { points: result.reduce((sum, row)=>sum + Number(row.awarded_points),0),
      solvedCount: result.length, completed: result.map(row => row.challenge_id) };
  }
  async award(uid, displayName, id, points) {
    const conn = await this.pool.getConnection();
    try {
      await conn.beginTransaction();
      // Upsert takes an InnoDB exclusive lock on the user row, serializing awards for that UID.
      await conn.execute(
        'INSERT INTO ctf_users (uid, display_name) VALUES (?, ?) ON DUPLICATE KEY UPDATE display_name=?',
        [uid, displayName, displayName]
      );
      const [prior] = await conn.execute(
        'SELECT challenge_id FROM ctf_solves WHERE uid=? AND challenge_id=? FOR UPDATE',
        [uid,id]
      );
      const insert = prior.length === 0;
      if (insert) {
        // Primary key (uid, challenge_id) is also a hard uniqueness guarantee in SQL.
        await conn.execute(
          'INSERT INTO ctf_solves (uid, challenge_id, awarded_points) VALUES (?, ?, ?)',
          [uid,id,points]
        );
      }
      const [totals] = await conn.execute(
        'SELECT COALESCE(SUM(awarded_points),0) AS points FROM ctf_solves WHERE uid=?',
        [uid]
      );
      await conn.commit();
      return { status: insert?'correct':'already', points: insert?points:0, totalPoints: Number(totals[0].points) };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  }
  async takeAttempt(uid, now, limit, windowMs) {
    const conn=await this.pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.execute(
        'INSERT INTO ctf_attempt_windows (uid, window_start_ms, attempts) VALUES (?, ?, 0) ON DUPLICATE KEY UPDATE uid=uid',
        [uid,now]
      );
      const [rows] = await conn.execute(
        'SELECT window_start_ms, attempts FROM ctf_attempt_windows WHERE uid=? FOR UPDATE',
        [uid]
      );
      const row=rows[0];
      let start=Number(row.window_start_ms), count=Number(row.attempts);
      if (now-start>=windowMs) {start=now;count=0;}
      if (count>=limit) {
        await conn.commit();
        return Math.max(1, Math.ceil((start+windowMs-now)/1000));
      }
      await conn.execute(
        'UPDATE ctf_attempt_windows SET window_start_ms=?, attempts=? WHERE uid=?',
        [start,count+1,uid]
      );
      await conn.commit();
      return null;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  }
  async leaderboard() {
    const [rows] = await this.pool.execute(
      `SELECT u.uid, u.display_name AS displayName,
          SUM(s.awarded_points) AS points, COUNT(*) AS solvedCount
       FROM ctf_users u INNER JOIN ctf_solves s ON s.uid=u.uid
       GROUP BY u.uid, u.display_name
       ORDER BY points DESC, solvedCount DESC, u.uid ASC LIMIT 200`
    );
    return rows.map(r => ({ uid:r.uid, displayName:r.displayName, points:Number(r.points), solvedCount:Number(r.solvedCount) }));
  }
  async close() { await this.pool.end(); }
}
