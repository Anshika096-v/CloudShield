import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApi, useData } from '../store.jsx';
import {
  PageHead,
  Card,
  StatCard,
  SeverityBadge,
  StatusBadge,
  Badge,
  Loading,
  ErrorBox,
  SimulatedNote,
} from '../components/ui.jsx';
import Icon from '../components/Icons.jsx';
import {
  formatNumber,
  formatDateTime,
  percent,
  severityFromRank,
  SEVERITIES,
} from '../utils.js';

const EVENT_PAGE_SIZE = 10;

function toCsv(rows) {
  return rows
    .map((row) => row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');
}

export default function Reports() {
  const { data, loading, error } = useApi(api.report);
  const { refresh } = useData();
  const [resetting, setResetting] = useState(false);
  const [notice, setNotice] = useState(null);
  const [page, setPage] = useState(1);

  // A new report payload (refresh, reset or simulation) starts at page 1.
  useEffect(() => {
    setPage(1);
  }, [data]);

  function exportCsv() {
    if (!data) return;
    const header = [
      'Event ID', 'Timestamp (UTC)', 'Username', 'Source IP', 'Location',
      'Event type', 'Action', 'Resource', 'Status', 'Alerts', 'Max severity',
    ];
    const rows = data.history.map((event) => [
      event.event_id,
      event.timestamp,
      event.username,
      event.ip,
      event.location,
      event.event_type,
      event.action,
      event.resource,
      event.status,
      event.alert_count,
      severityFromRank(event.severity_rank) || 'NONE',
    ]);
    const blob = new Blob([toCsv([header, ...rows])], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cloudshield-event-history-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setNotice({
      tone: 'success',
      message: `Exported ${rows.length} events from ${data.period.start} to ${data.period.end}.`,
    });
  }

  async function resetDataset() {
    const confirmed = window.confirm(
      'Regenerate the demo dataset? This removes every simulated event and alert, including ones you resolved, and reloads the original seed.',
    );
    if (!confirmed) return;
    setResetting(true);
    try {
      const response = await api.reset();
      setNotice({ tone: 'success', message: response.message });
      refresh();
    } catch (err) {
      setNotice({ tone: 'error', message: err.message });
    } finally {
      setResetting(false);
    }
  }

  if (loading && !data) return <Loading label="Building security report…" />;
  if (error) return <ErrorBox message={error} onRetry={refresh} />;
  if (!data) return null;

  const { totals, severity, ruleBreakdown, eventTypes, topIps, history } = data;
  const maxType = Math.max(1, ...eventTypes.map((item) => item.total));
  const resolutionRate = percent(totals.resolvedAlerts, totals.alerts);

  // Client-side pagination only: the API still returns every event in the
  // reporting period, so the totals above and the CSV export stay independent
  // of which page is displayed.
  const pageCount = Math.max(1, Math.ceil(history.length / EVENT_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageStart = (currentPage - 1) * EVENT_PAGE_SIZE;
  const pageRows = history.slice(pageStart, pageStart + EVENT_PAGE_SIZE);
  const pageEnd = Math.min(pageStart + EVENT_PAGE_SIZE, history.length);

  return (
    <div className="stack">
      <PageHead
        eyebrow="Reporting"
        title="Security reports"
        subtitle={`Summary of simulated activity from ${data.period.start} to ${data.period.end}.`}
        actions={
          <div className="report-actions">
            <button className="btn ghost sm" type="button" onClick={exportCsv}>
              <Icon name="download" size={14} /> Export CSV
            </button>
            <button className="btn ghost sm" type="button" onClick={() => window.print()}>
              <Icon name="print" size={14} /> Print
            </button>
          </div>
        }
      />

      {notice && <div className={`inline-notice ${notice.tone}`}>{notice.message}</div>}

      <section className="grid grid-4">
        <StatCard label="Events analysed" value={formatNumber(totals.events)} hint="7 day window" tone="blue" icon="events" />
        <StatCard label="Flagged activity" value={formatNumber(totals.suspicious)} hint={`${percent(totals.suspicious, totals.events)} of all events`} tone="amber" icon="alert" />
        <StatCard label="Alerts generated" value={formatNumber(totals.alerts)} hint={`${totals.openAlerts} open · ${totals.resolvedAlerts} resolved`} tone="red" icon="bell" />
        <StatCard label="Resolution rate" value={resolutionRate} hint="Alerts closed by the analyst" tone="green" icon="shield" />
      </section>

      <Card title="Security summary" subtitle="Narrative overview for the report appendix" className="summary-card">
        <p className="report-text">
          CloudShield analysed <strong>{formatNumber(totals.events)}</strong> simulated cloud events between{' '}
          <strong>{data.period.start}</strong> and <strong>{data.period.end}</strong>. Of these,{' '}
          <strong>{formatNumber(totals.suspicious)}</strong> ({percent(totals.suspicious, totals.events)}) triggered at
          least one detection rule and produced <strong>{formatNumber(totals.alerts)}</strong> alerts.
          {' '}
          <strong>{severity.HIGH.total}</strong> alerts were rated HIGH, <strong>{severity.MEDIUM.total}</strong> MEDIUM
          and <strong>{severity.LOW.total}</strong> LOW. The analyst team has resolved{' '}
          <strong>{totals.resolvedAlerts}</strong> alert(s) and <strong>{totals.openAlerts}</strong> remain open for
          triage. The most frequently triggered rule is{' '}
          <strong>{ruleBreakdown.slice().sort((a, b) => b.total - a.total)[0]?.name || 'n/a'}</strong>.
          {' '}
          No real cloud account was monitored during this exercise; every record is synthetic.
        </p>
      </Card>

      <section className="grid grid-2">
        <Card title="Threat distribution" subtitle="Matches per detection rule">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Rule</th>
                  <th>Severity</th>
                  <th>Matches</th>
                  <th>Open</th>
                  <th>Share</th>
                </tr>
              </thead>
              <tbody>
                {ruleBreakdown.map((rule) => (
                  <tr key={rule.id}>
                    <td>
                      <div className="cell-stack">
                        <span className="mono small">{rule.id}</span>
                        <span>{rule.name}</span>
                      </div>
                    </td>
                    <td><SeverityBadge severity={rule.severity} small /></td>
                    <td className="mono">{rule.total}</td>
                    <td className="mono">{rule.open}</td>
                    <td>
                      <div className="share-cell">
                        <span className="bar">
                          <span
                            className={`bar-fill sev-${rule.severity.toLowerCase()}`}
                            style={{ width: `${percent(rule.total, Math.max(1, totals.alerts)).replace('%', '')}%` }}
                          />
                        </span>
                        <span className="small faint">{percent(rule.total, totals.alerts)}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Severity & status" subtitle="Alert queue health">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Total</th>
                  <th>Open</th>
                  <th>Resolved</th>
                </tr>
              </thead>
              <tbody>
                {SEVERITIES.map((level) => (
                  <tr key={level}>
                    <td><SeverityBadge severity={level} /></td>
                    <td className="mono">{severity[level].total}</td>
                    <td className="mono">{severity[level].open}</td>
                    <td className="mono">{severity[level].resolved}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h4 className="subhead">Event types</h4>
          <ul className="type-bars">
            {eventTypes.map((item) => (
              <li key={item.type}>
                <span className="type-name">{item.type}</span>
                <span className="bar">
                  <span className="bar-fill bar-blue" style={{ width: `${(item.total / maxType) * 100}%` }} />
                </span>
                <span className="mono small">{item.total}</span>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <section className="grid grid-3">
        <Card title="Top risky source IPs" subtitle="Addresses that produced alerts" bodyClass="flush" className="span-2">
          {topIps.length === 0 ? (
            <p className="muted pad">No source IP has generated an alert yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Source IP</th>
                    <th>Events</th>
                    <th>Alerts</th>
                    <th>Locations</th>
                  </tr>
                </thead>
                <tbody>
                  {topIps.map((ip) => (
                    <tr key={ip.ip}>
                      <td className="mono">{ip.ip}</td>
                      <td className="mono">{ip.events}</td>
                      <td><Badge tone="high">{ip.alerts}</Badge></td>
                      <td className="mono">{ip.locations}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Demo dataset" subtitle="Reset the simulation data">
          <p className="muted small">
            Regenerates the original seed: five identities, seven days of activity and a triaged alert queue.
            Useful before a demonstration or viva.
          </p>
          <button className="btn danger" type="button" onClick={resetDataset} disabled={resetting}>
            {resetting ? 'Regenerating…' : 'Reset demo dataset'}
          </button>
        </Card>
      </section>

      <Card
        title="Event history"
        subtitle={`All ${history.length} events in the reporting period (${data.period.start} to ${data.period.end}) with their detection outcome`}
        bodyClass="flush"
      >
        <div className="table-wrap scroll-y">
          <table className="data">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Event</th>
                <th>User</th>
                <th>IP</th>
                <th>Type</th>
                <th>Status</th>
                <th>Detection</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted small">
                    No events were recorded in this reporting period.
                  </td>
                </tr>
              )}
              {pageRows.map((event) => {
                const level = severityFromRank(event.severity_rank);
                return (
                  <tr key={event.id}>
                    <td className="mono small nowrap">{formatDateTime(event.timestamp)}</td>
                    <td className="mono small">{event.event_id}</td>
                    <td>{event.username}</td>
                    <td className="mono small">{event.ip}</td>
                    <td>{event.event_type}</td>
                    <td><StatusBadge status={event.status} /></td>
                    <td>
                      {level ? (
                        <div className="cell-stack">
                          <SeverityBadge severity={level} small />
                          <span className="small faint">{event.alert_count} alert(s)</span>
                        </div>
                      ) : (
                        <Badge tone="clean">clean</Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="table-foot">
          <span className="muted small">
            {history.length === 0
              ? 'No events in the reporting period'
              : `Showing ${pageStart + 1}\u2013${pageEnd} of ${history.length} events in the reporting period`}
          </span>
          <div className="pager">
            <button
              className="btn ghost sm"
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage(Math.max(1, currentPage - 1))}
            >
              Previous
            </button>
            <span className="mono small">
              {currentPage} / {pageCount}
            </span>
            <button
              className="btn ghost sm"
              type="button"
              disabled={currentPage >= pageCount}
              onClick={() => setPage(Math.min(pageCount, currentPage + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </Card>

      <SimulatedNote />
    </div>
  );
}
