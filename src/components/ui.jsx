import Icon from './Icons.jsx';
import { SEVERITY_TONE, statusTone, prettyType } from '../utils.js';

export function Card({ title, subtitle, action, children, className = '', bodyClass = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <header className="card-head">
          <div>
            {title && <h2 className="card-title">{title}</h2>}
            {subtitle && <p className="card-sub">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={`card-body ${bodyClass}`}>{children}</div>
    </section>
  );
}

export function StatCard({ label, value, hint, tone = 'blue', icon }) {
  return (
    <article className={`stat tone-${tone}`}>
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {icon && (
          <span className="stat-icon">
            <Icon name={icon} size={16} />
          </span>
        )}
      </div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </article>
  );
}

export function SeverityBadge({ severity, small = false }) {
  const tone = SEVERITY_TONE[severity] || 'neutral';
  return <span className={`badge ${tone} ${small ? 'badge-sm' : ''}`}>{severity}</span>;
}

export function Badge({ tone = 'neutral', children }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

export function StatusBadge({ status }) {
  return <span className={`badge ${statusTone(status)}`}>{status}</span>;
}

export function TypePill({ type }) {
  return <span className={`type-pill type-${type}`}>{prettyType(type)}</span>;
}

export function Loading({ label = 'Loading security telemetry…' }) {
  return (
    <div className="state-box">
      <span className="spinner" />
      <p className="muted">{label}</p>
    </div>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div className="state-box error">
      <Icon name="alert" size={20} />
      <p>{message || 'Could not reach the CloudShield API.'}</p>
      <p className="muted small">
        Make sure the API process is running on port 4000 (`npm run dev` starts both services).
      </p>
      {onRetry && (
        <button className="btn ghost sm" onClick={onRetry} type="button">
          Try again
        </button>
      )}
    </div>
  );
}

export function Empty({ title = 'Nothing to show', message }) {
  return (
    <div className="state-box">
      <Icon name="search" size={20} />
      <p>{title}</p>
      {message && <p className="muted small">{message}</p>}
    </div>
  );
}

export function PageHead({ eyebrow, title, subtitle, actions }) {
  return (
    <header className="page-head">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function SimulatedNote() {
  return (
    <p className="sim-note">
      <Icon name="info" size={13} />
      All records on this page are synthetic and generated locally for academic demonstration.
    </p>
  );
}
