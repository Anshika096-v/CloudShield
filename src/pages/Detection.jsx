import { api } from '../api.js';
import { useApi, useData } from '../store.jsx';
import {
  PageHead,
  Card,
  SeverityBadge,
  Badge,
  Loading,
  ErrorBox,
  SimulatedNote,
} from '../components/ui.jsx';
import Icon from '../components/Icons.jsx';
import { formatDateTime } from '../utils.js';

export default function Detection() {
  const { data, loading, error } = useApi(api.rules);
  const { refresh } = useData();

  return (
    <div className="stack">
      <PageHead
        eyebrow="Detection"
        title="Rule-based threat detection engine"
        subtitle="Each event is evaluated against five deterministic rules. A rule match becomes an alert with a severity and an investigation playbook."
        actions={
          <button className="btn ghost sm" onClick={refresh} type="button">
            <Icon name="refresh" size={14} /> Refresh detections
          </button>
        }
      />

      <section className="grid grid-3">
        <div className="pipeline-card">
          <span className="step-index">01</span>
          <h3>Collect</h3>
          <p>Cloud activity is written to the event store as a normalised audit record.</p>
        </div>
        <div className="pipeline-card">
          <span className="step-index">02</span>
          <h3>Evaluate</h3>
          <p>Every rule runs against the event plus a small context window from recent history.</p>
        </div>
        <div className="pipeline-card">
          <span className="step-index">03</span>
          <h3>Escalate</h3>
          <p>A match creates a LOW, MEDIUM or HIGH alert that feeds the dashboard and reports.</p>
        </div>
      </section>

      {loading && !data ? (
        <Loading label="Loading detection rules…" />
      ) : error ? (
        <ErrorBox message={error} onRetry={refresh} />
      ) : (
        <>
          <div className="grid grid-1">
            {data.rules.map((rule) => (
              <article className="rule-card" key={rule.id}>
                <div className="rule-head">
                  <div className="rule-id">
                    <span className="mono">{rule.id}</span>
                    <Badge tone="neutral">{rule.category}</Badge>
                  </div>
                  <div className="rule-title-row">
                    <h3>{rule.name}</h3>
                    <SeverityBadge severity={rule.severity} />
                  </div>
                  <p className="rule-summary">{rule.summary}</p>
                </div>

                <div className="rule-body">
                  <div className="rule-condition">
                    <span className="label">Trigger condition</span>
                    <p className="mono">{rule.condition}</p>
                  </div>
                  <div className="rule-recs">
                    <span className="label">Recommended response</span>
                    <ul>
                      {rule.recommendation.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="rule-stats">
                  <div>
                    <strong>{rule.triggers}</strong>
                    <span>total matches</span>
                  </div>
                  <div>
                    <strong>{rule.openTriggers}</strong>
                    <span>open alerts</span>
                  </div>
                  <div className="rule-last">
                    <span className="label">Last triggered</span>
                    <span className="mono small">
                      {rule.lastTriggered ? formatDateTime(rule.lastTriggered) : 'Never'}
                    </span>
                  </div>
                  {rule.recent.length > 0 && (
                    <div className="rule-recent">
                      <span className="label">Recent matches</span>
                      <div className="chip-row">
                        {rule.recent.map((sample) => (
                          <span className="chip" key={sample.alert_id}>
                            {sample.alert_id} · {sample.username}
                            {sample.status === 'RESOLVED' && ' · resolved'}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>

          <Card title="Severity policy" subtitle="How CloudShield converts a rule match into a triage priority">
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Severity</th>
                    <th>Meaning</th>
                    <th>Expected response time</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><SeverityBadge severity="HIGH" /></td>
                    <td>Credential attack, public data exposure or root account use. Assume compromise until proven otherwise.</td>
                    <td>Immediate — within 15 minutes</td>
                  </tr>
                  <tr>
                    <td><SeverityBadge severity="MEDIUM" /></td>
                    <td>A blocked attempt that signals probing or a broken permission boundary.</td>
                    <td>Same business day</td>
                  </tr>
                  <tr>
                    <td><SeverityBadge severity="LOW" /></td>
                    <td>Behavioural anomaly (e.g. new login location) that needs verification.</td>
                    <td>Within 24 hours</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="How context is used" subtitle="Detection is not purely stateless">
            <div className="grid grid-2">
              <div>
                <h4 className="subhead">Sliding window aggregation</h4>
                <p className="muted">
                  The brute-force rule counts failed logins per username or source IP across the previous
                  {' '}{data.thresholds.windowMinutes} minutes. It fires once per attack window so a sustained
                  attack does not flood the queue when it reaches {data.thresholds.failedLogins} attempts.
                </p>
              </div>
              <div>
                <h4 className="subhead">Account baselines</h4>
                <p className="muted">
                  Each demo identity has approved sign-in locations stored in the <span className="mono">user_locations</span>{' '}
                  table. A successful login outside that baseline is flagged as a geographical anomaly.
                </p>
              </div>
            </div>
          </Card>
        </>
      )}

      <SimulatedNote />
    </div>
  );
}
