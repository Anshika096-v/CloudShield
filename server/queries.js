import { db } from './db.js';
import { decorateAlert } from './pipeline.js';
import { alertSeveritySummary } from './analytics.js';

const FLAGGED = 'EXISTS (SELECT 1 FROM alerts a WHERE a.event_id = e.id)';
const SEVERITY_RANK_ORDER = `CASE a.severity WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END`;

function attachAlerts(events) {
  if (!events.length) return events;
  const ids = events.map((event) => event.id);
  const placeholders = ids.map(() => '?').join(',');
  const alerts = db
    .prepare(`SELECT * FROM alerts WHERE event_id IN (${placeholders}) ORDER BY id`)
    .all(...ids);
  const grouped = new Map();
  for (const alert of alerts) {
    const list = grouped.get(alert.event_id) || [];
    list.push(decorateAlert(alert));
    grouped.set(alert.event_id, list);
  }
  return events.map((event) => ({ ...event, alerts: grouped.get(event.id) || [] }));
}

export function listEvents(params = {}) {
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(50, Math.max(5, Number(params.pageSize) || 12));
  const where = [];
  const args = [];

  if (params.search) {
    const like = `%${String(params.search).trim()}%`;
    where.push(
      `(e.event_id LIKE ? OR e.username LIKE ? OR e.ip LIKE ? OR e.location LIKE ?
        OR e.event_type LIKE ? OR e.action LIKE ? OR e.resource LIKE ?)`,
    );
    args.push(like, like, like, like, like, like, like);
  }
  if (params.type) {
    where.push('e.event_type = ?');
    args.push(params.type);
  }
  if (params.status) {
    where.push('e.status = ?');
    args.push(params.status);
  }
  if (params.signal === 'suspicious') where.push(FLAGGED);
  if (params.signal === 'clean') where.push(`NOT ${FLAGGED}`);
  if (params.severity) {
    where.push(
      `EXISTS (SELECT 1 FROM alerts a WHERE a.event_id = e.id AND a.severity = ?)`,
    );
    args.push(params.severity);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const total = db.prepare(`SELECT COUNT(*) AS c FROM events e ${clause}`).get(...args).c;

  const rows = db
    .prepare(
      `SELECT e.*,
              (SELECT COUNT(*) FROM alerts a WHERE a.event_id = e.id) AS alert_count
         FROM events e
         ${clause}
        ORDER BY e.timestamp DESC, e.id DESC
        LIMIT ? OFFSET ?`,
    )
    .all(...args, pageSize, (page - 1) * pageSize);

  return {
    items: attachAlerts(rows),
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export function listAlerts(params = {}) {
  const where = [];
  const args = [];

  if (params.severity) {
    where.push('a.severity = ?');
    args.push(params.severity);
  }
  if (params.status) {
    where.push('a.status = ?');
    args.push(params.status);
  }
  if (params.search) {
    const like = `%${String(params.search).trim()}%`;
    where.push(
      `(a.title LIKE ? OR a.description LIKE ? OR a.rule_name LIKE ? OR e.username LIKE ?
        OR e.ip LIKE ? OR a.alert_id LIKE ?)`,
    );
    args.push(like, like, like, like, like, like);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT a.*, e.username, e.ip, e.location, e.event_type, e.action, e.resource,
              e.event_id AS event_code
         FROM alerts a
         JOIN events e ON e.id = a.event_id
         ${clause}
        ORDER BY ${SEVERITY_RANK_ORDER}, a.created_at DESC, a.id DESC`,
    )
    .all(...args);

  // Summary cards show queue-wide totals, independent of the active filters.
  const severity = alertSeveritySummary();
  const summary = {
    HIGH: severity.HIGH.total,
    MEDIUM: severity.MEDIUM.total,
    LOW: severity.LOW.total,
    open: severity.HIGH.open + severity.MEDIUM.open + severity.LOW.open,
    resolved: severity.HIGH.resolved + severity.MEDIUM.resolved + severity.LOW.resolved,
  };

  return { items: rows.map(decorateAlert), summary };
}

export function ruleStats() {
  const rows = db
    .prepare(
      `SELECT rule_id, COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN status = 'OPEN' THEN 1 ELSE 0 END), 0) AS open,
              MAX(created_at) AS last_triggered
         FROM alerts GROUP BY rule_id`,
    )
    .all();
  return new Map(rows.map((row) => [row.rule_id, row]));
}

export function recentAlertsForRule(ruleId, limit = 3) {
  return db
    .prepare(
      `SELECT a.alert_id, a.status, e.username
         FROM alerts a
         JOIN events e ON e.id = a.event_id
        WHERE a.rule_id = ?
        ORDER BY a.created_at DESC, a.id DESC
        LIMIT ?`,
    )
    .all(ruleId, limit);
}
