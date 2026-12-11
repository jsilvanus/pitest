/**
 * pigateway: ATEM switcher read operations (T1)
 *
 * Covers all GET operations on /api/v1/atem.*.
 * Write operations (cut, auto, program, preview, dsk, ftb) are in t2-safe.test.mjs / t3-stubs.test.mjs.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { pgGet, op, svc } from './_helpers.mjs';

const meta = {
  id: 'pigateway.atem',
  tier: 't1',
  touches: ['pigateway'],
  restores: false,
  needsHuman: false,
  description: 'ATEM read: state, aux, action-lists',
};
register(meta);

describe('pigateway ATEM read', { skip: !shouldRun(meta) }, () => {
  test('GET /api/v1/atem → 200 with programInput', async () => {
    const { res } = await pgGet('/api/v1/atem');
    assert.equal(res.status, 200);
    const b = await res.json();
    assert.ok(typeof b === 'object' && b !== null, 'must be object');
    assert.ok('programInput' in b || 'program' in b, 'must have programInput or program');
    op('getAtemState', meta.id);
    svc('pigateway', meta.id);
  });

  test('GET /api/v1/atem/aux → 200 array', async () => {
    const { res } = await pgGet('/api/v1/atem/aux');
    assert.equal(res.status, 200);
    const b = await res.json();
    assert.ok(Array.isArray(b) || typeof b === 'object', 'must be array or object');
    op('getAtemAux', meta.id);
  });

  test('GET /api/v1/action-lists → 200', async () => {
    const { res } = await pgGet('/api/v1/action-lists');
    assert.equal(res.status, 200);
    op('listActionLists', meta.id);
  });

  test('GET /api/v1/actions → 200', async () => {
    const { res } = await pgGet('/api/v1/actions');
    assert.equal(res.status, 200);
    op('getActions', meta.id);
  });
});
