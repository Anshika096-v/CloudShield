import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbFile = process.env.CLOUDSHIELD_DB || path.join(dataDir, 'cloudshield.db');

export const db = new DatabaseSync(dbFile);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    username       TEXT PRIMARY KEY,
    display_name   TEXT NOT NULL,
    role           TEXT NOT NULL,
    home_location  TEXT NOT NULL,
    is_privileged  INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS user_locations (
    username TEXT NOT NULL,
    location TEXT NOT NULL,
    PRIMARY KEY (username, location)
  );

  CREATE TABLE IF NOT EXISTS events (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id        TEXT NOT NULL UNIQUE,
    timestamp       TEXT NOT NULL,
    username        TEXT NOT NULL,
    ip              TEXT NOT NULL,
    location        TEXT NOT NULL,
    event_type      TEXT NOT NULL,
    action          TEXT NOT NULL,
    resource        TEXT NOT NULL,
    status          TEXT NOT NULL,
    public_resource INTEGER NOT NULL DEFAULT 0,
    details         TEXT NOT NULL DEFAULT '',
    is_simulated    INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS alerts (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    alert_id       TEXT NOT NULL UNIQUE,
    event_id       INTEGER NOT NULL REFERENCES events(id),
    rule_id        TEXT NOT NULL,
    rule_name      TEXT NOT NULL,
    severity       TEXT NOT NULL,
    title          TEXT NOT NULL,
    description    TEXT NOT NULL,
    recommendation TEXT NOT NULL,
    status         TEXT NOT NULL DEFAULT 'OPEN',
    created_at     TEXT NOT NULL,
    resolved_at    TEXT
  );

  CREATE TABLE IF NOT EXISTS counters (
    name  TEXT PRIMARY KEY,
    value INTEGER NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_alerts_event_rule ON alerts(event_id, rule_id);
  CREATE INDEX IF NOT EXISTS idx_events_ts ON events(timestamp);
  CREATE INDEX IF NOT EXISTS idx_events_type ON events(event_type);
  CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts(status);
`);

/** Monotonic counter used to produce readable EVT-/ALT- identifiers. */
export function nextCounter(name) {
  db.prepare('INSERT INTO counters (name, value) VALUES (?, 0) ON CONFLICT(name) DO NOTHING').run(name);
  db.prepare('UPDATE counters SET value = value + 1 WHERE name = ?').run(name);
  return db.prepare('SELECT value FROM counters WHERE name = ?').get(name).value;
}

export function eventCount() {
  return db.prepare('SELECT COUNT(*) AS c FROM events').get().c;
}
