// SQLite via Node's built-in node:sqlite (no native module to compile on Windows/Docker/Electron).
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dataDir = process.env.DATA_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
let db;

export function getDb() {
  if (db) return db;
  const file = process.env.DB_FILE || path.join(dataDir, 'gitarista.db');
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, provider TEXT NOT NULL, provider_id TEXT NOT NULL, name TEXT, avatar TEXT, created INTEGER NOT NULL, UNIQUE(provider, provider_id));
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS progress (user_id INTEGER NOT NULL, sheet_id TEXT NOT NULL, best INTEGER NOT NULL DEFAULT 0, stars INTEGER NOT NULL DEFAULT 0, acc REAL NOT NULL DEFAULT 0, plays INTEGER NOT NULL DEFAULT 0, last_at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id, sheet_id));
    CREATE TABLE IF NOT EXISTS ratings (user_id INTEGER NOT NULL, sheet_id TEXT NOT NULL, stars INTEGER NOT NULL, PRIMARY KEY(user_id, sheet_id));
    CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY, sheet_id TEXT NOT NULL, user_id INTEGER NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS scores (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, sheet_id TEXT NOT NULL, score INTEGER NOT NULL, acc REAL NOT NULL, stars INTEGER NOT NULL, combo INTEGER NOT NULL, speed REAL NOT NULL, perfect INTEGER NOT NULL, good INTEGER NOT NULL, bad INTEGER NOT NULL, missed INTEGER NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS reports (sheet_id TEXT NOT NULL, user_id INTEGER NOT NULL, reason TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, PRIMARY KEY(sheet_id, user_id));
    CREATE INDEX IF NOT EXISTS scores_sheet ON scores(sheet_id, score DESC);
    CREATE INDEX IF NOT EXISTS scores_user ON scores(user_id);
    CREATE INDEX IF NOT EXISTS comments_sheet ON comments(sheet_id, created);
  `);
  return db;
}

export function closeDb() { db?.close(); db = null; }
