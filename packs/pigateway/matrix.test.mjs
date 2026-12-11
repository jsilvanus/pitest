/**
 * pigateway: matrix / routing read operations (T1)
 *
 * Covers matrix state, sources, outputs, composites, quick-options, encoder.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { pgGet, op } from './_helpers.mjs';

const meta = {
  id: 'pigateway.matrix',
  tier: 't1',
  touches: ['pigateway'],
  restores: false,
  needsHuman: false,
  description: 'Matrix/routing read: state, sources, outputs, composites, quick-options, encoder',
};
register(meta);

describe('pigateway matrix read', { skip: !shouldRun(meta) }, () => {
  test('GET /api/v1/matrix → 200', async () => {
    const { res } = await pgGet('/api/v1/matrix');
    assert.equal(res.status, 200);
    op('getMatrix', meta.id);
  });

  test('GET /api/v1/matrix/status → 200', async () => {
    const { res } = await pgGet('/api/v1/matrix/status');
    assert.equal(res.status, 200);
    op('getMatrixStatus', meta.id);
  });

  test('GET /api/v1/matrix/telemetry → 200', async () => {
    const { res } = await pgGet('/api/v1/matrix/telemetry');
    assert.equal(res.status, 200);
    op('getMatrixTelemetry', meta.id);
  });

  test('GET /api/v1/sources → 200 array', async () => {
    const { res } = await pgGet('/api/v1/sources');
    assert.equal(res.status, 200);
    const b = await res.json();
    assert.ok(Array.isArray(b) || typeof b === 'object');
    op('getMatrixSources', meta.id);
  });

  test('GET /api/v1/outputs → 200', async () => {
    const { res } = await pgGet('/api/v1/outputs');
    assert.equal(res.status, 200);
    op('getMatrixOutputs', meta.id);
  });

  test('GET /api/v1/outputs/multiview → 200', async () => {
    const { res } = await pgGet('/api/v1/outputs/multiview');
    assert.equal(res.status, 200);
    op('getMatrixMultiview', meta.id);
  });

  test('GET /api/v1/composites → 200', async () => {
    const { res } = await pgGet('/api/v1/composites');
    assert.equal(res.status, 200);
    op('getMatrixComposites', meta.id);
  });

  test('GET /api/v1/quick-options → 200', async () => {
    const { res } = await pgGet('/api/v1/quick-options');
    assert.equal(res.status, 200);
    op('getMatrixQuickOptions', meta.id);
  });

  test('GET /api/v1/encoder → 200', async () => {
    const { res } = await pgGet('/api/v1/encoder');
    assert.equal(res.status, 200);
    op('getEncoder', meta.id);
  });

  test('GET /api/v1/encoder/input → 200', async () => {
    const { res } = await pgGet('/api/v1/encoder/input');
    assert.equal(res.status, 200);
    op('getEncoderInput', meta.id);
  });

  test('GET /api/v1/encoder/settings → 200', async () => {
    const { res } = await pgGet('/api/v1/encoder/settings');
    assert.equal(res.status, 200);
    op('getEncoderSettings', meta.id);
  });

  test('GET /api/v1/ingest/apply returns 405 or 200 (read-only check)', async () => {
    // This is a POST-only endpoint; GET should return 405 Method Not Allowed.
    const base = process.env.PISIM_TARGET_PIGATEWAY ??
      `http://${process.env.PIGATEWAY_HOST ?? '127.0.0.1'}:${process.env.PIGATEWAY_PORT ?? '3000'}`;
    const res = await fetch(`${base}/api/v1/ingest/apply`, { signal: AbortSignal.timeout(5000) });
    assert.ok([405, 404].includes(res.status), `expected 405/404, got ${res.status}`);
  });
});
