import { readFileSync } from 'node:fs';
import { createMysqlPool } from './store.js';

const pool = await createMysqlPool();
try {
  const sql = readFileSync(new URL('../migrations/001_ctf.sql', import.meta.url), 'utf8');
  // The migration contains only single CREATE TABLE IF NOT EXISTS statements.
  for (const statement of sql.split(';').map(s => s.trim()).filter(Boolean)) {
    await pool.query(statement);
  }
  console.log('CTF v2 migration verified: tables exist.');
} finally {
  await pool.end();
}
