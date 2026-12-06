const query = (params = {}) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
};

async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || `Request failed with status ${response.status}`);
  }
  return payload;
}

export const api = {
  stats: () => request('/stats'),
  meta: () => request('/meta'),
  events: (params) => request(`/events${query(params)}`),
  alerts: (params) => request(`/alerts${query(params)}`),
  setAlertStatus: (id, status) =>
    request(`/alerts/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  rules: () => request('/rules'),
  simulations: () => request('/simulations'),
  runSimulation: (scenario) =>
    request('/simulations/run', { method: 'POST', body: JSON.stringify({ scenario }) }),
  report: () => request('/reports'),
  cryptoLab: () => request('/crypto-lab/run', { method: 'POST', body: JSON.stringify({}) }),
  reset: () => request('/reset', { method: 'POST' }),
};
