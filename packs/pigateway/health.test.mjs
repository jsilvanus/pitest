/**
 * pigateway: health endpoint
 *
 * T1 — reads /api/v1/health, checks the response schema.
 * Skipped in CI (PITEST_MAX_TIER=t0) unless VENUE_PROFILE_PATH is set.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { loadManifest, healthUrl } from '../../src/loader.mjs';
import { coverage } from '../../src/coverage.mjs';

const meta = {
  id: 'pigateway.health',
  tier: 't1',
  touches: ['pigateway'],
  restores: false,
  needsHuman: false,
  ledgerId: 'L001',
  openapiOp: 'GET /api/v1/health (pigateway)',
  description: 'GET /api/v1/health responds 200 with expected shape',
};
register(meta);

describe('pigateway health', { skip: !shouldRun(meta) }, () => {
  test('GET /api/v1/health responds 200', async (t) => {
    const { manifest } = await loadManifest();
    const url =
      healthUrl(manifest, 'pigateway') ??
      `http://${process.env.PIGATEWAY_HOST ?? '127.0.0.1'}:${process.env.PIGATEWAY_PORT ?? '3100'}/api/v1/health`;

    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    assert.equal(res.status, 200, `expected 200 from ${url}, got ${res.status}`);

    const body = await res.json();
    assert.ok(typeof body === 'object' && body !== null, 'response must be a JSON object');
    // pigateway health endpoint returns { status, version, ... }
    assert.ok('status' in body || 'ok' in body, 'response must have status or ok field');

    coverage.op(meta.openapiOp, meta.id);
    coverage.manifest('service', 'pigateway', meta.id);
  });

  test('GET /api/v1/health Content-Type is application/json', async () => {
    const { manifest } = await loadManifest();
    const url =
      healthUrl(manifest, 'pigateway') ??
      `http://${process.env.PIGATEWAY_HOST ?? '127.0.0.1'}:${process.env.PIGATEWAY_PORT ?? '3100'}/api/v1/health`;

    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const ct = res.headers.get('content-type') ?? '';
    assert.ok(ct.includes('application/json'), `Content-Type must be application/json, got ${ct}`);
  });
});
