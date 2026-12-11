/**
 * pigateway: core read operations (T1)
 *
 * Covers: health, status, ecosystem, events SSE, logging, logs, system telemetry,
 * UI modules, world-state, projectors GET (read-only).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { pgGet, readSseEvents, op, svc } from './_helpers.mjs';

const meta = {
  id: 'pigateway.core',
  tier: 't1',
  touches: ['pigateway'],
  restores: false,
  needsHuman: false,
  description: 'Core read: health, status, ecosystem, events, logs, system telemetry',
};
register(meta);

describe('pigateway core', { skip: !shouldRun(meta) }, () => {
  test('GET /health → 200 with status/ok', async () => {
    const { res, url } = await pgGet('/health');
    assert.equal(res.status, 200, `${url} → ${res.status}`);
    const b = await res.json();
    assert.ok('status' in b || 'ok' in b, `missing status/ok in ${JSON.stringify(b)}`);
    op('getHealth', meta.id); svc('pigateway', meta.id);
  });

  test('GET /api/v1/status → 200 JSON object', async () => {
    const { res } = await pgGet('/api/v1/status');
    assert.equal(res.status, 200);
    const b = await res.json();
    assert.ok(b && typeof b === 'object');
    op('getStatus', meta.id);
  });

  test('GET /api/v1/ecosystem → 200', async () => {
    const { res } = await pgGet('/api/v1/ecosystem');
    assert.equal(res.status, 200);
    const b = await res.json();
    assert.ok(b && typeof b === 'object');
    op('getEcosystem', meta.id);
  });

  test('GET /api/v1/events SSE stream opens', async () => {
    // Open for up to 5 s; zero events is OK if the venue is idle.
    const events = await readSseEvents('/api/v1/events', { count: 1, timeoutMs: 5000 });
    // No assertion on count — idle venue may produce no events in 5 s.
    assert.ok(Array.isArray(events));
    op('streamEvents', meta.id);
  });

  test('GET /api/v1/logging → 200', async () => {
    const { res } = await pgGet('/api/v1/logging');
    assert.equal(res.status, 200);
    op('loggingGet', meta.id);
  });

  test('GET /api/v1/logs → 200 with lines array', async () => {
    const { res } = await pgGet('/api/v1/logs?limit=20');
    assert.equal(res.status, 200);
    const b = await res.json();
    assert.ok(Array.isArray(b.lines ?? b), 'logs response must have lines array');
    op('getLogs', meta.id);
  });

  test('GET /api/v1/logging/timing → 200', async () => {
    const { res } = await pgGet('/api/v1/logging/timing');
    assert.equal(res.status, 200);
    op('loggingTiming', meta.id);
  });

  test('GET /api/v1/logging/chain → 200', async () => {
    const { res } = await pgGet('/api/v1/logging/chain');
    assert.equal(res.status, 200);
    op('loggingChainGet', meta.id);
  });

  test('GET /api/v1/system/telemetry → 200', async () => {
    const { res } = await pgGet('/api/v1/system/telemetry');
    assert.equal(res.status, 200);
    op('getSystemTelemetry', meta.id);
  });

  test('GET /api/v1/ui/modules → 200', async () => {
    const { res } = await pgGet('/api/v1/ui/modules');
    assert.equal(res.status, 200);
    op('getUiModules', meta.id);
  });

  test('GET /api/v1/world-state → 200', async () => {
    const { res } = await pgGet('/api/v1/world-state');
    assert.equal(res.status, 200);
    op('getWorldState', meta.id);
  });

  test('unauthenticated POST to write endpoint returns 401 or 403', async () => {
    // Security check: write endpoints must be gated.
    // Run only when PIGATEWAY_API_KEY is set (meaning we're on a machine that
    // is NOT on the PIGATEWAY_AUTH_ALLOWED_HOSTS subnet).
    if (!process.env.PIGATEWAY_API_KEY) return; // skip if on allowed LAN
    const base = process.env.PISIM_TARGET_PIGATEWAY ??
      `http://${process.env.PIGATEWAY_HOST ?? '127.0.0.1'}:${process.env.PIGATEWAY_PORT ?? '3000'}`;
    const res = await fetch(`${base}/api/v1/atem/cut`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(5000),
    });
    assert.ok(
      res.status === 401 || res.status === 403,
      `expected 401/403 on unauthenticated write, got ${res.status}`,
    );
  });
});
