import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { api } from '../api.js';
import { useApi } from '../store.jsx';
import {
  PageHead,
  Card,
  StatCard,
  SeverityBadge,
  StatusBadge,
  TypePill,
  Loading,
  ErrorBox,
  Empty,
  Badge,
} from '../components/ui.jsx';
import { useData } from '../store.jsx';
import Icon from '../components/Icons.jsx';
import {
  formatNumber,
  formatShort,
  relativeTime,
  percent,
  dayLabel,
  SEVERITY_COLOR,
  SEVERITIES,
} from '../utils.js';

const tooltipStyle = {
  background: '#0b1628',
  border: '1px solid #1c2f4d',
  borderRadius: 10,
  fontSize: 12,
  color: '#e6eefb',
};

export default function Dashboard() {
  const { data, loading, error } = useApi(api.stats);
  const { refresh } = useData();

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={refresh} />;
  if (!data) return null;

  const { totals, severity, rules, timeline, recentAlerts, recentEvents } = data;
  const flaggedShare = percent(totals.suspicious, totals.events);
  const donut = rules.map((rule) => ({
    name: rule.rule_name,
    id: rule.rule_id,
    value: rule.total,
    severity: rule.severity,
  }));

  return (
    <div className="stack">
      <PageHead
        eyebrow="Security overview"
        title="Threat detection dashboard"
        subtitle="Live view of simulated cloud activity, rule matches and open incidents."
        actions={
          <Link className="btn primary sm" to="/simulation">
            <Icon name="flask" size={14} /> Run a simulation
          </Link>
        }
      />

      <section className="grid grid-4">
        <StatCard
          label="Total security events"
          value={formatNumber(totals.events)}
          hint="Synthetic events stored in SQLite"
          tone="blue"
          icon="events"
        />
        <StatCard
          label="Normal activities"
          value={formatNumber(totals.normal)}
          hint={`${percent(totals.normal, totals.events)} of all events produced no alert`}
          tone="green"
          icon="shield"
        />
        <StatCard
          label="Suspicious activities"
          value={formatNumber(totals.suspicious)}
          hint={`${flaggedShare} of events triggered at least one rule`}
          tone="amber"
          icon="alert"
        />
        <StatCard
          label="Critical alerts (HIGH)"
          value={formatNumber(totals.criticalOpen)}
          hint={`${totals.openAlerts} open alerts across all severities`}
          tone="red"
          icon="bell"
        />
      </section>

      <section className="grid grid-2">
        <Card
          title="Threat distribution"
          subtitle="Alerts grouped by detection rule"
          action={<Badge tone="neutral">{totals.alerts} alerts</Badge>}
        >
          {donut.length === 0 ? (
            <Empty title="No alerts yet" message="Run a simulation to generate detections." />
          ) : (
            <div className="donut-wrap">
              <div className="donut-chart">
                <ResponsiveContainer width="100%" height={230}>
                  <PieChart>
                    <Pie
                      data={donut}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={62}
                      outerRadius={96}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {donut.map((entry, index) => (
                        <Cell key={index} fill={SEVERITY_COLOR[entry.severity] || '#3b82f6'} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: '#e6eefb' }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center">
                  <strong>{totals.alerts}</strong>
                  <span>alerts</span>
                </div>
              </div>
              <ul className="donut-legend">
                {donut.map((entry) => (
                  <li key={entry.id}>
                    <span className="legend-dot" style={{ background: SEVERITY_COLOR[entry.severity] }} />
                    <span className="legend-name">
                      <span className="mono">{entry.id}</span> {entry.name}
                    </span>
                    <span className="legend-value">{entry.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card
          title="Events over the last 7 days"
          subtitle="Total activity compared with flagged events"
          action={
            <span className="legend-inline">
              <i className="dot-blue" /> total
              <i className="dot-red" /> suspicious
            </span>
          }
        >
          <ResponsiveContainer width="100%" height={262}>
            <AreaChart data={timeline} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="totalFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.55} />
                  <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="flagFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="#ef4444" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#16304f" strokeDasharray="3 4" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={dayLabel}
                tick={{ fill: '#7e97b8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis tick={{ fill: '#7e97b8', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(value) => dayLabel(value)}
                itemStyle={{ color: '#e6eefb' }}
              />
              <Area type="monotone" dataKey="total" name="Total events" stroke="#3b82f6" strokeWidth={2} fill="url(#totalFill)" />
              <Area type="monotone" dataKey="suspicious" name="Suspicious" stroke="#ef4444" strokeWidth={2} fill="url(#flagFill)" />
            </AreaChart>
          </ResponsiveContainer>
        </Card>
      </section>

      <section className="grid grid-3">
        <Card title="Severity breakdown" subtitle="Open vs resolved alerts">
          <ul className="severity-list">
            {SEVERITIES.map((level) => {
              const item = severity[level] || { total: 0, open: 0, resolved: 0 };
              return (
                <li key={level}>
                  <div className="severity-row">
                    <SeverityBadge severity={level} />
                    <span className="severity-count">{item.open} open</span>
                    <span className="faint">{item.total} total</span>
                  </div>
                  <div className="bar">
                    <span
                      className={`bar-fill sev-${level.toLowerCase()}`}
                      style={{ width: item.total ? `${(item.open / item.total) * 100}%` : '0%' }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mini-summary">
            <div>
              <strong>{totals.openAlerts}</strong>
              <span>open</span>
            </div>
            <div>
              <strong>{totals.resolvedAlerts}</strong>
              <span>resolved</span>
            </div>
            <div>
              <strong>{totals.alerts}</strong>
              <span>total</span>
            </div>
          </div>
        </Card>

        <Card
          title="Latest alerts"
          subtitle="Most recent detections"
          action={<Link className="link" to="/alerts">View all</Link>}
          className="span-2"
        >
          {recentAlerts.length === 0 ? (
            <Empty title="No alerts generated yet" />
          ) : (
            <ul className="feed">
              {recentAlerts.map((alert) => (
                <li key={alert.alert_id} className="feed-item">
                  <SeverityBadge severity={alert.severity} small />
                  <div className="feed-main">
                    <p className="feed-title">{alert.title}</p>
                    <p className="feed-meta">
                      <span className="mono">{alert.alert_id}</span> · {alert.rule_id} · {relativeTime(alert.created_at)}
                      {alert.status === 'RESOLVED' && <span className="resolved-tag">resolved</span>}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <Card
        title="Recent activity"
        subtitle="Latest synthetic events recorded by the monitor"
        action={<Link className="link" to="/events">Open event log</Link>}
        bodyClass="flush"
      >
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Event</th>
                <th>Identity</th>
                <th>Activity</th>
                <th>Status</th>
                <th>Detection</th>
              </tr>
            </thead>
            <tbody>
              {recentEvents.map((event) => (
                <tr key={event.id}>
                  <td className="nowrap">
                    <span className="mono small">{formatShort(event.timestamp)}</span>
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
                    {event.alert_count > 0 ? (
                      <Badge tone="high">{event.alert_count} alert{event.alert_count === 1 ? '' : 's'}</Badge>
                    ) : (
                      <Badge tone="clean">clean</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="sim-note">
        <Icon name="info" size={13} /> CloudShield is a simulation. No AWS, Azure or GCP account is connected and no
        real credentials are stored.
      </p>
    </div>
  );
}
