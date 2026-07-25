const Database = require('better-sqlite3');
const path = require('path');

const dbPath = process.env.DATA_DIR
  ? path.join(process.env.DATA_DIR, 'data.db')
  : path.join(__dirname, 'data.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS invites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    nickname TEXT DEFAULT '',
    first_name TEXT DEFAULT '',
    last_name TEXT DEFAULT '',
    status TEXT DEFAULT 'pending',
    api_tester_id TEXT DEFAULT '',
    error_message TEXT DEFAULT '',
    removal_reason TEXT DEFAULT '',
    removal_feedback TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )
`);

// Migrations for existing DBs
for (const sql of [
  `ALTER TABLE invites ADD COLUMN nickname TEXT DEFAULT ''`,
  `ALTER TABLE invites ADD COLUMN removal_reason TEXT DEFAULT ''`,
  `ALTER TABLE invites ADD COLUMN removal_feedback TEXT DEFAULT ''`,
]) {
  try { db.exec(sql); } catch (_) {}
}

// Initialize auto_approve from env if not already set in DB
const _autoApproveRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('auto_approve');
if (!_autoApproveRow) {
  db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').run(
    'auto_approve',
    process.env.AUTO_APPROVE === 'true' ? 'true' : 'false'
  );
}

const insertInvite = db.prepare(`INSERT INTO invites (email, nickname) VALUES (?, ?)`);

const upsertInvite = db.prepare(`
  INSERT INTO invites (email, nickname, status) VALUES (?, ?, 'pending')
  ON CONFLICT(email) DO UPDATE SET
    nickname = excluded.nickname,
    status = 'pending',
    api_tester_id = '',
    error_message = '',
    updated_at = CURRENT_TIMESTAMP
`);

const findByEmail = db.prepare(`SELECT * FROM invites WHERE email = ?`);

const getInviteById = db.prepare(`SELECT * FROM invites WHERE id = ?`);

const getAllInvites = db.prepare(`SELECT * FROM invites ORDER BY created_at DESC`);

const getInvitesByStatus = db.prepare(`SELECT * FROM invites WHERE status = ? ORDER BY created_at DESC`);

const updateStatus = db.prepare(`
  UPDATE invites SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
`);

const updateAfterApiCall = db.prepare(`
  UPDATE invites SET status = ?, api_tester_id = ?, error_message = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
`);

const updateRemoved = db.prepare(`
  UPDATE invites SET status = 'removed', removal_reason = ?, removal_feedback = ?,
    api_tester_id = '', updated_at = CURRENT_TIMESTAMP WHERE email = ?
`);

const insertRemoved = db.prepare(`
  INSERT INTO invites (email, status, removal_reason, removal_feedback) VALUES (?, 'removed', ?, ?)
`);

const getStats = db.prepare(`SELECT status, COUNT(*) as count FROM invites GROUP BY status`);

const deleteInvite = db.prepare(`DELETE FROM invites WHERE id = ?`);

const getSetting = db.prepare(`SELECT value FROM settings WHERE key = ?`);

const setSetting = db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`);

module.exports = {
  db,
  insertInvite,
  upsertInvite,
  findByEmail,
  getInviteById,
  getAllInvites,
  getInvitesByStatus,
  updateStatus,
  updateAfterApiCall,
  updateRemoved,
  insertRemoved,
  getStats,
  deleteInvite,
  getSetting,
  setSetting,
};
