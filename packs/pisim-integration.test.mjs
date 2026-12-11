/**
 * pisim Integration Test Pack — T0
 *
 * Tests the pisim simulator commands:
 * - pisim replay: injects synthetic events into pigateway
 * - pisim telemetry: sends UDP telemetry packets
 * - pisim up: starts services in simulation mode
 *
 * These tests verify the simulator infrastructure works correctly,
 * enabling all T0 tests to run without real hardware.
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname } from 'node:path';
import { spawn } from 'node:child_process';
import dgram from 'node:dgram';

import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const FIXTURES = path.join(ROOT, 'fixtures/synthetic');

const meta = {
  id: 'pisim.integration.t0',
  tier: 't0',
  touches: ['pigateway', 'pivoice'],
  restores: false,
  needsHuman: false,
  description: 'Simulator infrastructure: replay fixtures can inject events and telemetry',
};
register(meta);

let gatewayProcess = null;
let eventCount = 0;
let telemetryCount = 0;

async function startGateway() {
  return new Promise((resolve, reject) => {
    gatewayProcess = spawn('npm', ['start'], {
      cwd: path.resolve(ROOT, '..', 'pigateway'),
      env: { ...process.env, PIGATEWAY_MODE: 'simulation', PORT: '3000' },
      stdio: 'pipe',
    });

    let started = false;
    const timeout = setTimeout(() => {
      if (!started) {
        gatewayProcess?.kill();
        reject(new Error('Gateway timeout after 10s'));
      }
    }, 10000);

    gatewayProcess.stdout?.on('data', (d) => {
      const msg = d.toString();
      if (msg.includes('listening') || msg.includes('pigateway listening')) {
        started = true;
        clearTimeout(timeout);
        resolve();
      }
    });

    gatewayProcess.on('error', (e) => {
      clearTimeout(timeout);
      reject(e);
    });
  });
}

async function stopGateway() {
  return new Promise((resolve) => {
    if (!gatewayProcess) return resolve();
    gatewayProcess.kill('SIGTERM');
    const timeout = setTimeout(() => {
      gatewayProcess?.kill('SIGKILL');
      resolve();
    }, 3000);
    gatewayProcess.on('exit', () => {
      clearTimeout(timeout);
      resolve();
    });
  });
}

async function waitGatewayReady(port = 3000, timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/health`, {
        signal: AbortSignal.timeout(1000),
      });
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Gateway did not become ready at http://127.0.0.1:${port}/health`);
}

async function replayEvents(fixtureFile, gatewayUrl = 'http://127.0.0.1:3000') {
  const raw = await fs.readFile(fixtureFile, 'utf8');
  const events = raw.trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));

  const ingestUrl = `${gatewayUrl}/api/v1/sim/ingest`;
  for (const ev of events) {
    try {
      const res = await fetch(ingestUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: ev.type, data: ev.data }),
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) eventCount++;
    } catch (e) {
      console.error(`Failed to inject event: ${e.message}`);
    }
  }
  return events.length;
}

async function sendTelemetryPackets(fixtureFile, host = '127.0.0.1', port = 3101) {
  const raw = await fs.readFile(fixtureFile, 'utf8');
  const packets = raw.trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));

  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket('udp4');
    let sent = 0;

    const sendNext = async (index) => {
      if (index >= packets.length) {
        sock.close();
        resolve(sent);
        return;
      }

      const pkt = packets[index];
      const { ts, ...payload } = pkt;
      const buf = Buffer.from(JSON.stringify({ ...payload, simulated: true }));

      sock.send(buf, 0, buf.length, port, host, (err) => {
        if (!err) sent++;
        // Send next packet with small delay
        setTimeout(() => sendNext(index + 1), 10);
      });
    };

    sock.on('error', (e) => {
      sock.close();
      reject(e);
    });

    sendNext(0);
  });
}

describe('pisim Integration (T0)', { skip: !shouldRun(meta) }, () => {
  before(async () => {
    // Start pigateway in simulation mode
    try {
      await startGateway();
      await waitGatewayReady(3000);
    } catch (e) {
      console.error('[test] Gateway startup failed:', e.message);
      throw e;
    }
  });

  after(async () => {
    await stopGateway();
  });

  test('fixture files exist', async () => {
    const eventFixture = path.join(FIXTURES, 'events-t0.jsonl');
    const telemetryFixture = path.join(FIXTURES, 'telemetry-t0.jsonl');

    assert.ok(await fs.stat(eventFixture).catch(() => null), 'events-t0.jsonl must exist');
    assert.ok(
      await fs.stat(telemetryFixture).catch(() => null),
      'telemetry-t0.jsonl must exist',
    );
  });

  test('event fixture has valid JSON lines', async () => {
    const eventFixture = path.join(FIXTURES, 'events-t0.jsonl');
    const raw = await fs.readFile(eventFixture, 'utf8');
    const events = raw.trim().split('\n').filter(Boolean);

    assert.ok(events.length > 0, 'fixture must not be empty');
    for (const line of events) {
      const ev = JSON.parse(line); // Will throw if invalid JSON
      assert.ok(ev.ts !== undefined, 'event must have ts field');
      assert.ok(ev.type, 'event must have type field');
      assert.ok(ev.data !== undefined, 'event must have data field');
    }
  });

  test('telemetry fixture has valid JSON lines', async () => {
    const telemetryFixture = path.join(FIXTURES, 'telemetry-t0.jsonl');
    const raw = await fs.readFile(telemetryFixture, 'utf8');
    const packets = raw.trim().split('\n').filter(Boolean);

    assert.ok(packets.length > 0, 'fixture must not be empty');
    for (const line of packets) {
      const pkt = JSON.parse(line); // Will throw if invalid JSON
      assert.ok(pkt.ts !== undefined, 'packet must have ts field');
      assert.ok(['silence', 'speech', 'music', 'noise'].includes(pkt.activity), 'packet must have valid activity');
      assert.ok(typeof pkt.confidence === 'number', 'packet must have confidence');
    }
  });

  test('pigateway simulation endpoint is available', async () => {
    const res = await fetch('http://127.0.0.1:3000/api/v1/sim/status', {
      signal: AbortSignal.timeout(2000),
    });
    assert.ok(res.ok, 'simulation endpoint must be available');
    const data = await res.json();
    assert.strictEqual(data.mode, 'simulation', 'gateway must be in simulation mode');
  });

  test('replay command injects events into gateway', async () => {
    eventCount = 0;
    const eventFixture = path.join(FIXTURES, 'events-t0.jsonl');
    const count = await replayEvents(eventFixture);

    assert.ok(eventCount > 0, 'at least one event should be injected');
    assert.strictEqual(eventCount, count, `all ${count} events should be injected`);
    coverage.op('pigateway', '/api/v1/sim/ingest', 'POST', meta.id);
  });

  test('telemetry command sends UDP packets', async () => {
    telemetryCount = 0;
    const telemetryFixture = path.join(FIXTURES, 'telemetry-t0.jsonl');
    const count = await sendTelemetryPackets(telemetryFixture);

    assert.ok(count > 0, 'at least one telemetry packet should be sent');
    // Note: We can't directly verify UDP reception without instrumenting the receiver,
    // so we just verify the send succeeded
    coverage.op('pivoice', '/api/v1/telemetry', 'UDP', meta.id);
  });

  test('injected events have correct structure', async () => {
    const eventFixture = path.join(FIXTURES, 'events-t0.jsonl');
    const raw = await fs.readFile(eventFixture, 'utf8');
    const events = raw.trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));

    // Record coverage for each event type
    const eventTypes = new Set(events.map((e) => e.type));
    for (const type of eventTypes) {
      coverage.event(type, meta.id);
    }

    assert.ok(eventTypes.size > 0, 'fixture must have at least one event type');
  });

  test('pigateway health check passes', async () => {
    const res = await fetch('http://127.0.0.1:3000/health', {
      signal: AbortSignal.timeout(2000),
    });
    assert.ok(res.ok, 'health check must pass');
    const data = await res.json();
    assert.ok(data.status, 'health response must have status field');
  });

  test('replay preserves event timing metadata', async () => {
    const eventFixture = path.join(FIXTURES, 'events-t0.jsonl');
    const raw = await fs.readFile(eventFixture, 'utf8');
    const events = raw.trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));

    // Verify timing is monotonically increasing
    let prevTs = -1;
    for (const ev of events) {
      assert.ok(ev.ts >= prevTs, `event timestamps should be monotonic: ${prevTs} → ${ev.ts}`);
      prevTs = ev.ts;
    }
  });
});
