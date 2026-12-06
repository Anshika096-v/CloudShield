import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { eventCount } from './db.js';
import { seedIfEmpty, seed } from './seed.js';
import { buildStats, buildReport } from './analytics.js';
import { listEvents, listAlerts, ruleStats, recentAlertsForRule } from './queries.js';
import { SCENARIOS, scenarioList, runScenario } from './simulations.js';
import { RULES, FAILED_LOGIN_THRESHOLD, FAILED_LOGIN_WINDOW_MINUTES } from './detection.js';
import { EVENT_TYPES, updateAlertStatus } from './pipeline.js';
import { runEncryptionLab } from './crypto-lab.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.API_PORT) || 4000;

seedIfEmpty();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

const wrap = (handler) => (req, res, next) => {
  try {
    handler(req, res, next);
  } catch (error) {
    next(error);
  }
};

const asyncWrap = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', mode: 'simulation', events: eventCount(), time: new Date().toISOString() });
});

app.get('/api/meta', (req, res) => {
  res.json({ eventTypes: EVENT_TYPES });
});

app.get('/api/stats', wrap((req, res) => {
  res.json(buildStats());
}));

app.get('/api/events', wrap((req, res) => {
  res.json(listEvents(req.query));
}));

app.get('/api/alerts', wrap((req, res) => {
  res.json(listAlerts(req.query));
}));

app.patch('/api/alerts/:alertId', wrap((req, res) => {
  const status = String(req.body?.status || '').toUpperCase();
  const alert = updateAlertStatus(req.params.alertId, status);
  if (!alert) return res.status(404).json({ error: 'Alert not found' });
  res.json(alert);
}));

app.get('/api/rules', wrap((req, res) => {
  const stats = ruleStats();
  res.json({
    rules: RULES.map((rule) => {
      const row = stats.get(rule.id);
      return {
        ...rule,
        triggers: row ? row.total : 0,
        openTriggers: row ? row.open : 0,
        lastTriggered: row ? row.last_triggered : null,
        recent: recentAlertsForRule(rule.id),
      };
    }),
    thresholds: {
      failedLogins: FAILED_LOGIN_THRESHOLD,
      windowMinutes: FAILED_LOGIN_WINDOW_MINUTES,
    },
  });
}));

app.get('/api/simulations', wrap((req, res) => {
  res.json({ scenarios: scenarioList() });
}));

app.post('/api/simulations/run', wrap((req, res) => {
  const key = req.body?.scenario;
  if (!key) return res.status(400).json({ error: 'A scenario key is required' });
  res.json(runScenario(key));
}));

// Encryption performance lab. Runs real AES-256-GCM work and never touches
// the security database, so it does not affect any existing metric.
app.post('/api/crypto-lab/run', asyncWrap(async (req, res) => {
  res.json(await runEncryptionLab());
}));

app.get('/api/reports', wrap((req, res) => {
  res.json(buildReport());
}));

app.post('/api/reset', wrap((req, res) => {
  const total = seed();
  res.json({ ok: true, events: total, message: 'Demo dataset regenerated from seed.' });
}));

app.use('/api', (req, res) => {
  res.status(404).json({ error: `Unknown API route: ${req.method} ${req.originalUrl}` });
});

// Serve the production build when it exists (npm run build && npm start).
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((error, req, res, next) => {
  console.error(`[api] ${req.method} ${req.url} failed:`, error.message);
  res.status(error.statusCode || 500).json({ error: error.message || 'Unexpected server error' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`CloudShield API listening on http://0.0.0.0:${PORT}`);
  console.log(`Simulation mode - ${eventCount()} synthetic events loaded.`);
  console.log(`Scenarios: ${SCENARIOS.map((s) => s.key).join(', ')}`);
});
