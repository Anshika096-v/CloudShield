/**
 * CloudShield encryption performance lab.
 *
 * Two locally measured experiments, both using Node's built-in `crypto`
 * module with AES-256-GCM (authenticated encryption):
 *
 *   1. Data at rest  - a random buffer is written to a temporary file,
 *                      encrypted to a second temporary file, read back,
 *                      decrypted to a third file, and compared byte for byte
 *                      with the original file contents.
 *
 *   2. Data in transit - a random buffer is encrypted, POSTed as a raw binary
 *                      payload to a temporary HTTP server bound to 127.0.0.1,
 *                      echoed back, and decrypted. Encryption, transfer and
 *                      decryption are timed separately.
 *
 * This is a controlled simulation. The "network" is an in-process loopback
 * HTTP server, not TLS, not a cloud provider, and not a real WAN link. Every
 * number returned here is measured on the machine running this server.
 *
 * Key handling: a fresh 256-bit key and a fresh 96-bit IV are generated with
 * `crypto.randomBytes` for every experiment. Keys are never persisted, never
 * logged and never included in the API response.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

export const ALGORITHM = 'aes-256-gcm';
export const ITERATIONS = 3;

const KEY_BYTES = 32; // AES-256
const IV_BYTES = 12; // 96-bit nonce, recommended for GCM
const TAG_BYTES = 16; // 128-bit authentication tag
const MB = 1024 * 1024;

/** Payload sizes used by both experiments (powers of 1024). */
export const TEST_SIZES = [
  { key: '1KB', label: '1 KB', bytes: 1 * 1024 },
  { key: '100KB', label: '100 KB', bytes: 100 * 1024 },
  { key: '1MB', label: '1 MB', bytes: 1 * MB },
  { key: '10MB', label: '10 MB', bytes: 10 * MB },
];

/** Stored layout: [ 12-byte IV | 16-byte auth tag | ciphertext ]. */
export const STORED_OVERHEAD_BYTES = IV_BYTES + TAG_BYTES;

const round = (value, digits = 3) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');

/** Encrypt a buffer with AES-256-GCM, returning IV + tag + ciphertext. */
function encryptBuffer(key, plaintext) {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
}

/** Decrypt a payload produced by encryptBuffer(), verifying the auth tag. */
function decryptBuffer(key, payload) {
  if (payload.length <= STORED_OVERHEAD_BYTES) {
    throw new Error('Encrypted payload is too short to contain an IV and auth tag');
  }
  const iv = payload.subarray(0, IV_BYTES);
  const tag = payload.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const ciphertext = payload.subarray(IV_BYTES + TAG_BYTES);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

/**
 * DATA AT REST
 * Runs `iterations` full file round trips (write -> encrypt -> write -> read ->
 * decrypt -> write -> compare) inside a private temporary directory that is
 * always removed before returning.
 */
function runAtRest(size, iterations) {
  const key = crypto.randomBytes(KEY_BYTES);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cloudshield-crypto-'));
  const plainPath = path.join(dir, `plain-${size.key}.bin`);
  const encryptedPath = path.join(dir, `encrypted-${size.key}.bin`);
  const decryptedPath = path.join(dir, `decrypted-${size.key}.bin`);

  let encryptTotal = 0;
  let decryptTotal = 0;
  let encryptedBytes = 0;
  let integrity = true;
  let tempCleaned = false;

  try {
    const original = crypto.randomBytes(size.bytes);
    const originalHash = sha256(original);
    fs.writeFileSync(plainPath, original);

    for (let attempt = 0; attempt < iterations; attempt += 1) {
      const source = fs.readFileSync(plainPath);

      const encryptStart = process.hrtime.bigint();
      const encrypted = encryptBuffer(key, source);
      const encryptEnd = process.hrtime.bigint();

      fs.writeFileSync(encryptedPath, encrypted);
      encryptedBytes = fs.statSync(encryptedPath).size;

      const stored = fs.readFileSync(encryptedPath);

      const decryptStart = process.hrtime.bigint();
      const decrypted = decryptBuffer(key, stored);
      const decryptEnd = process.hrtime.bigint();

      fs.writeFileSync(decryptedPath, decrypted);

      // Verify against both the in-memory plaintext and the file on disk.
      const roundTrip = fs.readFileSync(decryptedPath);
      if (!roundTrip.equals(original) || sha256(roundTrip) !== originalHash) {
        integrity = false;
      }

      encryptTotal += Number(encryptEnd - encryptStart) / 1e6;
      decryptTotal += Number(decryptEnd - decryptStart) / 1e6;
    }
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // A cleanup failure must never hide the original error. The response
      // reports tempCleaned=false instead of throwing a second exception.
      console.error('[crypto-lab] temporary directory cleanup failed');
    }
    tempCleaned = !fs.existsSync(dir);
  }

  const overheadBytes = encryptedBytes - size.bytes;

  return {
    key: size.key,
    label: size.label,
    bytes: size.bytes,
    originalBytes: size.bytes,
    encryptedBytes,
    overheadBytes,
    overheadPercent: round((overheadBytes / size.bytes) * 100, 4),
    avgEncryptMs: round(encryptTotal / iterations),
    avgDecryptMs: round(decryptTotal / iterations),
    totalEncryptMs: round(encryptTotal),
    totalDecryptMs: round(decryptTotal),
    iterations,
    integrity,
    tempCleaned,
  };
}

