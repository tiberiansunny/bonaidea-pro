-- «Майстер з нуля» — Telegram Mini App. Cloudflare D1 (SQLite).
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,            -- Telegram user id
  first_name TEXT, username TEXT, app_name TEXT,
  lang TEXT, is_premium INTEGER DEFAULT 0,
  platform TEXT, tg_version TEXT, app_version TEXT,
  start_param TEXT,                  -- перше джерело (first touch): ig_reelA, ref_123 …
  ref_by INTEGER,                    -- хто запросив
  first_seen INTEGER, last_seen INTEGER,
  sessions INTEGER DEFAULT 0,
  bot_started INTEGER DEFAULT 0, blocked INTEGER DEFAULT 0,
  reminders INTEGER DEFAULT 1, reminded_day TEXT,
  lb INTEGER DEFAULT 1
);
CREATE INDEX IF NOT EXISTS ix_users_first ON users(first_seen);
CREATE INDEX IF NOT EXISTS ix_users_last ON users(last_seen);

CREATE TABLE IF NOT EXISTS progress (
  user_id INTEGER PRIMARY KEY,
  state TEXT,                        -- повний стан гри (JSON) — пам’ять користувача на сервері
  xp INTEGER DEFAULT 0, level INTEGER DEFAULT 0, lessons INTEGER DEFAULT 0, tests INTEGER DEFAULT 0,
  streak INTEGER DEFAULT 0, best INTEGER DEFAULT 0, last_day TEXT, pro INTEGER DEFAULT 0,
  updated INTEGER
);
CREATE INDEX IF NOT EXISTS ix_progress_xp ON progress(xp);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, user_id INTEGER, started INTEGER,
  platform TEXT, tg_version TEXT, app_version TEXT, start_param TEXT, scheme TEXT, fs INTEGER, vw INTEGER, vh INTEGER
);
CREATE INDEX IF NOT EXISTS ix_sessions_started ON sessions(started);
CREATE INDEX IF NOT EXISTS ix_sessions_user ON sessions(user_id, started);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER, sid TEXT, name TEXT, unit TEXT, q TEXT, ok INTEGER, val REAL, props TEXT, ts INTEGER
);
CREATE INDEX IF NOT EXISTS ix_events_name_ts ON events(name, ts);
CREATE INDEX IF NOT EXISTS ix_events_user_ts ON events(user_id, ts);
CREATE INDEX IF NOT EXISTS ix_events_unit ON events(name, unit);
CREATE INDEX IF NOT EXISTS ix_events_q ON events(q);

CREATE TABLE IF NOT EXISTS stickers (name TEXT PRIMARY KEY, file_id TEXT);

CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
