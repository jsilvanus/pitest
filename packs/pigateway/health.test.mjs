/**
 * pigateway: health endpoint (T1)
 *
 * GET /health — the canonical health check per the pigateway README and OpenAPI.
 * Skipped in CI (PITEST_MAX_TIER=t0); runs against the real service when T1 is allowed.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { loadManifest, serviceUrl } from '../../src/loader.mjs';
import { coverage } from '../../src/coverage.mjs';

const meta = {
  id: 'pigateway.health',
  tier: 't1',
  touches: ['pigateway'],
  restores: false,
  needsHuman: false,
  ledgerId: 'L001',
  openapiOp: 'GET /health (pigateway)',
  description: 'GET /health responds 200 with status/ok field',
};
register(meta);

function baseUrl() {
  return (
    process.env.PISIM_TARGET_PIGATEWAY ??
    `http://${process.env.PIGATEWAY_HOST ?? '127.0.0.1'}:${process.env.PIGATEWAY_PORT ?? '3000'}`
  );
}

describe('pigateway health', { skip: !shouldRun(meta) }, () => {
  test('GET /health → 200', async () => {
    const url = `${baseUrl()}/health`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    assert.equal(res.status, 200, `expected 200 from ${url}, got ${res.status}`);

    const body = await res.json();
    assert.ok(typeof body === 'object' && body !== null, 'response must be a JSON object');
    assert.ok('status' in body || 'ok' in body, 'response must have status or ok field');

    coverage.op(meta.openapiOp, meta.id);
    coverage.manifest('service', 'pigateway', meta.id);
  });

  test('GET /health Content-Type is application/json', async () => {
    const url = `${baseUrl()}/health`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const ct = res.headers.get('content-type') ?? '';
    assert.ok(ct.includes('application/json'), `expected application/json, got: ${ct}`);
  });
});
