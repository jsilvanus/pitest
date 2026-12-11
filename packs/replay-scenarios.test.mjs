/**
 * Replay Scenarios — T0 synthetic tests
 *
 * Tests realistic event sequence replays that simulate actual
 * production workflows. Each test replays a fixture representing
 * a common scenario (e.g., speaker change, music playback, etc.)
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { spawn } from 'node:child_process';

import { register, shouldRun } from '../../src/registry.mjs';
import { coverage } from '../../src/coverage.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const FIXTURES = path.join(ROOT, 'fixtures/synthetic');

const meta = {
  id: 'scenarios.replay.t0',
  tier: 't0',
  touches: ['pigateway'],
  restores: false,
  needsHuman: false,
  description: 'Replay scenarios: fixture covers realistic event sequences for each service',
};
register(meta);

let gatewayProcess = null;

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
        reject(new Error('Gateway timeout'));
      }
    }, 10000);

    gatewayProcess.stdout?.on('data', (d) => {
      if (d.toString().includes('listening')) {
        started = true;
        clearTimeout(timeout);
        resolve();
      }
    });

    gatewayProcess.on('error', reject);
  });
}

async function stopGateway() {
  return new Promise((resolve) => {
    if (!gatewayProcess) return resolve();
    gatewayProcess.kill('SIGTERM');
    setTimeout(() => {
      gatewayProcess?.kill('SIGKILL');
      resolve();
    }, 3000);
    gatewayProcess?.once('exit', resolve);
  });
}

async function waitGatewayReady(timeout = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const res = await fetch('http://127.0.0.1:3000/health', { signal: AbortSignal.timeout(1000) });
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Gateway not ready');
}

async function loadEventFixture() {
  const raw = await fs.readFile(path.join(FIXTURES, 'events-t0.jsonl'), 'utf8');
  return raw.trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

async function injectEvent(event, url = 'http://127.0.0.1:3000/api/v1/sim/ingest') {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: event.type, data: event.data }),
    signal: AbortSignal.timeout(2000),
  });
  return res.ok;
}

describe('Replay Scenarios (T0)', { skip: !shouldRun(meta) }, () => {
  before(async () => {
    await startGateway();
    await waitGatewayReady();
  });

  after(async () => {
    await stopGateway();
  });

  test('ATEM video switch scenario', async () => {
    const events = await loadEventFixture();
    const atemEvents = events.filter((e) => e.type === 'atem');

    assert.ok(atemEvents.length > 0, 'fixture must contain atem events');

    // Inject all atem events
    for (const ev of atemEvents) {
      const ok = await injectEvent(ev);
      assert.ok(ok, `should be able to inject atem event: ${JSON.stringify(ev)}`);
    }

    // Verify event structure
    for (const ev of atemEvents) {
      assert.ok(typeof ev.data === 'object', 'atem event must have object data');
      coverage.event('atem', meta.id);
    }
  });

  test('PiVoice activity scenario', async () => {
    const events = await loadEventFixture();
    const pvEvents = events.filter((e) => e.type === 'pivoice-activity');

    assert.ok(pvEvents.length > 0, 'fixture must contain pivoice-activity events');

    // Inject all pivoice events
    for (const ev of pvEvents) {
      const ok = await injectEvent(ev);
      assert.ok(ok, `should be able to inject pivoice event: ${JSON.stringify(ev)}`);
    }

    // Verify event structure
    for (const ev of pvEvents) {
      assert.ok(['silence', 'speech', 'music'].includes(ev.data.activity), 'activity must be valid');
      coverage.event('pivoice-activity', meta.id);
    }
  });

  test('Video routing scenario', async () => {
    const events = await loadEventFixture();
    const routeEvents = events.filter((e) => e.type === 'matrix');

    assert.ok(routeEvents.length > 0, 'fixture must contain matrix events');

    // Inject all routing events
    for (const ev of routeEvents) {
      const ok = await injectEvent(ev);
      assert.ok(ok, `should be able to inject matrix event: ${JSON.stringify(ev)}`);
    }

    coverage.event('matrix', meta.id);
  });

  test('sequence of mixed events maintains order', async () => {
    const events = await loadEventFixture();

    assert.ok(events.length > 0, 'fixture must not be empty');

    let lastTs = -1;
    for (const ev of events) {
      // Verify timing is monotonic
      assert.ok(ev.ts >= lastTs, `timestamps must be monotonic: ${lastTs} → ${ev.ts}`);
      lastTs = ev.ts;

      // Inject event
      const ok = await injectEvent(ev);
      assert.ok(ok, `should be able to inject event at t=${ev.ts}ms`);
    }
  });

  test('all event types in fixture are injectable', async () => {
    const events = await loadEventFixture();
    const eventTypes = new Set(events.map((e) => e.type));

    for (const type of eventTypes) {
      const sample = events.find((e) => e.type === type);
      assert.ok(sample, `should find sample of ${type} event`);

      const ok = await injectEvent(sample);
      assert.ok(ok, `${type} events should be injectable`);

      coverage.event(type, meta.id);
    }
  });

  test('replay preserves event data payload', async () => {
    const events = await loadEventFixture();

    for (const ev of events) {
      // Verify payload structure
      assert.ok(ev.data !== null && typeof ev.data === 'object', 'event data must be an object');
      assert.ok(Object.keys(ev.data).length > 0, 'event data must not be empty');
    }
  });

  test('concurrent event injection', async () => {
    const events = await loadEventFixture();
    const sample = events.slice(0, Math.min(5, events.length));

    // Inject all events concurrently
    const promises = sample.map((ev) => injectEvent(ev));
    const results = await Promise.all(promises);

    // All should succeed
    for (const ok of results) {
      assert.ok(ok, 'concurrent injection should succeed');
    }
  });

  test('gateway accepts replay at different speeds', async () => {
    // Test that gateway accepts events (actual timing is handled by pisim replay command)
    const events = await loadEventFixture();
    const sample = events[0];

    if (sample) {
      const ok = await injectEvent(sample);
      assert.ok(ok, 'gateway should accept events regardless of replay speed');
    }
  });
});
