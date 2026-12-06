import { db, eventCount } from './db.js';
import { ingestEvent, resetData } from './pipeline.js';

/**
 * Demo identities. The baseline locations below are what the geographical
 * anomaly rule (CS-R3) compares against.
 */
const USERS = [
  ['alice.sharma', 'Alice Sharma', 'Cloud DevOps Engineer', 'Mumbai, IN', 0, ['Mumbai, IN', 'Pune, IN']],
  ['rahul.verma', 'Rahul Verma', 'Backend Developer', 'Bengaluru, IN', 0, ['Bengaluru, IN']],
  ['priya.nair', 'Priya Nair', 'Data Analyst', 'Kochi, IN', 0, ['Kochi, IN', 'Chennai, IN']],
  ['root', 'Root Administrator', 'Root Account', 'Mumbai, IN', 1, ['Mumbai, IN']],
  ['svc-backup', 'Backup Service Account', 'Service Account', 'Mumbai, IN', 1, ['Mumbai, IN']],
];

const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60 * 1000).toISOString();

/**
 * Realistic sample activity spanning the last seven days. Offsets are minutes
 * ago, so the dataset stays current whenever the app is started.
 */
const SEED_ACTIVITY = [
  // ~6 days ago
  { m: 8400, username: 'alice.sharma', ip: '203.0.113.24', location: 'Mumbai, IN', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'SUCCESS', details: 'MFA satisfied (authenticator app)' },
  { m: 8390, username: 'rahul.verma', ip: '198.51.100.31', location: 'Bengaluru, IN', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'SUCCESS', details: 'MFA satisfied (SMS)' },
  { m: 8360, username: 'alice.sharma', ip: '203.0.113.24', location: 'Mumbai, IN', event_type: 'STORAGE', action: 'GetObject', resource: 's3://cloudshield-web-assets/index.html', status: 'SUCCESS', details: 'Static site asset read' },
  { m: 8320, username: 'priya.nair', ip: '203.0.113.88', location: 'Kochi, IN', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'SUCCESS', details: 'MFA satisfied' },
  { m: 8260, username: 'priya.nair', ip: '203.0.113.88', location: 'Kochi, IN', event_type: 'RESOURCE', action: 'DescribeInstances', resource: 'ec2://i-0a91f2b', status: 'SUCCESS', details: 'Read-only inventory call' },
  { m: 8160, username: 'svc-backup', ip: '192.0.2.45', location: 'Mumbai, IN', event_type: 'EXPORT', action: 'Export dataset (CSV)', resource: 'rds://cloudshield-prod/orders', status: 'SUCCESS', details: 'Scheduled nightly backup job' },
  { m: 7960, username: 'rahul.verma', ip: '198.51.100.31', location: 'Bengaluru, IN', event_type: 'IAM', action: 'CreateAccessKey', resource: 'iam://user/rahul.verma', status: 'SUCCESS', details: 'Key issued for CI pipeline' },
  { m: 7760, username: 'alice.sharma', ip: '203.0.113.24', location: 'Mumbai, IN', event_type: 'RESOURCE', action: 'StartInstance', resource: 'ec2://i-0a91f2b', status: 'SUCCESS', details: 'Staging instance restarted' },

  // ~5 days ago
  { m: 7400, username: 'rahul.verma', ip: '198.51.100.31', location: 'Bengaluru, IN', event_type: 'LOGIN', action: 'API sign-in', resource: 'cloudshield-api', status: 'SUCCESS', details: 'Access key used by CI runner' },
  { m: 7350, username: 'rahul.verma', ip: '198.51.100.31', location: 'Bengaluru, IN', event_type: 'STORAGE', action: 'PutObject', resource: 's3://cloudshield-app-uploads/avatar.png', status: 'SUCCESS', details: 'User profile image upload' },
  { m: 7000, username: 'alice.sharma', ip: '203.0.113.24', location: 'Mumbai, IN', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'FAILED', details: 'Invalid password (attempt 1)' },
  { m: 6995, username: 'alice.sharma', ip: '203.0.113.24', location: 'Mumbai, IN', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'FAILED', details: 'Invalid password (attempt 2)' },
  { m: 6990, username: 'alice.sharma', ip: '203.0.113.24', location: 'Mumbai, IN', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'FAILED', details: 'Invalid password (attempt 3)' },
  { m: 6980, username: 'alice.sharma', ip: '203.0.113.24', location: 'Mumbai, IN', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'SUCCESS', details: 'Password reset by owner, MFA satisfied' },
  { m: 6900, username: 'priya.nair', ip: '203.0.113.88', location: 'Kochi, IN', event_type: 'STORAGE', action: 'GetObject', resource: 's3://cloudshield-reports/q2-summary.pdf', status: 'SUCCESS', details: 'Quarterly report download' },

  // ~4 days ago
  { m: 5600, username: 'alice.sharma', ip: '185.220.101.44', location: 'Kyiv, UA', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'SUCCESS', details: 'New device, MFA challenge answered' },
  { m: 5500, username: 'alice.sharma', ip: '185.220.101.44', location: 'Kyiv, UA', event_type: 'RESOURCE', action: 'ListBuckets', resource: 's3://cloudshield-*', status: 'SUCCESS', details: 'Bucket enumeration' },
  { m: 5400, username: 'priya.nair', ip: '203.0.113.88', location: 'Kochi, IN', event_type: 'STORAGE', action: 'PutBucketAcl (public-read)', resource: 's3://cloudshield-marketing-assets', status: 'SUCCESS', public_resource: 1, details: 'ACL applied: AllUsers READ' },
  { m: 5380, username: 'priya.nair', ip: '203.0.113.88', location: 'Kochi, IN', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'SUCCESS', details: 'MFA satisfied' },

  // ~3 days ago
  { m: 4200, username: 'root', ip: '192.0.2.10', location: 'Mumbai, IN', event_type: 'LOGIN', action: 'Console sign-in (root credentials)', resource: 'cloudshield-console', status: 'SUCCESS', details: 'Root MFA satisfied' },
  { m: 4180, username: 'root', ip: '192.0.2.10', location: 'Mumbai, IN', event_type: 'IAM', action: 'AttachRolePolicy', resource: 'iam://role/OrganizationAdmin', status: 'SUCCESS', details: 'AdministratorAccess attached' },
  { m: 4000, username: 'rahul.verma', ip: '198.51.100.31', location: 'Bengaluru, IN', event_type: 'RESOURCE', action: 'GetObject (s3:GetObject)', resource: 's3://cloudshield-finance/q3-payroll.xlsx', status: 'DENIED', details: 'AccessDenied: role has no permission on finance bucket' },

  // ~2 days ago
  { m: 2700, username: 'svc-backup', ip: '192.0.2.45', location: 'Mumbai, IN', event_type: 'EXPORT', action: 'Export dataset (tar.gz)', resource: 's3://cloudshield-backups/db-2026-11-28.tar.gz', status: 'SUCCESS', details: 'Nightly backup completed' },
  { m: 2600, username: 'priya.nair', ip: '203.0.113.88', location: 'Kochi, IN', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'SUCCESS', details: 'MFA satisfied' },
  { m: 2500, username: 'priya.nair', ip: '203.0.113.88', location: 'Kochi, IN', event_type: 'RESOURCE', action: 'DeleteObject', resource: 's3://cloudshield-reports/archive/2025.pdf', status: 'DENIED', details: 'AccessDenied: analyst role is read-only' },
  { m: 2400, username: 'alice.sharma', ip: '203.0.113.24', location: 'Mumbai, IN', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'SUCCESS', details: 'MFA satisfied' },
  { m: 2300, username: 'alice.sharma', ip: '203.0.113.24', location: 'Mumbai, IN', event_type: 'STORAGE', action: 'PutObject', resource: 's3://cloudshield-web-assets/pricing.json', status: 'SUCCESS', details: 'Deployment artefact uploaded' },

  // ~1.5 days ago - Singapore login anomaly for Rahul
  { m: 2000, username: 'rahul.verma', ip: '103.25.74.19', location: 'Singapore, SG', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'SUCCESS', details: 'MFA satisfied (SMS), new device' },

  // ~1 day ago - credential guessing against the "admin" account
  { m: 1300, username: 'admin', ip: '203.0.113.45', location: 'Unknown (Tor exit node)', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'FAILED', details: 'Invalid password (attempt 1)' },
  { m: 1299, username: 'admin', ip: '203.0.113.45', location: 'Unknown (Tor exit node)', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'FAILED', details: 'Invalid password (attempt 2)' },
  { m: 1298, username: 'admin', ip: '203.0.113.45', location: 'Unknown (Tor exit node)', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'FAILED', details: 'Invalid password (attempt 3)' },
  { m: 1297, username: 'admin', ip: '203.0.113.45', location: 'Unknown (Tor exit node)', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'FAILED', details: 'Invalid password (attempt 4)' },
  { m: 1296, username: 'admin', ip: '203.0.113.45', location: 'Unknown (Tor exit node)', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'FAILED', details: 'Invalid password (attempt 5)' },
  { m: 1295, username: 'admin', ip: '203.0.113.45', location: 'Unknown (Tor exit node)', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'FAILED', details: 'Invalid password (attempt 6)' },
  { m: 1200, username: 'rahul.verma', ip: '198.51.100.31', location: 'Bengaluru, IN', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'SUCCESS', details: 'MFA satisfied' },
  { m: 1100, username: 'rahul.verma', ip: '198.51.100.31', location: 'Bengaluru, IN', event_type: 'STORAGE', action: 'GetObject', resource: 's3://cloudshield-app-uploads/report.pdf', status: 'SUCCESS', details: 'Generated report downloaded' },

  // last day
  { m: 800, username: 'priya.nair', ip: '203.0.113.88', location: 'Kochi, IN', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'SUCCESS', details: 'MFA satisfied' },
  { m: 700, username: 'priya.nair', ip: '203.0.113.88', location: 'Kochi, IN', event_type: 'RESOURCE', action: 'StopInstance', resource: 'ec2://i-0b77aa1', status: 'SUCCESS', details: 'Idle analytics worker stopped' },
  { m: 400, username: 'alice.sharma', ip: '203.0.113.24', location: 'Mumbai, IN', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'SUCCESS', details: 'MFA satisfied' },
  { m: 360, username: 'alice.sharma', ip: '203.0.113.24', location: 'Mumbai, IN', event_type: 'STORAGE', action: 'GetObject', resource: 's3://cloudshield-web-assets/index.html', status: 'SUCCESS', details: 'Cache verification read' },
  { m: 200, username: 'rahul.verma', ip: '198.51.100.31', location: 'Bengaluru, IN', event_type: 'EXPORT', action: 'Export dataset (CSV)', resource: 'rds://cloudshield-prod/customers', status: 'SUCCESS', details: 'Requested by analytics team' },
  { m: 120, username: 'svc-backup', ip: '192.0.2.45', location: 'Mumbai, IN', event_type: 'LOGIN', action: 'API sign-in', resource: 'cloudshield-api', status: 'SUCCESS', details: 'Service token authenticated' },
  { m: 45, username: 'priya.nair', ip: '203.0.113.88', location: 'Kochi, IN', event_type: 'LOGIN', action: 'Console sign-in', resource: 'cloudshield-console', status: 'SUCCESS', details: 'MFA satisfied' },
  { m: 20, username: 'alice.sharma', ip: '203.0.113.24', location: 'Mumbai, IN', event_type: 'RESOURCE', action: 'DescribeInstances', resource: 'ec2://i-0a91f2b', status: 'SUCCESS', details: 'Health check from dashboard' },
];

