import { db } from './db.js';
import { decorateAlert } from './pipeline.js';
import { RULES } from './detection.js';

const FLAGGED = 'EXISTS (SELECT 1 FROM alerts a WHERE a.event_id = e.id)';
const SEVERITY_RANK = `CASE a.severity WHEN 'HIGH' THEN 3 WHEN 'MEDIUM' THEN 2 WHEN 'LOW' THEN 1 ELSE 0 END`;

export function alertSeveritySummary({ since } = {}) {
  const rows = since
    ? db
        .prepare(
          `SELECT a.severity, a.status, COUNT(*) AS c
             FROM alerts a
             JOIN events e ON e.id = a.event_id
            WHERE e.timestamp >= ?
            GROUP BY a.severity, a.status`,
        )
        .all(since)
    : db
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

const REPORT_DAYS = 7;

/** First instant (UTC midnight) of the reporting window, `days` days wide. */
function periodStart(days = REPORT_DAYS) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return start;
}

function timeline(days = REPORT_DAYS) {
  const start = periodStart(days);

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

/**
 * Security report, scoped to the same seven-day window that the report
 * displays. Every figure below (totals, severity, rule and IP breakdown,
 * event history and CSV export) is derived from that one window so the
 * headline count, the narrative and the history table always agree.
 * The dashboard keeps its own all-time view via buildStats().
 */
export function buildReport() {
  const series = timeline(REPORT_DAYS);
  const since = `${series[0].date}T00:00:00.000Z`;

  const totalsRow = db
    .prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN ${FLAGGED} THEN 1 ELSE 0 END), 0) AS suspicious
         FROM events e
        WHERE e.timestamp >= ?`,
    )
    .get(since);

  const alertTotals = db
    .prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN a.status = 'OPEN' THEN 1 ELSE 0 END), 0) AS open,
              COALESCE(SUM(CASE WHEN a.status = 'RESOLVED' THEN 1 ELSE 0 END), 0) AS resolved,
              COALESCE(SUM(CASE WHEN a.severity = 'HIGH' AND a.status = 'OPEN' THEN 1 ELSE 0 END), 0) AS highOpen
         FROM alerts a
         JOIN events e ON e.id = a.event_id
        WHERE e.timestamp >= ?`,
    )
    .get(since);

  const eventTypes = db
    .prepare(
      `SELECT event_type AS type, COUNT(*) AS total
         FROM events
        WHERE timestamp >= ?
        GROUP BY event_type
        ORDER BY total DESC`,
    )
    .all(since);

  const rules = db
    .prepare(
      `SELECT a.rule_id, a.rule_name, a.severity,
              COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN a.status = 'OPEN' THEN 1 ELSE 0 END), 0) AS open
         FROM alerts a
         JOIN events e ON e.id = a.event_id
        WHERE e.timestamp >= ?
        GROUP BY a.rule_id
        ORDER BY total DESC`,
    )
    .all(since);

  const topIps = db
    .prepare(
      `SELECT e.ip,
              COUNT(DISTINCT e.id) AS events,
              COUNT(a.id) AS alerts,
              COUNT(DISTINCT e.location) AS locations
         FROM events e
         LEFT JOIN alerts a ON a.event_id = e.id
        WHERE e.timestamp >= ?
        GROUP BY e.ip
       HAVING alerts > 0
        ORDER BY alerts DESC, events DESC
        LIMIT 5`,
    )
    .all(since);

  // No LIMIT: the history (and therefore the CSV export) carries every event
  // in the reporting window, so its length always equals totals.events.
  const history = db
    .prepare(
      `SELECT e.*,
              (SELECT COUNT(*) FROM alerts a WHERE a.event_id = e.id) AS alert_count,
              (SELECT MAX(${SEVERITY_RANK}) FROM alerts a WHERE a.event_id = e.id) AS severity_rank
         FROM events e
        WHERE e.timestamp >= ?
        ORDER BY e.timestamp DESC, e.id DESC`,
    )
    .all(since);

  const ruleBreakdown = RULES.map((rule) => {
    const row = rules.find((entry) => entry.rule_id === rule.id);
    return {
      id: rule.id,
      name: rule.name,
      severity: rule.severity,
      total: row ? row.total : 0,
      open: row ? row.open : 0,
    };
  });

  return {
    totals: {
      events: totalsRow.total,
      normal: totalsRow.total - totalsRow.suspicious,
      suspicious: totalsRow.suspicious,
      alerts: alertTotals.total,
      openAlerts: alertTotals.open,
      resolvedAlerts: alertTotals.resolved,
      criticalOpen: alertTotals.highOpen,
    },
    severity: alertSeveritySummary({ since }),
    eventTypes,
    topIps,
    ruleBreakdown,
    history,
    period: {
      start: series[0].date,
      end: series[series.length - 1].date,
      days: REPORT_DAYS,
      since,
    },
  };
}
