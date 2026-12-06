/**
 * CloudShield detection engine.
 *
 * This module is intentionally free of database / HTTP code so the detection
 * methodology can be read, explained and unit tested in isolation.
 *
 * The engine is a *rule-based* (signature) detector. Every stored event is
 * evaluated against the rule set; each matching rule produces a finding that
 * the server turns into an alert.
 *
 * Severity policy:
 *   HIGH   - direct risk to credentials or data exposure (brute force, public
 *            bucket, root account activity)
 *   MEDIUM - an access attempt that was blocked but indicates probing
 *   LOW    - a behavioural anomaly that needs verification (impossible travel)
 */

export const RULES = [
  {
    id: 'CS-R1',
    name: 'Repeated failed logins (brute force)',
    severity: 'HIGH',
    category: 'Identity',
    condition: '5 or more failed logins for the same username or source IP within a 10 minute window',
    summary:
      'Counts failed authentication events in a sliding 10 minute window and raises an alert when the count reaches the threshold.',
    recommendation: [
      'Lock the targeted account and force a credential reset.',
      'Block or rate-limit the source IP at the edge / WAF.',
      'Require multi-factor authentication for the affected account.',
    ],
  },
  {
    id: 'CS-R2',
    name: 'Public cloud storage exposure',
    severity: 'HIGH',
    category: 'Storage',
    condition: 'A storage resource is made public (public ACL or anonymous read) and the request succeeds',
    summary:
      'Flags successful storage events where the object or bucket is marked as publicly readable, which can expose data to the internet.',
    recommendation: [
      'Revert the bucket ACL to private and disable public access at the account level.',
      'Audit every object in the bucket for sensitive data.',
      'Enable bucket access logging and object-level encryption.',
    ],
  },
  {
    id: 'CS-R3',
    name: 'Unusual geographical login',
    severity: 'LOW',
    category: 'Identity',
    condition: 'A successful login originates from a location outside the account baseline',
    summary:
      'Compares the login location of an event with the approved baseline locations stored for that user.',
    recommendation: [
      'Contact the account owner to confirm the sign-in.',
      'Review the session activity that followed the login.',
      'Revoke active sessions and require re-authentication if unconfirmed.',
    ],
  },
  {
    id: 'CS-R4',
    name: 'Root administrator account access',
    severity: 'HIGH',
    category: 'Privilege',
    condition: 'The root / privileged administrator account signs in successfully',
    summary:
      'Detects successful console or API sign-ins performed by the root administrator identity, which should be rare and closely monitored.',
    recommendation: [
      'Confirm the root session was authorised and expected.',
      'Rotate root credentials and root access keys immediately.',
      'Use least-privilege IAM roles for everyday administration.',
    ],
  },
  {
    id: 'CS-R5',
    name: 'Unauthorised resource access',
    severity: 'MEDIUM',
    category: 'Access Control',
    condition: 'An access request to a protected resource is denied by the authorisation layer',
    summary:
      'Surfaces denied access attempts; a cluster of denials usually means misconfigured permissions or deliberate probing.',
    recommendation: [
      'Identify the missing permission and grant only the minimum required role.',
      'Verify the request came from a legitimate owner of the resource.',
      'Correlate repeated denials from the same IP in the event history.',
    ],
  },
];

export const RULE_MAP = Object.fromEntries(RULES.map((rule) => [rule.id, rule]));

export const FAILED_LOGIN_THRESHOLD = 5;
export const FAILED_LOGIN_WINDOW_MINUTES = 10;

const publicStorageText = (event) =>
  `The storage resource ${event.resource} was marked publicly accessible by "${event.username}" (${event.ip}). A successful public ACL change means the content can be read by anyone on the internet until it is reverted.`;

const geoText = (event, knownLocations) => {
  const baseline = knownLocations.length ? knownLocations.join(', ') : 'no baseline recorded';
  return `"${event.username}" signed in successfully from ${event.location} (${event.ip}), which is not part of the account baseline (${baseline}). This can indicate stolen credentials or an unannounced travel / VPN change.`;
};

const bruteForceText = (event, context) =>
  `${context.failedLoginsInWindow} failed login attempts were recorded for "${event.username}" from ${event.ip} inside a ${FAILED_LOGIN_WINDOW_MINUTES} minute window (latest at ${event.timestamp}). This pattern is consistent with automated credential guessing.`;

const rootText = (event) =>
  `The root administrator account signed in successfully from ${event.location} (${event.ip}) using ${event.action}. Root access bypasses most guardrails and must be verified every time it is used.`;

const deniedText = (event) =>
  `"${event.username}" attempted ${event.action} on ${event.resource} and the request was denied (${event.ip}, ${event.location}). The account does not hold the permission required for this resource.`;

/**
 * Evaluate a single event against every rule.
 * @param {object} event   normalised event row
 * @param {object} context values collected by the caller from history
 *   context.failedLoginsInWindow  number of failed logins (incl. this one)
 *   context.activeBruteForceAlert true when an OPEN brute-force alert already
 *                                 covers this source within the window
 *   context.knownLocations        approved locations for the user
 * @returns {Array<{ruleId, ruleName, severity, title, description, recommendation}>}
 */
export function detect(event, context = {}) {
  const findings = [];
  const knownLocations = context.knownLocations || [];

  const add = (ruleId, title, description) => {
    const rule = RULE_MAP[ruleId];
    findings.push({
      ruleId: rule.id,
      ruleName: rule.name,
      severity: rule.severity,
      title,
      description,
      recommendation: rule.recommendation.slice(),
    });
  };

  // CS-R1 - brute force (one alert per attack window, not one per attempt)
  if (
    event.event_type === 'LOGIN' &&
    event.status === 'FAILED' &&
    (context.failedLoginsInWindow || 0) >= FAILED_LOGIN_THRESHOLD &&
    !context.activeBruteForceAlert
  ) {
    add(
      'CS-R1',
      `Brute-force pattern on "${event.username}" from ${event.ip}`,
      bruteForceText(event, context),
    );
  }

  // CS-R2 - public storage exposure
  if (event.event_type === 'STORAGE' && Number(event.public_resource) === 1 && event.status !== 'FAILED') {
    add(
      'CS-R2',
      `Public exposure of ${event.resource}`,
      publicStorageText(event),
    );
  }

  // CS-R3 - unusual geography for a successful login
  if (
    event.event_type === 'LOGIN' &&
    event.status === 'SUCCESS' &&
    knownLocations.length > 0 &&
    !knownLocations.includes(event.location)
  ) {
    add(
      'CS-R3',
      `Unusual sign-in location for "${event.username}" (${event.location})`,
      geoText(event, knownLocations),
    );
  }

  // CS-R4 - root administrator activity
  if (event.username === 'root' && event.event_type === 'LOGIN' && event.status === 'SUCCESS') {
    add(
      'CS-R4',
      'Root administrator account signed in',
      rootText(event),
    );
  }

  // CS-R5 - denied / unauthorised resource access
  if (event.status === 'DENIED') {
    add(
      'CS-R5',
      `Unauthorised access attempt by "${event.username}"`,
      deniedText(event),
    );
  }

  return findings;
}
