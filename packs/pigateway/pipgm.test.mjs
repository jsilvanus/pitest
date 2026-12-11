/**
 * pigateway: piprogram (pipgm) proxy read operations (T1)
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { pgGet, op } from './_helpers.mjs';

const meta = {
  id: 'pigateway.pipgm',
  tier: 't1',
  touches: ['pigateway'],
  restores: false,
  needsHuman: false,
  description: 'piprogram proxy read: pipelines, playlists, publish, local-audio, feeders, items',
};
register(meta);

describe('pigateway pipgm read', { skip: !shouldRun(meta) }, () => {
  test('GET /api/v1/pipgm/pipelines → 200', async () => {
    const { res } = await pgGet('/api/v1/pipgm/pipelines');
    assert.equal(res.status, 200);
    op('listPipgmPipelines', meta.id);
  });

  test('GET /api/v1/pipgm/playlists → 200', async () => {
    const { res } = await pgGet('/api/v1/pipgm/playlists');
    assert.equal(res.status, 200);
    op('listPipgmSavedPlaylists', meta.id);
  });

  test('GET /api/v1/pipgm/publish → 200', async () => {
    const { res } = await pgGet('/api/v1/pipgm/publish');
    assert.equal(res.status, 200);
    op('getPipgmPublish', meta.id);
  });

  test('GET /api/v1/pipgm/local-audio → 200', async () => {
    const { res } = await pgGet('/api/v1/pipgm/local-audio');
    assert.equal(res.status, 200);
    op('getPipgmLocalAudio', meta.id);
  });

  test('GET /api/v1/pipgm/audio/sound-output → 200', async () => {
    const { res } = await pgGet('/api/v1/pipgm/audio/sound-output');
    assert.equal(res.status, 200);
    op('getPipgmSoundOutput', meta.id);
  });

  test('GET /api/v1/pipgm/audio/sound-output/forwarding → 200', async () => {
    const { res } = await pgGet('/api/v1/pipgm/audio/sound-output/forwarding');
    assert.equal(res.status, 200);
    op('getPipgmSoundOutputForwarding', meta.id);
  });

  test('GET /api/v1/pipgm/feeders → 200', async () => {
    const { res } = await pgGet('/api/v1/pipgm/feeders');
    assert.equal(res.status, 200);
    op('getPipgmFeeders', meta.id);
  });

  test('GET /api/v1/pipgm/items → 200', async () => {
    const { res } = await pgGet('/api/v1/pipgm/items');
    assert.equal(res.status, 200);
    op('listPipgmItems', meta.id);
  });

  test('GET /api/v1/pipgm/hymnals → 200 or 404', async () => {
    const { res } = await pgGet('/api/v1/pipgm/hymnals');
    assert.ok([200, 404].includes(res.status));
    op('getPipgmHymnals', meta.id);
  });

  test('GET /api/v1/pipgm/library/active → 200', async () => {
    const { res } = await pgGet('/api/v1/pipgm/library/active');
    assert.equal(res.status, 200);
    op('getPipgmActiveFolder', meta.id);
  });

  test('GET /api/v1/pipgm/library/storage → 200', async () => {
    const { res } = await pgGet('/api/v1/pipgm/library/storage');
    assert.equal(res.status, 200);
    op('getPipgmLibraryStorage', meta.id);
  });
});
