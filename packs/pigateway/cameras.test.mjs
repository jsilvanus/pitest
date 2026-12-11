/**
 * pigateway: camera read operations (T1)
 *
 * Covers GET /api/v1/cameras, /api/v1/cameras/{id}, /api/v1/cameras/{id}/freed.
 * Write operations (move, preset, zoom, focus, power) are T2/T3.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { pgGet, op, svc } from './_helpers.mjs';

const meta = {
  id: 'pigateway.cameras',
  tier: 't1',
  touches: ['pigateway'],
  restores: false,
  needsHuman: false,
  description: 'Camera read: list, get state, FreeD data',
};
register(meta);

describe('pigateway cameras read', { skip: !shouldRun(meta) }, () => {
  test('GET /api/v1/cameras → 200 array', async () => {
    const { res } = await pgGet('/api/v1/cameras');
    assert.equal(res.status, 200);
    const b = await res.json();
    assert.ok(Array.isArray(b), 'cameras must be an array');
    op('listCameras', meta.id);
    svc('pigateway', meta.id);
  });

  test('GET /api/v1/cameras/{id} → 200 or 404 for first known camera', async () => {
    // Get list first to find a known camera id
    const listRes = await pgGet('/api/v1/cameras');
    const cameras = await listRes.res.json();
    if (!Array.isArray(cameras) || cameras.length === 0) return; // no cameras configured

    const id = cameras[0].id ?? cameras[0].cameraId;
    if (!id) return;
    const { res } = await pgGet(`/api/v1/cameras/${id}`);
    assert.ok([200, 404].includes(res.status), `expected 200/404, got ${res.status}`);
    if (res.status === 200) {
      const b = await res.json();
      assert.ok(typeof b === 'object' && b !== null);
    }
    op('getCamera', meta.id);
  });

  test('GET /api/v1/cameras/{id}/freed → 200 or 404', async () => {
    const listRes = await pgGet('/api/v1/cameras');
    const cameras = await listRes.res.json();
    if (!Array.isArray(cameras) || cameras.length === 0) return;
    const id = cameras[0].id ?? cameras[0].cameraId;
    if (!id) return;

    const { res } = await pgGet(`/api/v1/cameras/${id}/freed`);
    assert.ok([200, 404].includes(res.status));
    op('getCameraFreed', meta.id);
  });

  test('GET /api/v1/perception/feeds → 200', async () => {
    const { res } = await pgGet('/api/v1/perception/feeds');
    assert.equal(res.status, 200);
    op('getPerceptionFeeds', meta.id);
  });

  test('GET /api/v1/perception/tracks → 200', async () => {
    const { res } = await pgGet('/api/v1/perception/tracks');
    assert.equal(res.status, 200);
    op('getPerceptionTracks', meta.id);
  });

  test('GET /api/v1/perception/streams → 200', async () => {
    const { res } = await pgGet('/api/v1/perception/streams');
    assert.equal(res.status, 200);
    op('listPerceptionStreams', meta.id);
  });

  test('GET /api/v1/spatial → 200', async () => {
    const { res } = await pgGet('/api/v1/spatial');
    assert.equal(res.status, 200);
    op('getSpatialScene', meta.id);
  });

  test('GET /api/v1/spatial/venue → 200', async () => {
    const { res } = await pgGet('/api/v1/spatial/venue');
    assert.equal(res.status, 200);
    op('getSpatialVenue', meta.id);
  });
});
