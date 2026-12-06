import { db } from './db.js';
import { decorateAlert } from './pipeline.js';
import { RULES } from './detection.js';

const FLAGGED = 'EXISTS (SELECT 1 FROM alerts a WHERE a.event_id = e.id)';
const SEVERITY_RANK = `CASE a.severity WHEN 'HIGH' THEN 3 WHEN 'MEDIUM' THEN 2 WHEN 'LOW' THEN 1 ELSE 0 END`;

export function alertSeveritySummary() {
  const rows = db
    .prepare('SELECT severity, status, COUNT(*) AS c FROM alerts GROUP BY severity, status')
    .all();
  const summary = {
    HIGH: { total: 0, open: 0, resolved: 0 },
    MEDIUM: { total: 0, open: 0, resolved: 0 },
    LOW: { total: 0, open: 0, resolved: 0 },
  };
  for (const row of rows) {
    const bucket = summary[row.severity];
    if (!bucket) continue;
    bucket.total += row.c;
    if (row.status === 'OPEN') bucket.open += row.c;
    else bucket.resolved += row.c;
  }
  return summary;
}

function timeline(days = 7) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));

  const rows = db
    .prepare(
      `SELECT substr(timestamp, 1, 10) AS day,
              COUNT(*) AS total,
              SUM(CASE WHEN ${FLAGGED} THEN 1 ELSE 0 END) AS suspicious
         FROM events e
        WHERE timestamp >= ?
        GROUP BY day`,
    )
    .all(start.toISOString());

  const byDay = new Map(rows.map((row) => [row.day, row]));
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(start.getTime() + index * 86400000).toISOString().slice(0, 10);
    const row = byDay.get(date);
    return {
      date,
      total: row ? row.total : 0,
      suspicious: row ? row.suspicious || 0 : 0,
    };
  });
}

function recentAlerts(limit = 6) {
  return db
    .prepare('SELECT * FROM alerts ORDER BY created_at DESC, id DESC LIMIT ?')
    .all(limit)
    .map(decorateAlert);
}

export function buildStats() {
  const totals = db
    .prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN ${FLAGGED} THEN 1 ELSE 0 END), 0) AS suspicious
         FROM events e`,
    )
    .get();

  const alertTotals = db
    .prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN status = 'OPEN' THEN 1 ELSE 0 END), 0) AS open,
              COALESCE(SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END), 0) AS resolved,
              COALESCE(SUM(CASE WHEN severity = 'HIGH' AND status = 'OPEN' THEN 1 ELSE 0 END), 0) AS highOpen
         FROM alerts`,
    )
    .get();

  const eventTypes = db
    .prepare(
      `SELECT event_type AS type, COUNT(*) AS total
         FROM events
        GROUP BY event_type
        ORDER BY total DESC`,
    )
    .all();

  const rules = db
    .prepare(
      `SELECT rule_id, rule_name, severity,
              COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN status = 'OPEN' THEN 1 ELSE 0 END), 0) AS open
         FROM alerts
        GROUP BY rule_id
        ORDER BY total DESC`,
    )
    .all();

  const topIps = db
    .prepare(
      `SELECT e.ip,
              COUNT(DISTINCT e.id) AS events,
              COUNT(a.id) AS alerts,
              COUNT(DISTINCT e.location) AS locations
         FROM events e
         LEFT JOIN alerts a ON a.event_id = e.id
        GROUP BY e.ip
       HAVING alerts > 0
        ORDER BY alerts DESC, events DESC
        LIMIT 5`,
    )
    .all();

  const latest = db
    .prepare(
      `SELECT e.*, (SELECT COUNT(*) FROM alerts a WHERE a.event_id = e.id) AS alert_count
         FROM events e
        ORDER BY e.timestamp DESC, e.id DESC
        LIMIT 8`,
    )
    .all();

  return {
    totals: {
      events: totals.total,
      normal: totals.total - totals.suspicious,
      suspicious: totals.suspicious,
      alerts: alertTotals.total,
      openAlerts: alertTotals.open,
      resolvedAlerts: alertTotals.resolved,
      criticalOpen: alertTotals.highOpen,
    },
    severity: alertSeveritySummary(),
    eventTypes,
    rules,
    topIps,
    timeline: timeline(7),
    recentAlerts: recentAlerts(6),
    recentEvents: latest,
  };
}

export function buildReport() {
  const stats = buildStats();

  const history = db
    .prepare(
      `SELECT e.*,
              (SELECT COUNT(*) FROM alerts a WHERE a.event_id = e.id) AS alert_count,
              (SELECT MAX(${SEVERITY_RANK}) FROM alerts a WHERE a.event_id = e.id) AS severity_rank
         FROM events e
        ORDER BY e.timestamp DESC, e.id DESC
        LIMIT 60`,
    )
    .all();

  const ruleBreakdown = RULES.map((rule) => {
    const row = stats.rules.find((entry) => entry.rule_id === rule.id);
    return {
      id: rule.id,
      name: rule.name,
      severity: rule.severity,
      total: row ? row.total : 0,
      open: row ? row.open : 0,
    };
  });

  return {
    totals: stats.totals,
    severity: stats.severity,
    eventTypes: stats.eventTypes,
    topIps: stats.topIps,
    ruleBreakdown,
    history,
    period: {
      start: stats.timeline[0]?.date,
      end: stats.timeline[stats.timeline.length - 1]?.date,
    },
  };
}
