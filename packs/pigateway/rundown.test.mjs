/**
 * pigateway: rundown read operations (T1)
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { pgGet, op } from './_helpers.mjs';

const meta = {
  id: 'pigateway.rundown',
  tier: 't1',
  touches: ['pigateway'],
  restores: false,
  needsHuman: false,
  description: 'Rundown read: current rundown, storage, variables, timers',
};
register(meta);

describe('pigateway rundown read', { skip: !shouldRun(meta) }, () => {
  test('GET /api/v1/rundown → 200', async () => {
    const { res } = await pgGet('/api/v1/rundown');
    assert.equal(res.status, 200);
    op('getRundown', meta.id);
  });

  test('GET /api/v1/rundown/storage → 200 array', async () => {
    const { res } = await pgGet('/api/v1/rundown/storage');
    assert.equal(res.status, 200);
    op('listRundownStorage', meta.id);
  });

  test('GET /api/v1/rundown/variables → 200', async () => {
    const { res } = await pgGet('/api/v1/rundown/variables');
    assert.equal(res.status, 200);
    op('getRundownVariables', meta.id);
  });

  test('GET /api/v1/timers → 200', async () => {
    const { res } = await pgGet('/api/v1/timers');
    assert.equal(res.status, 200);
    op('listTimers', meta.id);
  });

  test('GET /api/v1/timers/status → 200', async () => {
    const { res } = await pgGet('/api/v1/timers/status');
    assert.equal(res.status, 200);
    op('getTimerStatus', meta.id);
  });

  test('GET /api/v1/timers/runs → 200', async () => {
    const { res } = await pgGet('/api/v1/timers/runs');
    assert.equal(res.status, 200);
    op('listTimerRuns', meta.id);
  });

  test('GET /api/v1/designer/state → 200', async () => {
    const { res } = await pgGet('/api/v1/designer/state');
    assert.equal(res.status, 200);
    op('getDesignerState', meta.id);
  });

  test('GET /api/v1/designer/templates → 200', async () => {
    const { res } = await pgGet('/api/v1/designer/templates');
    assert.equal(res.status, 200);
    op('getDesignerTemplates', meta.id);
  });
});
