import { PageHead, Card, Badge, SeverityBadge } from '../components/ui.jsx';
import Icon from '../components/Icons.jsx';

const FLOW = [
  { step: '1', title: 'Event source', text: 'Simulator or seeder produces an activity record (login, storage, resource, IAM, export).' },
  { step: '2', title: 'Normalise & store', text: 'The API validates the record, assigns an EVT- id and inserts it into SQLite.' },
  { step: '3', title: 'Detection', text: 'Five rules run against the event and a context window from recent history.' },
  { step: '4', title: 'Alert', text: 'Each match becomes an ALT- alert with severity, description and recommended actions.' },
  { step: '5', title: 'Presentation', text: 'Dashboard, event log, alert queue and reports re-query the API and refresh.' },
];

const STACK = [
  ['Frontend', 'React 18, React Router, Recharts, hand-written CSS design system'],
  ['Backend', 'Node.js 24 + Express REST API (port 4000)'],
  ['Database', 'SQLite via the built-in node:sqlite driver — a single file in data/'],
  ['Detection', 'Pure JavaScript rule module, no database dependency (server/detection.js)'],
  ['Hosting', 'Runs fully offline on a laptop; no paid cloud service or API key required'],
];

export default function About() {
  return (
    <div className="stack">
      <PageHead
        eyebrow="Project information"
        title="CloudShield — architecture & methodology"
        subtitle="Cloud Security Simulation and Threat Detection System, built as a B.Tech Computer Science project."
        actions={<Badge tone="neutral">Simulation only</Badge>}
      />

      <Card title="What this system is" className="about-lead">
        <p className="report-text">
          CloudShield is a <strong>teaching and demonstration platform</strong> for cloud security monitoring. It
          emulates the telemetry a cloud provider would emit — console sign-ins, storage operations, IAM changes and
          resource access — and runs a transparent, rule-based detection engine over that telemetry. Every record is
          generated locally and clearly marked as simulated. CloudShield is <strong>not connected to AWS, Azure,
          GCP or any other cloud account</strong>, it does not call external APIs, and it must not be presented as a
          production SIEM.
        </p>
      </Card>

      <Card title="System architecture" subtitle="Three-tier, single-machine deployment">
        <div className="arch">
          <div className="arch-tier">
            <span className="arch-label">Presentation</span>
            <div className="arch-nodes">
              <div className="arch-node">
                <Icon name="dashboard" size={16} />
                <strong>React SPA</strong>
                <small>Dashboard · events · alerts · simulation · reports</small>
              </div>
            </div>
          </div>
          <span className="arch-arrow">↓</span>
          <div className="arch-tier">
            <span className="arch-label">Application</span>
            <div className="arch-nodes">
              <div className="arch-node">
                <Icon name="cloud" size={16} />
                <strong>Express REST API</strong>
                <small>/api/stats · /api/events · /api/alerts · /api/simulations/run</small>
              </div>
              <div className="arch-node">
                <Icon name="shield" size={16} />
                <strong>Detection pipeline</strong>
                <small>Ingest → evaluate 5 rules → create alerts</small>
              </div>
            </div>
          </div>
          <span className="arch-arrow">↓</span>
          <div className="arch-tier">
            <span className="arch-label">Data</span>
            <div className="arch-nodes">
              <div className="arch-node">
                <Icon name="database" size={16} />
                <strong>SQLite</strong>
                <small>events · alerts · users · user_locations</small>
              </div>
            </div>
          </div>
        </div>

        <div className="flow">
          {FLOW.map((item) => (
            <div className="flow-step" key={item.step}>
              <span className="step-index">{item.step}</span>
              <div>
                <strong>{item.title}</strong>
                <p>{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Detection methodology" subtitle="Rule-based (signature) analysis with a sliding context window">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Rule</th>
                <th>Threat</th>
                <th>Condition</th>
                <th>Severity</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="mono">CS-R1</td>
                <td>Brute-force / credential guessing</td>
                <td>≥ 5 failed logins for the same username or IP in 10 minutes</td>
                <td><SeverityBadge severity="HIGH" /></td>
              </tr>
              <tr>
                <td className="mono">CS-R2</td>
                <td>Public cloud storage exposure</td>
                <td>Successful storage event with a public ACL / anonymous read</td>
                <td><SeverityBadge severity="HIGH" /></td>
              </tr>
              <tr>
                <td className="mono">CS-R3</td>
                <td>Unusual geographical login</td>
                <td>Successful login outside the account's baseline locations</td>
                <td><SeverityBadge severity="LOW" /></td>
              </tr>
              <tr>
                <td className="mono">CS-R4</td>
                <td>Root administrator access</td>
                <td>Root account signs in successfully</td>
                <td><SeverityBadge severity="HIGH" /></td>
              </tr>
              <tr>
                <td className="mono">CS-R5</td>
                <td>Unauthorised resource access</td>
                <td>Authorisation layer denies the request (status DENIED)</td>
                <td><SeverityBadge severity="MEDIUM" /></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="muted small">
          Detection is deliberately deterministic: identical input always produces identical findings, which makes the
          system easy to demonstrate and grade. Stateful context (failed-login counts, alert de-duplication, location
          baselines) is supplied by the caller so <span className="mono">server/detection.js</span> stays a pure,
          readable module. Alerts are de-duplicated per event and rule, and a single brute-force alert covers an
          entire attack window instead of one alert per attempt.
        </p>
      </Card>

      <section className="grid grid-2">
        <Card title="Technology stack">
          <ul className="stack-list">
            {STACK.map(([label, value]) => (
              <li key={label}>
                <strong>{label}</strong>
                <span className="muted">{value}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Data model">
          <ul className="stack-list">
            <li><strong>events</strong><span className="muted">event_id, timestamp, username, ip, location, event_type, action, resource, status, public_resource, details, is_simulated</span></li>
            <li><strong>alerts</strong><span className="muted">alert_id, event_id, rule_id, severity, title, description, recommendation (JSON), status, resolved_at</span></li>
            <li><strong>users</strong><span className="muted">username, display_name, role, home_location, is_privileged</span></li>
            <li><strong>user_locations</strong><span className="muted">approved sign-in locations used by the geography rule</span></li>
          </ul>
        </Card>
      </section>

      <Card title="Scope, ethics and limitations" subtitle="Read this before presenting the project">
        <div className="grid grid-2">
          <div>
            <h4 className="subhead">In scope</h4>
            <ul className="bullet-list">
              <li>Synthetic cloud audit events with realistic fields</li>
              <li>Deterministic rule-based detection with severity scoring</li>
              <li>Analyst workflow: triage, recommendations, resolve/reopen</li>
              <li>Reporting, CSV export and a reproducible demo dataset</li>
            </ul>
          </div>
          <div>
            <h4 className="subhead">Out of scope</h4>
            <ul className="bullet-list">
              <li>No real cloud provider integration, SDK or credentials</li>
              <li>No machine learning or behavioural baselining model</li>
              <li>No multi-user authentication or role-based access control</li>
              <li>No production hardening, encryption at rest or SIEM forwarding</li>
            </ul>
          </div>
        </div>
        <p className="muted small">
          Because detections are deterministic and the dataset is synthetic, CloudShield cannot produce false positives
          from real-world noise — a limitation worth stating honestly in the project report. A production system would
          add log normalisation, streaming ingestion, correlation across sources, threat intelligence enrichment and
          analyst feedback loops.
        </p>
      </Card>

      <Card title="Running the project">
        <div className="cmd-list">
          <div><span className="mono">npm install</span><span className="muted">Install frontend and backend dependencies</span></div>
          <div><span className="mono">npm run dev</span><span className="muted">API on :4000, dashboard on :3000</span></div>
          <div><span className="mono">npm run build &amp;&amp; npm start</span><span className="muted">Single-process production build served by Express</span></div>
        </div>
        <p className="muted small">
          The SQLite file is created automatically at <span className="mono">data/cloudshield.db</span> and seeded on
          first start. Use “Reset demo dataset” on the Reports page to restore the original data.
        </p>
      </Card>

      <p className="sim-note">
        <Icon name="info" size={13} /> CloudShield is an academic simulation. Do not use it to monitor or make claims
        about real infrastructure.
      </p>
    </div>
  );
}
