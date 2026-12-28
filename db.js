
const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const dbPath = path.resolve(process.env.DATABASE_PATH || './data/owns.sqlite');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  discord_id TEXT NOT NULL,
  discord_username TEXT NOT NULL,
  full_name TEXT NOT NULL,
  plan_name TEXT NOT NULL,
  duration_days INTEGER NOT NULL,
  quantity INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  receipt_path TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  license_key TEXT,
  download_url TEXT,
  youtube_url TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT,
  discord_message_id TEXT
);

CREATE TABLE IF NOT EXISTS product_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  product_name TEXT NOT NULL DEFAULT 'Rob Run',
  status TEXT NOT NULL DEFAULT 'online',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS product_updates (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at TEXT NOT NULL,
  discord_sent INTEGER NOT NULL DEFAULT 0
);
`);

// إضافة user_id للطلبات القديمة إذا لم يكن موجوداً
const columns = db.prepare('PRAGMA table_info(orders)').all();
const hasUserId = columns.some(column => column.name === 'user_id');

if (!hasUserId) {
  db.exec('ALTER TABLE orders ADD COLUMN user_id TEXT REFERENCES users(id)');
}

// إنشاء إعدادات المنتج الافتراضية دون استبدال الإعدادات الموجودة
db.prepare(`
  INSERT OR IGNORE INTO product_settings
  (id, product_name, status, updated_at)
  VALUES (1, 'Rob Run', 'online', ?)
`).run(new Date().toISOString());

// فهارس الطلبات
db.exec(`
CREATE INDEX IF NOT EXISTS idx_orders_user
ON orders(discord_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_user_id
ON orders(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_product_updates_created
ON product_updates(created_at DESC);
`);

module.exports = db;
