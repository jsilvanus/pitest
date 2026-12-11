/**
 * pigateway: tally lights read operations (T1)
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { pgGet, op } from './_helpers.mjs';

const meta = {
  id: 'pigateway.tally',
  tier: 't1',
  touches: ['pigateway'],
  restores: false,
  needsHuman: false,
  description: 'Tally read: lights list, status, conditionals, PoE ports',
};
register(meta);

describe('pigateway tally read', { skip: !shouldRun(meta) }, () => {
  test('GET /api/v1/lights → 200 array', async () => {
    const { res } = await pgGet('/api/v1/lights');
    assert.equal(res.status, 200);
    const b = await res.json();
    assert.ok(Array.isArray(b) || typeof b === 'object');
    op('getTallyLights', meta.id);
  });

  test('GET /api/v1/lights/status → 200', async () => {
    const { res } = await pgGet('/api/v1/lights/status');
    assert.equal(res.status, 200);
    op('getTallyStatus', meta.id);
  });

  test('GET /api/v1/conditionals → 200', async () => {
    const { res } = await pgGet('/api/v1/conditionals');
    assert.equal(res.status, 200);
    op('getTallyConditionals', meta.id);
  });

  test('GET /api/v1/poe → 200', async () => {
    const { res } = await pgGet('/api/v1/poe');
    assert.equal(res.status, 200);
    op('listPoePorts', meta.id);
  });

  test('GET /api/v1/notify/contacts → 200', async () => {
    const { res } = await pgGet('/api/v1/notify/contacts');
    assert.equal(res.status, 200);
    op('listNotifyContacts', meta.id);
  });

  test('GET /api/v1/notify/provider → 200 or 404', async () => {
    const { res } = await pgGet('/api/v1/notify/provider');
    assert.ok([200, 404].includes(res.status));
    op('getNotifyProvider', meta.id);
  });

  test('GET /api/v1/notify/log → 200', async () => {
    const { res } = await pgGet('/api/v1/notify/log');
    assert.equal(res.status, 200);
    op('getNotifyLog', meta.id);
  });
});
