import { Fragment, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApi, useData } from '../store.jsx';
import {
  PageHead,
  Card,
  Badge,
  SeverityBadge,
  StatusBadge,
  TypePill,
  Loading,
  ErrorBox,
  Empty,
  SimulatedNote,
} from '../components/ui.jsx';
import Icon from '../components/Icons.jsx';
import { formatDateTime, prettyType, relativeTime, SEVERITIES } from '../utils.js';

const PAGE_SIZE = 10;

export default function Events() {
  const { refresh } = useData();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [signal, setSignal] = useState('');
  const [severity, setSeverity] = useState('');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debounced, type, status, signal, severity]);

  const { data, loading, error } = useApi(
    () => api.events({ search: debounced, type, status, signal, severity, page, pageSize: PAGE_SIZE }),
    [debounced, type, status, signal, severity, page],
  );

  const meta = useApi(() => api.meta(), []);
  const filtersActive = Boolean(search || type || status || signal || severity);

  const rows = data?.items || [];

  function clearFilters() {
    setSearch('');
    setType('');
    setStatus('');
    setSignal('');
    setSeverity('');
  }

  return (
    <div className="stack">
      <PageHead
        eyebrow="Monitoring"
        title="Security event log"
        subtitle="Every simulated cloud action, normalised into a searchable audit trail."
        actions={
          <button className="btn ghost sm" type="button" onClick={refresh}>
            <Icon name="refresh" size={14} /> Refresh
          </button>
        }
      />

      <Card bodyClass="flush">
        <div className="toolbar">
          <label className="search-field">
            <Icon name="search" size={15} />
            <input
              className="input"
              placeholder="Search user, IP, resource, action or event ID…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <select className="select" value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">All event types</option>
            {(meta.data?.eventTypes || []).map((item) => (
              <option key={item} value={item}>
                {prettyType(item)}
              </option>
            ))}
          </select>

          <select className="select" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            <option value="SUCCESS">Success</option>
            <option value="FAILED">Failed</option>
            <option value="DENIED">Denied</option>
          </select>

          <select className="select" value={severity} onChange={(event) => setSeverity(event.target.value)}>
            <option value="">Any severity</option>
            {SEVERITIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select className="select" value={signal} onChange={(event) => setSignal(event.target.value)}>
            <option value="">All events</option>
            <option value="suspicious">Flagged only</option>
            <option value="clean">Unflagged only</option>
          </select>

          {filtersActive && (
            <button className="btn ghost sm" type="button" onClick={clearFilters}>
              Clear
            </button>
          )}
        </div>

        {loading && !data ? (
          <Loading label="Loading event log…" />
        ) : error ? (
          <ErrorBox message={error} onRetry={refresh} />
        ) : rows.length === 0 ? (
          <Empty
            title="No events match these filters"
            message="Try clearing the search or choosing a different event type."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data clickable">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Event ID</th>
                    <th>Identity</th>
                    <th>Action &amp; resource</th>
                    <th>Status</th>
                    <th>Detection</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((event) => {
                    const open = expanded === event.id;
                    const rank = { HIGH: 0, MEDIUM: 1, LOW: 2 };
                    const worst = event.alerts
                      .map((alert) => alert.severity)
                      .sort((a, b) => rank[a] - rank[b])[0];
                    return (
                      <Fragment key={event.id}>
                        <tr
                          className={open ? 'row-open' : ''}
                          onClick={() => setExpanded(open ? null : event.id)}
                        >
                          <td className="nowrap">
                            <div className="cell-stack">
                              <span>{formatDateTime(event.timestamp)}</span>
                              <span className="faint small">{relativeTime(event.timestamp)}</span>
                            </div>
                          </td>
                          <td>
                            <div className="cell-stack">
                              <span className="mono small">{event.event_id}</span>
                              <TypePill type={event.event_type} />
                            </div>
                          </td>
                          <td>
                            <div className="cell-stack">
                              <span>{event.username}</span>
                              <span className="mono small faint">{event.ip}</span>
                              <span className="small faint">{event.location}</span>
                            </div>
                          </td>
                          <td>
                            <div className="cell-stack">
                              <span>{event.action}</span>
                              <span className="mono small faint">{event.resource}</span>
                            </div>
                          </td>
                          <td>
                            <StatusBadge status={event.status} />
                          </td>
                          <td>
                            {event.alerts.length === 0 ? (
                              <Badge tone="clean">clean</Badge>
                            ) : (
                              <div className="cell-stack">
                                <SeverityBadge severity={worst} />
                                <span className="small faint">{event.alerts.length} alert(s)</span>
                              </div>
                            )}
                          </td>
                        </tr>
                        {open && (
                          <tr className="detail-row">
                            <td colSpan={6}>
                              <div className="detail-grid">
                                <div>
                                  <h4>Event details</h4>
                                  <dl className="detail-list">
                                    <div><dt>Event ID</dt><dd className="mono">{event.event_id}</dd></div>
                                    <div><dt>Timestamp (UTC)</dt><dd className="mono">{event.timestamp}</dd></div>
                                    <div><dt>Source</dt><dd>{event.is_simulated ? 'Synthetic / simulated' : 'Unknown'}</dd></div>
                                    <div><dt>Public resource</dt><dd>{event.public_resource ? 'Yes — internet readable' : 'No'}</dd></div>
                                    <div><dt>Notes</dt><dd>{event.details || '—'}</dd></div>
                                  </dl>
                                </div>
                                <div>
                                  <h4>Detection results</h4>
                                  {event.alerts.length === 0 ? (
                                    <p className="muted small">
                                      No rule matched this event. It is counted as normal activity.
                                    </p>
                                  ) : (
                                    <ul className="detail-alerts">
                                      {event.alerts.map((alert) => (
                                        <li key={alert.alert_id}>
                                          <div className="detail-alert-head">
                                            <SeverityBadge severity={alert.severity} />
                                            <span className="mono small">{alert.alert_id}</span>
                                            <Badge tone={alert.status === 'OPEN' ? 'open' : 'resolved'}>
                                              {alert.status}
                                            </Badge>
                                          </div>
                                          <p>{alert.title}</p>
                                          <p className="muted small">{alert.description}</p>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="table-foot">
              <span className="muted small">
                Showing {(data.page - 1) * data.pageSize + 1}–
                {Math.min(data.page * data.pageSize, data.total)} of {data.total} events
                {loading && ' · updating…'}
              </span>
              <div className="pager">
                <button
                  className="btn ghost sm"
                  disabled={data.page <= 1}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  type="button"
                >
                  Previous
                </button>
                <span className="mono small">
                  {data.page} / {data.pages}
                </span>
                <button
                  className="btn ghost sm"
                  disabled={data.page >= data.pages}
                  onClick={() => setPage((value) => value + 1)}
                  type="button"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </Card>

      <SimulatedNote />
    </div>
  );
}
