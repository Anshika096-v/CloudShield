import { db, nextCounter } from './db.js';
import {
  detect,
  FAILED_LOGIN_THRESHOLD,
  FAILED_LOGIN_WINDOW_MINUTES,
} from './detection.js';

export const EVENT_TYPES = ['LOGIN', 'STORAGE', 'RESOURCE', 'IAM', 'EXPORT'];

const iso = (date) => new Date(date).toISOString();

const loginWindowStart = (event) =>
  iso(new Date(event.timestamp).getTime() - FAILED_LOGIN_WINDOW_MINUTES * 60 * 1000);

/** Fetch a single event row joined with the alerts it produced. */
function getEvent(id) {
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
  if (!event) return null;
  const alerts = db.prepare('SELECT * FROM alerts WHERE event_id = ? ORDER BY id').all(id);
  return { ...event, alerts: alerts.map(decorateAlert) };
}

export function decorateAlert(row) {
  let recommendation = [];
  try {
    recommendation = JSON.parse(row.recommendation);
  } catch {
    // Malformed JSON should not break the alert list; fall back to no playbook.
  }
  return { ...row, recommendation };
}

function knownLocationsFor(username) {
  return db
    .prepare('SELECT location FROM user_locations WHERE username = ?')
    .all(username)
    .map((row) => row.location);
}

function countFailedLogins(event) {
  return db
    .prepare(
      `SELECT COUNT(*) AS c FROM events
        WHERE event_type = 'LOGIN' AND status = 'FAILED'
          AND timestamp >= ? AND timestamp <= ?
          AND (username = ? OR ip = ?)`,
    )
    .get(loginWindowStart(event), event.timestamp, event.username, event.ip).c;
}

function hasActiveBruteForceAlert(event) {
  const row = db
    .prepare(
      `SELECT 1 AS hit FROM alerts a
         JOIN events e ON e.id = a.event_id
        WHERE a.rule_id = 'CS-R1' AND a.status = 'OPEN'
          AND e.ip = ? AND a.created_at >= ?
        LIMIT 1`,
    )
    .get(event.ip, loginWindowStart(event));
  return Boolean(row);
}

/**
 * Persist an alert produced by a detection finding. Duplicate findings for the
 * same (event, rule) pair are ignored thanks to a unique index.
 */
function createAlert(event, finding) {
  const alertNumber = nextCounter('alert');
  const alertId = `ALT-${String(alertNumber).padStart(4, '0')}`;
  try {
    db.prepare(
      `INSERT INTO alerts
        (alert_id, event_id, rule_id, rule_name, severity, title, description,
         recommendation, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)`,
    ).run(
      alertId,
      event.id,
      finding.ruleId,
      finding.ruleName,
      finding.severity,
      finding.title,
      finding.description,
      JSON.stringify(finding.recommendation),
      event.timestamp,
    );
  } catch (error) {
    if (!String(error.message).includes('UNIQUE')) throw error;
    return null;
  }
  const row = db.prepare('SELECT * FROM alerts WHERE alert_id = ?').get(alertId);
  return decorateAlert(row);
}

/**
 * Core pipeline: validate -> store event -> run detection -> store alerts.
 * Used by the seeder as well as every simulation.
 */
export function ingestEvent(input) {
  const timestamp = input.timestamp ? iso(input.timestamp) : iso(Date.now());
  const eventId = `EVT-${String(nextCounter('event')).padStart(4, '0')}`;

  const record = {
    event_id: eventId,
    timestamp,
    username: input.username,
    ip: input.ip,
    location: input.location,
    event_type: input.event_type,
    action: input.action,
    resource: input.resource,
    status: input.status,
    public_resource: input.public_resource ? 1 : 0,
    details: input.details || '',
    is_simulated: 1,
  };

  const info = db
    .prepare(
      `INSERT INTO events
        (event_id, timestamp, username, ip, location, event_type, action,
         resource, status, public_resource, details, is_simulated)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      record.event_id,
      record.timestamp,
      record.username,
      record.ip,
      record.location,
      record.event_type,
      record.action,
      record.resource,
      record.status,
      record.public_resource,
      record.details,
      record.is_simulated,
    );

  const event = { id: Number(info.lastInsertRowid), ...record };

  const context = {
    failedLoginsInWindow: countFailedLogins(event),
    activeBruteForceAlert: hasActiveBruteForceAlert(event),
    knownLocations: knownLocationsFor(event.username),
  };

  const findings = detect(event, context);
  const alerts = findings.map((finding) => createAlert(event, finding)).filter(Boolean);

  return { event: getEvent(event.id), alerts };
}

export function updateAlertStatus(alertId, status) {
  if (!['OPEN', 'RESOLVED'].includes(status)) {
    const error = new Error('status must be OPEN or RESOLVED');
    error.statusCode = 400;
    throw error;
  }
  const existing = db.prepare('SELECT id FROM alerts WHERE alert_id = ?').get(alertId);
  if (!existing) return null;
  db.prepare('UPDATE alerts SET status = ?, resolved_at = ? WHERE id = ?').run(
    status,
    status === 'RESOLVED' ? iso(Date.now()) : null,
    existing.id,
  );
  return decorateAlert(db.prepare('SELECT * FROM alerts WHERE id = ?').get(existing.id));
}

export function resetData() {
  db.exec('DELETE FROM alerts; DELETE FROM events; DELETE FROM counters; DELETE FROM users; DELETE FROM user_locations;');
}
