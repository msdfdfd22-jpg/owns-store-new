const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const dbPath = path.resolve(process.env.DATABASE_PATH || './data/owns.sqlite');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS orders (
 id TEXT PRIMARY KEY, discord_id TEXT NOT NULL, discord_username TEXT NOT NULL,
 full_name TEXT NOT NULL, plan_name TEXT NOT NULL, duration_days INTEGER NOT NULL,
 quantity INTEGER NOT NULL, amount INTEGER NOT NULL, receipt_path TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending', license_key TEXT, download_url TEXT, youtube_url TEXT,
 created_at TEXT NOT NULL, expires_at TEXT, discord_message_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(discord_id, created_at DESC);
`);
module.exports = db;
