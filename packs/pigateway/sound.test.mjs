/**
 * pigateway: sound / DSP read operations (T1)
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { pgGet, op } from './_helpers.mjs';

const meta = {
  id: 'pigateway.sound',
  tier: 't1',
  touches: ['pigateway'],
  restores: false,
  needsHuman: false,
  description: 'Sound/DSP read: state, mixes, profiles, DSP gate/router/outputs',
};
register(meta);

describe('pigateway sound read', { skip: !shouldRun(meta) }, () => {
  test('GET /api/v1/sound → 200', async () => {
    const { res } = await pgGet('/api/v1/sound');
    assert.equal(res.status, 200);
    op('getSoundState', meta.id);
  });

  test('GET /api/v1/sound/status → 200', async () => {
    const { res } = await pgGet('/api/v1/sound/status');
    assert.equal(res.status, 200);
    op('getSoundStatus', meta.id);
  });

  test('GET /api/v1/mixes → 200', async () => {
    const { res } = await pgGet('/api/v1/mixes');
    assert.equal(res.status, 200);
    op('getSoundMixes', meta.id);
  });

  test('GET /api/v1/profiles → 200', async () => {
    const { res } = await pgGet('/api/v1/profiles');
    assert.equal(res.status, 200);
    op('getSoundProfiles', meta.id);
  });

  test('GET /api/v1/dsp/gate → 200', async () => {
    const { res } = await pgGet('/api/v1/dsp/gate');
    assert.equal(res.status, 200);
    op('getDspGate', meta.id);
  });

  test('GET /api/v1/agc/gate → 200', async () => {
    const { res } = await pgGet('/api/v1/agc/gate');
    assert.equal(res.status, 200);
    op('getAgcGate', meta.id);
  });

  test('GET /api/v1/dsp/changes → 200', async () => {
    const { res } = await pgGet('/api/v1/dsp/changes');
    assert.equal(res.status, 200);
    op('listDspChanges', meta.id);
  });

  test('GET /api/v1/dsp/router → 200', async () => {
    const { res } = await pgGet('/api/v1/dsp/router');
    assert.equal(res.status, 200);
    op('getDspRouter', meta.id);
  });

  test('GET /api/v1/dsp/outputs → 200', async () => {
    const { res } = await pgGet('/api/v1/dsp/outputs');
    assert.equal(res.status, 200);
    op('getDspOutputs', meta.id);
  });

  test('GET /api/v1/dsp/sakasti → 200', async () => {
    const { res } = await pgGet('/api/v1/dsp/sakasti');
    assert.equal(res.status, 200);
    op('getDspSakasti', meta.id);
  });

  test('GET /api/v1/dsp/inputs/video → 200', async () => {
    const { res } = await pgGet('/api/v1/dsp/inputs/video');
    assert.equal(res.status, 200);
    op('getDspVideoInputs', meta.id);
  });
});
