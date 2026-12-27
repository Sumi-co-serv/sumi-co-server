// Cloudflare D1 binding is server-side. All SQL is static + bound params.
// D1 batch() commits the entire list atomically; no client can submit arbitrary SQL.
export class D1Store {
  constructor(db) {
    if (!db || typeof db.prepare !== 'function' || typeof db.batch !== 'function') {
      throw new Error('Missing D1 DB binding');
    }
    this.db = db;
  }
  stmt(sql,...args) {return this.db.prepare(sql).bind(...args);}

  async me(uid) {
    const result=await this.stmt(
      'SELECT challenge_id, awarded_points FROM ctf_solves WHERE uid=? ORDER BY challenge_id',uid).all();
    const rows=result.results || [];
    return {points:rows.reduce((sum,r)=>sum+Number(r.awarded_points),0),
      solvedCount:rows.length,completed:rows.map(r=>r.challenge_id)};
  }

  async award(uid,displayName,id,points,now=Date.now()) {
    // Materialize the rank totals from the immutable, unique ledger in the SAME
    // transaction. It avoids repeated full-table aggregation in the leaderboard.
    const results=await this.db.batch([
      this.stmt('INSERT INTO ctf_users(uid,display_name) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET display_name=excluded.display_name',uid,displayName),
      this.stmt('INSERT INTO ctf_solves(uid,challenge_id,awarded_points,solved_at) VALUES(?,?,?,?) ON CONFLICT(uid,challenge_id) DO NOTHING',uid,id,points,now),
      this.stmt(`UPDATE ctf_users SET
        points=(SELECT COALESCE(SUM(awarded_points),0) FROM ctf_solves WHERE uid=?),
        solved_count=(SELECT COUNT(*) FROM ctf_solves WHERE uid=?) WHERE uid=?`,uid,uid,uid),
      this.stmt('SELECT points FROM ctf_users WHERE uid=?',uid),
    ]);
    const changes=results[1]?.meta?.changes;
    const totalPoints=Number(results[3]?.results?.[0]?.points);
    if (![0,1].includes(changes) || !Number.isSafeInteger(totalPoints) || totalPoints<0) {
      throw new Error('Unexpected D1 award response');
    }
    return {status:changes===1?'correct':'already',points:changes===1?points:0,totalPoints};
  }

  async takeAttempt(uid,now,limit,windowMs) {
    const cutoff=now-windowMs;
    const [update, select]=await this.db.batch([
      this.stmt(`INSERT INTO ctf_attempt_windows(uid,window_start_ms,attempts)
        VALUES(?,?,1) ON CONFLICT(uid) DO UPDATE SET
        window_start_ms=CASE WHEN ctf_attempt_windows.window_start_ms<=? THEN excluded.window_start_ms ELSE ctf_attempt_windows.window_start_ms END,
        attempts=CASE WHEN ctf_attempt_windows.window_start_ms<=? THEN 1 ELSE ctf_attempt_windows.attempts+1 END
        WHERE ctf_attempt_windows.window_start_ms<=? OR ctf_attempt_windows.attempts<?`,uid,now,cutoff,cutoff,cutoff,limit),
      this.stmt('SELECT window_start_ms FROM ctf_attempt_windows WHERE uid=?',uid),
    ]);
    const changes=update?.meta?.changes;
    const start=Number(select?.results?.[0]?.window_start_ms);
    if (![0,1].includes(changes)||!Number.isSafeInteger(start)||start<0) throw new Error('Unexpected D1 limiter response');
    return changes===1?null:Math.max(1,Math.ceil((start+windowMs-now)/1000));
  }

  async leaderboard() {
    const result=await this.stmt(`SELECT uid,display_name AS displayName, points, solved_count AS solvedCount
      FROM ctf_users WHERE solved_count>0 ORDER BY points DESC,solved_count DESC,uid ASC LIMIT 200`).all();
    return (result.results||[]).map(r=>({uid:r.uid,displayName:r.displayName,points:Number(r.points),solvedCount:Number(r.solvedCount)}));
  }
}
