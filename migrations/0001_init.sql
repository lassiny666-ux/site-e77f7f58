-- Group Habit Tracker's schema (backend contract 001_init, extended with the
-- tables the owner's flow needs: members' habit-plan entries with hidden
-- stakes, per-entry self-unlock, and the platform's fixed event/contact
-- tables). Dates are ISO calendar dates (YYYY-MM-DD); timestamps are ISO.
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE,
  email TEXT,
  name TEXT,
  plan TEXT DEFAULT 'free',
  created_at TEXT
);
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at TEXT
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE TABLE groups (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  cycle_length TEXT NOT NULL,
  rules TEXT,
  hidden_stakes TEXT,
  join_code TEXT UNIQUE,
  status TEXT DEFAULT 'active',
  created_at TEXT
);
CREATE INDEX idx_groups_owner ON groups(owner_id);
CREATE TABLE group_members (
  group_id TEXT NOT NULL REFERENCES groups(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  role TEXT DEFAULT 'member',
  joined_at TEXT,
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX idx_group_members_user ON group_members(user_id);
CREATE TABLE cycles (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id),
  number INTEGER NOT NULL,
  started_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  archived INTEGER DEFAULT 0,
  archive_json TEXT,
  UNIQUE (group_id, number)
);
CREATE INDEX idx_cycles_group ON cycles(group_id, archived);
CREATE TABLE plans (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id),
  cycle_number INTEGER NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  detail TEXT,
  stake_reward TEXT,
  stake_penalty TEXT,
  allow_self_unlock INTEGER DEFAULT 0,
  self_unlocked INTEGER DEFAULT 0,
  created_at TEXT
);
CREATE INDEX idx_plans_group ON plans(group_id, cycle_number);
CREATE TABLE checkins (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES groups(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  date TEXT NOT NULL,
  note TEXT,
  created_at TEXT,
  UNIQUE (group_id, user_id, date)
);
CREATE INDEX idx_checkins_group_date ON checkins(group_id, date);
CREATE TABLE shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT
);
CREATE INDEX idx_shipsite_events_occurred ON shipsite_events(occurred_at);
CREATE TABLE shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT
);
CREATE INDEX idx_shipsite_contact_created ON shipsite_contact_messages(created_at);