export function seed() {
  resetData();

  for (const [username, display_name, role, home, privileged, locations] of USERS) {
    db.prepare(
      'INSERT INTO users (username, display_name, role, home_location, is_privileged) VALUES (?, ?, ?, ?, ?)',
    ).run(username, display_name, role, home, privileged);
    for (const location of locations) {
      db.prepare('INSERT INTO user_locations (username, location) VALUES (?, ?)').run(username, location);
    }
  }

  const chronological = [...SEED_ACTIVITY].sort((a, b) => b.m - a.m);

  for (const entry of chronological) {
    const { m, ...event } = entry;
    ingestEvent({ ...event, timestamp: minutesAgo(m) });
  }

  // Make the dataset look like a system that has been running: close two
  // alerts that an analyst already triaged.
  const resolvedAt = minutesAgo(500);
  const triaged = [
    "rule_id = 'CS-R3' AND description LIKE '%Singapore%'",
    "id = (SELECT MIN(id) FROM alerts WHERE rule_id = 'CS-R5')",
  ];
  for (const clause of triaged) {
    db.prepare(
      `UPDATE alerts SET status = 'RESOLVED', resolved_at = ? WHERE id = (SELECT id FROM alerts WHERE ${clause} LIMIT 1)`,
    ).run(resolvedAt);
  }

  return eventCount();
}

export function seedIfEmpty() {
  if (eventCount() === 0) seed();
}
