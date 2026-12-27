-- The database belongs only to the Worker binding, never the browser or Firestore.
CREATE TABLE IF NOT EXISTS ctf_users (
  uid TEXT COLLATE BINARY PRIMARY KEY NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
  display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 80),
  points INTEGER NOT NULL DEFAULT 0 CHECK(points >= 0),
  solved_count INTEGER NOT NULL DEFAULT 0 CHECK(solved_count >= 0)
);

CREATE TABLE IF NOT EXISTS ctf_solves (
  uid TEXT COLLATE BINARY NOT NULL,
  challenge_id TEXT COLLATE BINARY NOT NULL CHECK(length(challenge_id) BETWEEN 1 AND 32),
  awarded_points INTEGER NOT NULL CHECK(awarded_points IN (100, 200, 300)),
  solved_at INTEGER NOT NULL,
  PRIMARY KEY(uid, challenge_id),
  FOREIGN KEY(uid) REFERENCES ctf_users(uid) ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE INDEX IF NOT EXISTS ctf_leaderboard_rank
  ON ctf_users(points DESC, solved_count DESC, uid ASC) WHERE solved_count > 0;

CREATE TABLE IF NOT EXISTS ctf_attempt_windows (
  uid TEXT COLLATE BINARY PRIMARY KEY NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
  window_start_ms INTEGER NOT NULL CHECK(window_start_ms >= 0),
  attempts INTEGER NOT NULL CHECK(attempts >= 0)
);
