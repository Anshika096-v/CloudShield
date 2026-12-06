import { useState } from 'react';
import { api } from '../api.js';
import { useApi, useData } from '../store.jsx';
import {
  PageHead,
  SeverityBadge,
  StatusBadge,
  Badge,
  Loading,
  ErrorBox,
  SimulatedNote,
} from '../components/ui.jsx';
import Icon from '../components/Icons.jsx';
import { formatDateTime, relativeTime, prettyType } from '../utils.js';

export default function Simulation() {
  const { data, loading, error } = useApi(api.simulations, []);
  const { refresh } = useData();
  const [running, setRunning] = useState(null);
  const [result, setResult] = useState(null);
  const [runError, setRunError] = useState(null);

  async function run(key) {
    setRunning(key);
    setRunError(null);
    try {
      const response = await api.runSimulation(key);
      setResult({ ...response, ranAt: new Date().toISOString() });
      refresh();
    } catch (err) {
      setRunError(err.message);
    } finally {
      setRunning(null);
    }
  }

  const scenarios = data?.scenarios || [];

  return (
    <div className="stack">
      <PageHead
        eyebrow="Laboratory"
        title="Simulation centre"
        subtitle="Inject synthetic cloud activity and watch the rules, alerts and dashboard update in real time."
        actions={
          <span className="sim-chip">
            <span className="dot-live" /> SAFE SANDBOX
          </span>
        }
      />

      <section className="sim-flow">
        <div><span className="step-index">1</span><p>Generate synthetic event</p></div>
        <span className="sim-arrow">→</span>
        <div><span className="step-index">2</span><p>Run five detection rules</p></div>
        <span className="sim-arrow">→</span>
        <div><span className="step-index">3</span><p>Create alerts + update metrics</p></div>
      </section>

      {loading && !data ? (
        <Loading label="Loading scenarios…" />
      ) : error ? (
        <ErrorBox message={error} onRetry={refresh} />
      ) : (
        <section className="sim-grid">
          {scenarios.map((scenario) => (
            <article className={`sim-card accent-${scenario.accent}`} key={scenario.key}>
              <div className="sim-card-head">
                <span className="sim-tag">{scenario.tag}</span>
                <h3>{scenario.name}</h3>
              </div>
              <p className="sim-desc">{scenario.description}</p>
              <p className="sim-expected">
                <Icon name="shield" size={13} />
                <span>{scenario.expected}</span>
              </p>
              <button
                className="btn primary sim-run"
                type="button"
                onClick={() => run(scenario.key)}
                disabled={running !== null}
              >
                {running === scenario.key ? (
                  <>
                    <span className="spinner small" /> Running…
                  </>
                ) : (
                  <>
                    <Icon name="bolt" size={15} /> Run simulation
                  </>
                )}
              </button>
            </article>
          ))}
        </section>
      )}

      {runError && <ErrorBox message={runError} />}

      {!result ? (
        <div className="card empty-result">
          <Icon name="flask" size={26} />
          <h3>No simulation has been run in this session</h3>
          <p className="muted">
            Pick a scenario above. Generated events pass through the same pipeline as the seeded dataset, so the
            dashboard counters and alert queue update immediately.
          </p>
        </div>
      ) : (
        <section className="card result-card">
          <header className="result-head">
            <div>
              <span className="eyebrow">Last simulation</span>
              <h2>{result.scenario.name}</h2>
              <p className="muted small">
                Executed {formatDateTime(result.ranAt)} · {relativeTime(result.ranAt)}
              </p>
            </div>
            <Badge tone={result.summary.alertsRaised ? 'high' : 'resolved'}>
              {result.summary.alertsRaised
                ? `${result.summary.alertsRaised} alert${result.summary.alertsRaised === 1 ? '' : 's'} raised`
                : 'no alert raised'}
            </Badge>
          </header>

          <div className="result-stats">
            <div>
              <strong>{result.summary.eventsCreated}</strong>
              <span>event(s) created</span>
            </div>
            <div>
              <strong>{result.summary.alertsRaised}</strong>
              <span>alert(s) raised</span>
            </div>
            <div>
              <strong>
                {result.summary.highestSeverity ? (
                  <SeverityBadge severity={result.summary.highestSeverity} />
                ) : (
                  '—'
                )}
              </strong>
              <span>highest severity</span>
            </div>
          </div>

          {result.summary.rulesTriggered.length > 0 && (
            <div className="result-rules">
              <span className="label">Rules triggered</span>
              <div className="chip-row">
                {result.summary.rulesTriggered.map((rule) => (
                  <span className="chip chip-strong" key={rule}>{rule}</span>
                ))}
              </div>
            </div>
          )}

          {result.alerts.length > 0 && (
            <div className="result-block">
              <h4>Alerts created</h4>
              <ul className="result-alerts">
                {result.alerts.map((alert) => (
                  <li key={alert.alert_id} className={`sev-border-${alert.severity.toLowerCase()}`}>
                    <div className="result-alert-head">
                      <SeverityBadge severity={alert.severity} />
                      <span className="mono small">{alert.alert_id}</span>
                      <span className="mono small faint">{alert.rule_id}</span>
                      <Badge tone="open">{alert.status}</Badge>
                    </div>
                    <p className="result-alert-title">{alert.title}</p>
                    <p className="muted small">{alert.description}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="result-block">
            <h4>Events generated</h4>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Event</th>
                    <th>Identity</th>
                    <th>Action</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {result.events.map((event) => (
                    <tr key={event.event_id}>
                      <td className="mono small nowrap">{formatDateTime(event.timestamp)}</td>
                      <td>
                        <div className="cell-stack">
                          <span className="mono small">{event.event_id}</span>
                          <span className="small faint">{prettyType(event.event_type)}</span>
                        </div>
                      </td>
                      <td>
                        <div className="cell-stack">
                          <span>{event.username}</span>
                          <span className="mono small faint">{event.ip}</span>
                        </div>
                      </td>
                      <td>
                        <div className="cell-stack">
                          <span>{event.action}</span>
                          <span className="mono small faint">{event.resource}</span>
                        </div>
                      </td>
                      <td><StatusBadge status={event.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="result-note">
            <Icon name="info" size={13} /> {result.scenario.expected}
          </p>
        </section>
      )}

      <SimulatedNote />
    </div>
  );
}
