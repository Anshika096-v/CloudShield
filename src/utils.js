export const SEVERITIES = ['HIGH', 'MEDIUM', 'LOW'];

export const SEVERITY_TONE = {
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low',
};

export const SEVERITY_COLOR = {
  HIGH: '#ef4444',
  MEDIUM: '#f59e0b',
  LOW: '#22d3ee',
};

export function formatNumber(value) {
  return new Intl.NumberFormat('en-IN').format(Number(value) || 0);
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatShort(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function relativeTime(iso) {
  if (!iso) return '—';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const diff = Date.now() - then;
  const future = diff < 0;
  const seconds = Math.abs(Math.round(diff / 1000));
  if (seconds < 60) return future ? 'in moments' : 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export function dayLabel(isoDate) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });
}

export function percent(part, total) {
  if (!total) return '0%';
  return `${Math.round((part / total) * 100)}%`;
}

export function prettyType(type) {
  const map = {
    LOGIN: 'Login',
    STORAGE: 'Storage',
    RESOURCE: 'Resource',
    IAM: 'IAM',
    EXPORT: 'Export',
  };
  return map[type] || type;
}

export function statusTone(status) {
  if (status === 'SUCCESS') return 'success';
  if (status === 'FAILED') return 'failed';
  if (status === 'DENIED') return 'denied';
  return 'neutral';
}

export function severityFromRank(rank) {
  if (rank >= 3) return 'HIGH';
  if (rank === 2) return 'MEDIUM';
  if (rank === 1) return 'LOW';
  return null;
}