/** Ephemeral loopback echo endpoint used by the in-transit experiment. */
function startEchoServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method !== 'POST' || req.url !== '/echo') {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('not found');
        return;
      }
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        const body = Buffer.concat(chunks);
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': body.length,
        });
        res.end(body);
      });
      req.on('error', () => {
        res.destroy();
      });
    });

    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/echo` });
    });
  });
}

/**
 * Close the echo server without letting a lingering keep-alive socket block the
 * benchmark forever (which would leave the run guard stuck on "already running").
 */
function stopEchoServer(server) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      server.closeAllConnections?.();
      resolve();
    }, 2000);
    timer.unref?.();

    server.close(() => {
      clearTimeout(timer);
      resolve();
    });

    // Release idle keep-alive sockets so close() can complete promptly.
    server.closeIdleConnections?.();
  });
}

/**
 * DATA IN TRANSIT
 * Encrypts a payload, POSTs the ciphertext to the loopback echo server, reads
 * the echoed ciphertext back and decrypts it. Encryption, transfer (request
 * upload + response download over loopback TCP) and decryption are timed
 * separately.
 */
async function runInTransit(size, iterations, url) {
  const key = crypto.randomBytes(KEY_BYTES);

  let encryptTotal = 0;
  let transferTotal = 0;
  let decryptTotal = 0;
  let encryptedBytes = 0;
  let integrity = true;

  for (let attempt = 0; attempt < iterations; attempt += 1) {
    const original = crypto.randomBytes(size.bytes);

    const encryptStart = process.hrtime.bigint();
    const encrypted = encryptBuffer(key, original);
    const encryptEnd = process.hrtime.bigint();
    encryptedBytes = encrypted.length;

    const transferStart = process.hrtime.bigint();
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: encrypted,
    });
    if (!response.ok) {
      throw new Error(`Loopback transfer failed with status ${response.status}`);
    }
    const echoed = Buffer.from(await response.arrayBuffer());
    const transferEnd = process.hrtime.bigint();

    // The echoed ciphertext must be bit-identical to what was sent.
    if (!echoed.equals(encrypted)) integrity = false;

    const decryptStart = process.hrtime.bigint();
    const decrypted = decryptBuffer(key, echoed);
    const decryptEnd = process.hrtime.bigint();

    if (!decrypted.equals(original) || sha256(decrypted) !== sha256(original)) {
      integrity = false;
    }

    encryptTotal += Number(encryptEnd - encryptStart) / 1e6;
    transferTotal += Number(transferEnd - transferStart) / 1e6;
    decryptTotal += Number(decryptEnd - decryptStart) / 1e6;
  }

  const avgTransferMs = transferTotal / iterations;
  const receivedBytes = encryptedBytes;

  return {
    key: size.key,
    label: size.label,
    bytes: size.bytes,
    plaintextBytes: size.bytes,
    encryptedBytes,
    overheadBytes: encryptedBytes - size.bytes,
    avgEncryptMs: round(encryptTotal / iterations),
    avgTransferMs: round(avgTransferMs),
    avgDecryptMs: round(decryptTotal / iterations),
    totalEncryptMs: round(encryptTotal),
    totalTransferMs: round(transferTotal),
    totalDecryptMs: round(decryptTotal),
    // Throughput of one direction of the encrypted payload (bytes on the wire).
    throughputMBps:
      avgTransferMs > 0 ? round(receivedBytes / (avgTransferMs / 1000) / MB, 2) : 0,
    iterations,
    integrity,
  };
}

// The benchmark is CPU and disk bound; running two at once would distort the
// measurements and compete for temporary files.
let experimentRunning = false;

/**
 * Run both experiments for every test size and return averaged results.
 * The response contains measurements only - never key material.
 */
export async function runEncryptionLab() {
  if (experimentRunning) {
    const error = new Error('An encryption benchmark is already running. Try again in a moment.');
    error.statusCode = 409;
    throw error;
  }

  experimentRunning = true;
  const generatedAt = new Date().toISOString();

  try {
    const atRest = TEST_SIZES.map((size) => runAtRest(size, ITERATIONS));

    const { server, url } = await startEchoServer();
    let inTransit = [];
    try {
      for (const size of TEST_SIZES) {
        inTransit.push(await runInTransit(size, ITERATIONS, url));
      }
    } finally {
      await stopEchoServer(server);
    }

    return {
      mode: 'simulation',
      algorithm: ALGORITHM,
      keyBits: KEY_BYTES * 8,
      ivBytes: IV_BYTES,
      tagBytes: TAG_BYTES,
      storedOverheadBytes: STORED_OVERHEAD_BYTES,
      iterations: ITERATIONS,
      sizes: TEST_SIZES.map(({ key, label, bytes }) => ({ key, label, bytes })),
      atRest,
      inTransit,
      tempFilesRemoved: atRest.every((row) => row.tempCleaned),
      generatedAt,
      notes: [
        'Every figure is measured on the local machine running this API. Results vary with CPU, disk and system load.',
        'Data at rest uses real files in the OS temporary directory; the files and the key are destroyed before the response is returned.',
        'Data in transit uses an in-process HTTP server bound to 127.0.0.1. It is a controlled loopback transfer, not TLS, not a real network and not a cloud provider.',
        'Encryption and decryption times cover the AES-256-GCM operation only; file read/write and HTTP handling happen outside the timed region. Transfer time includes both the request upload and the echoed response.',
        'Integrity means the decrypted bytes matched the original payload (byte comparison plus SHA-256) and the GCM authentication tag verified.',
      ],
    };
  } finally {
    experimentRunning = false;
  }
}
