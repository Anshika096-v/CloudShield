import { ingestEvent } from './pipeline.js';
import { RULE_MAP } from './detection.js';

/**
 * Simulation catalogue. Every scenario produces one or more synthetic events
 * which are pushed through the exact same detection pipeline as seeded data.
 */
export const SCENARIOS = [
  {
    key: 'NORMAL_LOGIN',
    name: 'Normal login',
    tag: 'BASELINE',
    accent: 'green',
    description:
      'Alice Sharma signs in from her usual Mumbai workstation with MFA satisfied. Nothing unusual happens.',
    expected: 'No alert - identity, location and device all match the account baseline.',
    build: () => [
      {
        username: 'alice.sharma',
        ip: '203.0.113.24',
        location: 'Mumbai, IN',
        event_type: 'LOGIN',
        action: 'Console sign-in',
        resource: 'cloudshield-console',
        status: 'SUCCESS',
        details: 'MFA satisfied (authenticator app), known device',
      },
    ],
  },
  {
    key: 'BRUTE_FORCE',
    name: 'Brute-force login attempt',
    tag: 'ATTACK',
    accent: 'red',
    description:
      'Six rapid failed sign-ins are sent to the "admin" account from a Tor exit node.',
    expected: 'CS-R1 fires on the 5th failure (HIGH). The 6th is folded into the same alert.',
    build: (now) => {
      const base = now - 6000;
      return Array.from({ length: 6 }, (_, i) => ({
        timestamp: new Date(base + i * 900).toISOString(),
        username: 'admin',
        ip: '45.155.205.233',
        location: 'Unknown (Tor exit node)',
        event_type: 'LOGIN',
        action: 'Console sign-in',
        resource: 'cloudshield-console',
        status: 'FAILED',
        details: `Invalid password (attempt ${i + 1} of 6 in 5 seconds)`,
      }));
    },
  },
  {
    key: 'PUBLIC_BUCKET',
    name: 'Public storage bucket exposure',
    tag: 'MISCONFIGURATION',
    accent: 'amber',
    description:
      'A developer applies a public-read ACL to a marketing bucket, exposing every object to the internet.',
    expected: 'CS-R2 fires (HIGH) and the bucket is listed as publicly accessible in the event log.',
    build: () => [
      {
        username: 'alice.sharma',
        ip: '203.0.113.24',
        location: 'Mumbai, IN',
        event_type: 'STORAGE',
        action: 'PutBucketAcl (public-read)',
        resource: 's3://cloudshield-marketing-assets',
        status: 'SUCCESS',
        public_resource: 1,
        details: 'ACL applied: AllUsers READ - anonymous internet access enabled',
      },
    ],
  },
  {
    key: 'SUSPICIOUS_LOGIN',
    name: 'Suspicious login',
    tag: 'ANOMALY',
    accent: 'amber',
    description:
      'Priya Nair signs in successfully from Lagos on an unrecognised device.',
    expected: 'CS-R3 fires (LOW) because Lagos is outside Priya\u2019s baseline (Kochi, Chennai).',
    build: () => [
      {
        username: 'priya.nair',
        ip: '103.94.17.66',
        location: 'Lagos, NG',
        event_type: 'LOGIN',
        action: 'Console sign-in (unrecognised device)',
        resource: 'cloudshield-console',
        status: 'SUCCESS',
        details: 'MFA satisfied via SMS challenge, new device fingerprint',
      },
    ],
  },
  {
    key: 'UNAUTHORISED_ACCESS',
    name: 'Unauthorised access',
    tag: 'ACCESS CONTROL',
    accent: 'blue',
    description:
      'Rahul Verma attempts to delete a payroll spreadsheet from the finance bucket.',
    expected: 'CS-R5 fires (MEDIUM) because the request is denied by the authorisation layer.',
    build: () => [
      {
        username: 'rahul.verma',
        ip: '198.51.100.31',
        location: 'Bengaluru, IN',
        event_type: 'RESOURCE',
        action: 'DeleteObject',
        resource: 's3://cloudshield-finance/q3-payroll.xlsx',
        status: 'DENIED',
        details: 'AccessDenied: no s3:DeleteObject permission on finance bucket',
      },
    ],
  },
];

const SCENARIO_MAP = Object.fromEntries(SCENARIOS.map((s) => [s.key, s]));
const SEVERITY_RANK = { LOW: 1, MEDIUM: 2, HIGH: 3 };

export function scenarioList() {
  return SCENARIOS.map(({ build, ...rest }) => rest);
}

export function runScenario(key) {
  const scenario = SCENARIO_MAP[key];
  if (!scenario) {
    const error = new Error(`Unknown simulation scenario: ${key}`);
    error.statusCode = 400;
    throw error;
  }

  const inputs = scenario.build(Date.now());
  const events = [];
  const alerts = [];

  for (const input of inputs) {
    const result = ingestEvent({
      ...input,
      timestamp: input.timestamp || new Date().toISOString(),
    });
    events.push(result.event);
    alerts.push(...result.alerts);
  }

  const highest = alerts.reduce(
    (worst, alert) =>
      SEVERITY_RANK[alert.severity] > (SEVERITY_RANK[worst] || 0) ? alert.severity : worst,
    null,
  );

  return {
    scenario: { key: scenario.key, name: scenario.name, expected: scenario.expected },
    events,
    alerts,
    summary: {
      eventsCreated: events.length,
      alertsRaised: alerts.length,
      highestSeverity: highest,
      rulesTriggered: alerts.length
        ? [...new Set(alerts.map((a) => `${a.rule_id} ${RULE_MAP[a.rule_id]?.name || a.rule_name}`))]
        : [],
    },
  };
}
