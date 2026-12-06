import { useState } from 'react';
import { api } from '../api.js';
import { useApi, useData } from '../store.jsx';
import {
  PageHead,
  Card,
  Badge,
  SeverityBadge,
  Loading,
  ErrorBox,
  Empty,
  SimulatedNote,
} from '../components/ui.jsx';
import Icon from '../components/Icons.jsx';
import { formatDateTime, relativeTime, SEVERITIES } from '../utils.js';

export default function Alerts() {
  const { refresh } = useData();
  const [severity, setSeverity] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);

  const { data, loading, error } = useApi(
    () => api.alerts({ severity, status, search: search.trim() }),
    [severity, status, search],
  );

  async function toggleStatus(alert) {
    const nextStatus = alert.status === 'OPEN' ? 'RESOLVED' : 'OPEN';
    setBusy(alert.alert_id);
    setNotice(null);
    try {
      await api.setAlertStatus(alert.alert_id, nextStatus);
      setNotice({
        tone: 'success',
        message: `${alert.alert_id} marked ${nextStatus.toLowerCase()}.`,
      });
      refresh();
    } catch (err) {
      setNotice({ tone: 'error', message: err.message });
    } finally {
      setBusy(null);
    }
  }

  const summary = data?.summary || { HIGH: 0, MEDIUM: 0, LOW: 0, open: 0, resolved: 0 };

  return (
    <div className="stack">
      <PageHead
        eyebrow="Response"
        title="Alert management"
        subtitle="Triage detections, read the recommended actions and close incidents once handled."
        actions={
          <button className="btn ghost sm" type="button" onClick={refresh}>
            <Icon name="refresh" size={14} /> Refresh
          </button>
        }
      />

      <section className="grid grid-4">
        <div className="mini-stat sev-high">
          <span>High</span>
          <strong>{summary.HIGH}</strong>
          <small>Data exposure, root use, brute force</small>
        </div>
        <div className="mini-stat sev-medium">
          <span>Medium</span>
          <strong>{summary.MEDIUM}</strong>
          <small>Denied / unauthorised requests</small>
        </div>
        <div className="mini-stat sev-low">
          <span>Low</span>
          <strong>{summary.LOW}</strong>
          <small>Location and behaviour anomalies</small>
        </div>
        <div className="mini-stat">
          <span>Queue</span>
          <strong>{summary.open}</strong>
          <small>{summary.resolved} resolved</small>
        </div>
      </section>

      <Card bodyClass="flush">
        <div className="toolbar">
          <label className="search-field">
            <Icon name="search" size={15} />
            <input
              className="input"
              placeholder="Search alert, rule, user or IP…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <select className="select" value={severity} onChange={(event) => setSeverity(event.target.value)}>
            <option value="">All severities</option>
            {SEVERITIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <select className="select" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Open &amp; resolved</option>
            <option value="OPEN">Open only</option>
            <option value="RESOLVED">Resolved only</option>
          </select>
        </div>

        {notice && (
          <div className={`inline-notice ${notice.tone}`}>
            {notice.message}
          </div>
        )}

        {loading && !data ? (
          <Loading label="Loading alerts…" />
        ) : error ? (
          <ErrorBox message={error} onRetry={refresh} />
        ) : data.items.length === 0 ? (
          <Empty title="No alerts match these filters" message="Try a different severity or clear the search." />
        ) : (
          <div className="alert-list">
            {data.items.map((alert) => (
              <article className={`alert-card sev-border-${alert.severity.toLowerCase()}`} key={alert.alert_id}>
                <div className="alert-top">
                  <SeverityBadge severity={alert.severity} />
                  <span className="mono small alert-rule">
                    {alert.rule_id} · {alert.rule_name}
                  </span>
                  <Badge tone={alert.status === 'OPEN' ? 'open' : 'resolved'}>{alert.status}</Badge>
                </div>

                <h3>{alert.title}</h3>
                <p className="alert-desc">{alert.description}</p>

                <div className="alert-meta">
                  <span><Icon name="clock" size={13} /> {formatDateTime(alert.created_at)} <span className="faint">({relativeTime(alert.created_at)})</span></span>
                  <span className="mono">{alert.event_code}</span>
                  <span>{alert.username} · <span className="mono">{alert.ip}</span> · {alert.location}</span>
                </div>

                <div className="rec-box">
                  <span className="label"><Icon name="shield" size={13} /> Recommended security actions</span>
                  <ul>
                    {alert.recommendation.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="alert-foot">
                  <span className="faint small">
                    {alert.resolved_at
                      ? `Resolved ${formatDateTime(alert.resolved_at)}`
                      : 'Awaiting analyst triage'}
                  </span>
                  <button
                    className={`btn sm ${alert.status === 'OPEN' ? 'primary' : 'ghost'}`}
                    onClick={() => toggleStatus(alert)}
                    disabled={busy === alert.alert_id}
                    type="button"
                  >
                    {busy === alert.alert_id
                      ? 'Saving…'
                      : alert.status === 'OPEN'
                        ? 'Mark resolved'
                        : 'Reopen alert'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </Card>

      <SimulatedNote />
    </div>
  );
}
