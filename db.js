const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'iqac-one.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS colleges (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, city TEXT, kind TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, college_id INTEGER NOT NULL REFERENCES colleges(id),
  name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, pass_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'iqac', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS faculty (
  id INTEGER PRIMARY KEY, college_id INTEGER NOT NULL REFERENCES colleges(id),
  name TEXT NOT NULL, phone TEXT NOT NULL UNIQUE, dept TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS evidence (
  id INTEGER PRIMARY KEY, college_id INTEGER NOT NULL REFERENCES colleges(id),
  item_key TEXT, attribute_no INTEGER, title TEXT NOT NULL,
  original_name TEXT, stored_name TEXT, mime TEXT,
  source TEXT NOT NULL DEFAULT 'upload', submitted_by TEXT,
  ai_tagged INTEGER NOT NULL DEFAULT 0, ai_note TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY, college TEXT, name TEXT, phone TEXT, email TEXT,
  answers TEXT, score INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS ev_college ON evidence(college_id, status);
CREATE TABLE IF NOT EXISTS nba_courses (
  id INTEGER PRIMARY KEY, college_id INTEGER NOT NULL REFERENCES colleges(id),
  programme TEXT NOT NULL, code TEXT NOT NULL, name TEXT NOT NULL, year TEXT,
  co_count INTEGER NOT NULL, mapping TEXT NOT NULL DEFAULT '{}', marks TEXT, result TEXT,
  target_pct REAL NOT NULL DEFAULT 60, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS nirf_data (
  college_id INTEGER NOT NULL REFERENCES colleges(id), year TEXT NOT NULL, data TEXT NOT NULL,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (college_id, year));
`);
// v0.2: evidence can belong to any framework (NAAC, NBA, NIRF, ISO)
if (!db.prepare('PRAGMA table_info(evidence)').all().some(c => c.name === 'framework')) {
  db.exec("ALTER TABLE evidence ADD COLUMN framework TEXT; UPDATE evidence SET framework = 'naac' WHERE item_key IS NOT NULL;");
}

module.exports = { db, DATA_DIR, UPLOAD_DIR };

// v0.4: department on each evidence row (for the principal overview); backfill from "Name (Dept)"
if (!db.prepare('PRAGMA table_info(evidence)').all().some(c => c.name === 'dept')) {
  db.exec('ALTER TABLE evidence ADD COLUMN dept TEXT');
  db.exec(`UPDATE evidence SET dept = trim(substr(submitted_by, instr(submitted_by, '(') + 1, length(submitted_by) - instr(submitted_by, '(') - 1))
    WHERE source = 'whatsapp' AND submitted_by LIKE '%(%)' AND submitted_by NOT LIKE '%(faculty)'`);
}
