import { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { api } from '../api.js';
import {
  PageHead,
  Card,
  StatCard,
  Badge,
  Loading,
  ErrorBox,
  Empty,
  SimulatedNote,
} from '../components/ui.jsx';
import Icon from '../components/Icons.jsx';

const COLORS = {
  restEncrypt: '#3b82f6',
  restDecrypt: '#22d3ee',
  transitEncrypt: '#f59e0b',
  transitDecrypt: '#10b981',
};

const tooltipStyle = {
  background: '#0b1628',
  border: '1px solid #1c2f4d',
  borderRadius: 10,
  fontSize: 12,
  color: '#e6eefb',
};

function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 0 : 1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatMs(value) {
  if (value === null || value === undefined) return '—';
  if (value < 1) return `${value.toFixed(3)} ms`;
  if (value < 100) return `${value.toFixed(2)} ms`;
  return `${value.toFixed(1)} ms`;
}

function IntegrityBadge({ verified }) {
  return (
    <Badge tone={verified ? 'resolved' : 'high'}>
      {verified ? 'verified' : 'failed'}
    </Badge>
  );
}

export default function CryptoLab() {
  const [data, setData] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);

  async function runBenchmark() {
    setRunning(true);
    setError(null);
    try {
      const response = await api.cryptoLab();
      setData(response);
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  }

  const comparison = data
    ? data.atRest.map((row) => {
        const transit = data.inTransit.find((item) => item.key === row.key) || {};
        return {
          size: row.label,
          restEncrypt: row.avgEncryptMs,
          restDecrypt: row.avgDecryptMs,
          transitEncrypt: transit.avgEncryptMs || 0,
          transitDecrypt: transit.avgDecryptMs || 0,
        };
      })
    : [];

  const throughput = data
    ? data.inTransit.map((row) => ({ size: row.label, throughput: row.throughputMBps }))
    : [];

  const bestThroughput = data
    ? data.inTransit.reduce((best, row) => Math.max(best, row.throughputMBps), 0)
    : 0;

  const allVerified = data
    ? [...data.atRest, ...data.inTransit].every((row) => row.integrity)
    : false;

  return (
    <div className="stack">
      <PageHead
        eyebrow="Cryptography"
        title="Encryption performance lab"
        subtitle="Locally measured AES-256-GCM benchmarks for data at rest and data in transit."
        actions={
          <button className="btn primary sm" type="button" onClick={runBenchmark} disabled={running}>
            {running ? (
              <>
                <span className="spinner small" /> Measuring…
              </>
            ) : (
              <>
                <Icon name="bolt" size={14} /> Run experiment
              </>
            )}
          </button>
        }
      />

      <Card
        title="What this experiment measures"
        subtitle="Scope and honesty notes before you read any number"
      >
        <p className="report-text">
          CloudShield encrypts and decrypts real payloads with Node's built-in <strong>crypto</strong> module
          using <strong>AES-256-GCM</strong> (authenticated encryption, 256-bit key, 96-bit random IV per
          operation). Data at rest is written to real temporary files and removed afterwards; data in transit
          is POSTed as an encrypted binary payload to a temporary HTTP server bound to{' '}
          <strong>127.0.0.1</strong>. Encryption, transfer and decryption are timed separately and averaged
          over {data ? data.iterations : 3} iterations per size.
        </p>
        <p className="muted small">
          All results are simulated measurements taken on this machine. This is a controlled loopback
          transfer — not TLS, not a real network link, and not AWS, Azure or GCP. Turning off other load on
          the machine will change the numbers.
        </p>
      </Card>

      {error && <ErrorBox message={error} onRetry={runBenchmark} />}

      {running && !data && <Loading label="Running AES-256-GCM benchmarks…" />}

      {!data && !running && (
        <Card>
          <Empty
            title="No measurements yet"
            message="Run the experiment to encrypt, transfer and decrypt 1 KB, 100 KB, 1 MB and 10 MB payloads."
          />
        </Card>
      )}

      {data && (
        <>
          <section className="grid grid-4">
            <StatCard
              label="Algorithm"
              value={`${data.keyBits}-bit GCM`}
              hint={`${data.algorithm} · ${data.ivBytes}-byte IV · ${data.tagBytes}-byte tag`}
              tone="blue"
              icon="shield"
            />
            <StatCard
              label="Sizes tested"
              value={data.sizes.length}
              hint={data.sizes.map((size) => size.label).join(' · ')}
              tone="blue"
              icon="database"
            />
            <StatCard
              label="Iterations per size"
              value={data.iterations}
              hint={`${data.sizes.length * data.iterations * 2} round-trip verifications`}
              tone="amber"
              icon="flask"
            />
            <StatCard
              label="Best loopback throughput"
              value={`${bestThroughput.toFixed(1)} MB/s`}
              hint="One direction of encrypted payload"
              tone="green"
              icon="bolt"
            />
          </section>

          <div className={`inline-notice ${allVerified ? 'success' : 'error'}`}>
            {allVerified
              ? `Integrity verified for every measurement: all ${data.sizes.length * data.iterations * 2} decryptions matched the original payload byte for byte, and every GCM authentication tag validated.`
              : 'One or more integrity checks failed. Treat these measurements as invalid.'}
          </div>

          <Card
            title="Data at rest"
            subtitle="AES-256-GCM over temporary files, averaged per size"
            bodyClass="flush"
          >
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Data size</th>
                    <th>Original file</th>
                    <th>Encrypted file</th>
                    <th>Storage overhead</th>
                    <th>Avg encryption</th>
                    <th>Avg decryption</th>
                    <th>Integrity</th>
                  </tr>
                </thead>
                <tbody>
                  {data.atRest.map((row) => (
                    <tr key={row.key}>
                      <td className="mono small">{row.label}</td>
                      <td className="mono small">{formatBytes(row.originalBytes)}</td>
                      <td className="mono small">{formatBytes(row.encryptedBytes)}</td>
                      <td>
                        <div className="cell-stack">
                          <span className="mono small">+{row.overheadBytes} B</span>
                          <span className="small faint">{row.overheadPercent}% of payload</span>
                        </div>
                      </td>
                      <td className="mono small">{formatMs(row.avgEncryptMs)}</td>
                      <td className="mono small">{formatMs(row.avgDecryptMs)}</td>
                      <td>
                        <IntegrityBadge verified={row.integrity} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              <span className="muted small">
                {data.iterations} iterations per size · AES-GCM adds a fixed {data.storedOverheadBytes}-byte
                header (IV + authentication tag), so the overhead percentage shrinks as payloads grow
              </span>
              <span className="mono small">
                temp files removed: {data.tempFilesRemoved ? 'yes' : 'no'}
              </span>
            </div>
          </Card>

          <Card
            title="Data in transit"
            subtitle="Encrypted payload POSTed to a loopback HTTP echo server, averaged per size"
            bodyClass="flush"
          >
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Data size</th>
                    <th>Encrypted payload</th>
                    <th>Avg encryption</th>
                    <th>Avg transfer</th>
                    <th>Avg decryption</th>
                    <th>Throughput</th>
                    <th>Integrity</th>
                  </tr>
                </thead>
                <tbody>
                  {data.inTransit.map((row) => (
                    <tr key={row.key}>
                      <td className="mono small">{row.label}</td>
                      <td className="mono small">{formatBytes(row.encryptedBytes)}</td>
                      <td className="mono small">{formatMs(row.avgEncryptMs)}</td>
                      <td className="mono small">{formatMs(row.avgTransferMs)}</td>
                      <td className="mono small">{formatMs(row.avgDecryptMs)}</td>
                      <td className="mono small">{row.throughputMBps.toFixed(2)} MB/s</td>
                      <td>
                        <IntegrityBadge verified={row.integrity} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              <span className="muted small">
                Throughput = encrypted payload bytes ÷ loopback round-trip time. Transfer includes both the
                request upload and the echoed response over 127.0.0.1 — no TLS, no real network.
              </span>
            </div>
          </Card>

          <section className="grid grid-2">
            <Card
              title="At rest vs in transit"
              subtitle="Average crypto time per operation (logarithmic scale)"
            >
              <ResponsiveContainer width="100%" height={262}>
                <LineChart data={comparison} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="#16304f" strokeDasharray="3 4" vertical={false} />
                  <XAxis
                    dataKey="size"
                    tick={{ fill: '#7e97b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    scale="log"
                    domain={['auto', 'auto']}
                    allowDataOverflow
                    tick={{ fill: '#7e97b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    itemStyle={{ color: '#e6eefb' }}
                    formatter={(value, name) => [`${Number(value).toFixed(3)} ms`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, color: '#7e97b8' }} />
                  <Line
                    type="monotone"
                    dataKey="restEncrypt"
                    name="At rest · encrypt"
                    stroke={COLORS.restEncrypt}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="restDecrypt"
                    name="At rest · decrypt"
                    stroke={COLORS.restDecrypt}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="transitEncrypt"
                    name="In transit · encrypt"
                    stroke={COLORS.transitEncrypt}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="transitDecrypt"
                    name="In transit · decrypt"
                    stroke={COLORS.transitDecrypt}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
              <p className="muted small">
                A logarithmic axis is used because 1 KB and 10 MB differ by orders of magnitude.
              </p>
            </Card>

            <Card title="Loopback throughput" subtitle="Measured MB/s per payload size">
              <ResponsiveContainer width="100%" height={262}>
                <BarChart data={throughput} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="#16304f" strokeDasharray="3 4" vertical={false} />
                  <XAxis
                    dataKey="size"
                    tick={{ fill: '#7e97b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis tick={{ fill: '#7e97b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    itemStyle={{ color: '#e6eefb' }}
                    formatter={(value) => [`${Number(value).toFixed(2)} MB/s`, 'Throughput']}
                  />
                  <Bar dataKey="throughput" name="Throughput (MB/s)" fill="#10b981" />
                </BarChart>
              </ResponsiveContainer>
              <p className="muted small">
                Small payloads are dominated by per-request overhead; larger payloads approach the loopback
                memory bandwidth of this machine.
              </p>
            </Card>
          </section>

          <div className="table-foot">
            <span className="muted small">
              Measured {new Date(data.generatedAt).toLocaleString('en-GB', { hour12: false })} · keys and IVs
              are generated per run and never stored or returned
            </span>
          </div>
        </>
      )}

      <SimulatedNote />
    </div>
  );
}
