/**
 * pigateway: agents, graphics, canva, storage, radio-relay read operations (T1)
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { pgGet, op } from './_helpers.mjs';

const meta = {
  id: 'pigateway.misc',
  tier: 't1',
  touches: ['pigateway'],
  restores: false,
  needsHuman: false,
  description: 'Misc read: agents, graphics, canva, storage, radio-relay, spatial zones',
};
register(meta);

describe('pigateway misc read', { skip: !shouldRun(meta) }, () => {
  // ─ Agents / models
  test('GET /api/v1/agents → 200', async () => {
    const { res } = await pgGet('/api/v1/agents');
    assert.equal(res.status, 200);
    op('listAgents', meta.id);
  });

  test('GET /api/v1/models → 200', async () => {
    const { res } = await pgGet('/api/v1/models');
    assert.equal(res.status, 200);
    op('listAgentModels', meta.id);
  });

  test('GET /api/v1/messages/inbox/{agentId} skips if no agents', async () => {
    const listRes = await pgGet('/api/v1/agents');
    const agents = await listRes.res.json().catch(() => []);
    if (!Array.isArray(agents) || agents.length === 0) return;
    const id = agents[0].id;
    const { res } = await pgGet(`/api/v1/messages/inbox/${id}`);
    assert.ok([200, 404].includes(res.status));
    op('getAgentInbox', meta.id);
  });

  // ─ Graphics
  test('GET /api/v1/graphics/active → 200', async () => {
    const { res } = await pgGet('/api/v1/graphics/active');
    assert.equal(res.status, 200);
    op('getGraphicsActive', meta.id);
  });

  test('GET /api/v1/graphics/assets → 200', async () => {
    const { res } = await pgGet('/api/v1/graphics/assets');
    assert.equal(res.status, 200);
    op('getGraphicsAssets', meta.id);
  });

  test('GET /api/v1/graphics/bindings → 200', async () => {
    const { res } = await pgGet('/api/v1/graphics/bindings');
    assert.equal(res.status, 200);
    op('getGraphicsBindings', meta.id);
  });

  test('GET /api/v1/graphics/templates → 200', async () => {
    const { res } = await pgGet('/api/v1/graphics/templates');
    assert.equal(res.status, 200);
    op('getGraphicsTemplates', meta.id);
  });

  test('GET /api/v1/graphics/stream/status → 200', async () => {
    const { res } = await pgGet('/api/v1/graphics/stream/status');
    assert.equal(res.status, 200);
    op('getGraphicsStreamStatus', meta.id);
  });

  // ─ Canva
  test('GET /api/v1/canva/status → 200', async () => {
    const { res } = await pgGet('/api/v1/canva/status');
    assert.equal(res.status, 200);
    op('getCanvaStatus', meta.id);
  });

  test('GET /api/v1/canva/session → 200 or 404', async () => {
    const { res } = await pgGet('/api/v1/canva/session');
    assert.ok([200, 404].includes(res.status));
    op('getCanvaSession', meta.id);
  });

  test('GET /api/v1/canva/animations → 200', async () => {
    const { res } = await pgGet('/api/v1/canva/animations');
    assert.equal(res.status, 200);
    op('listCanvaAnimations', meta.id);
  });

  // ─ Storage
  test('GET /api/v1/storage/status → 200', async () => {
    const { res } = await pgGet('/api/v1/storage/status');
    assert.equal(res.status, 200);
    op('getStorageStatus', meta.id);
  });

  test('GET /api/v1/storage/objects → 200', async () => {
    const { res } = await pgGet('/api/v1/storage/objects');
    assert.equal(res.status, 200);
    op('listStorageObjects', meta.id);
  });

  test('GET /api/v1/storage/rundowns → 200', async () => {
    const { res } = await pgGet('/api/v1/storage/rundowns');
    assert.equal(res.status, 200);
    op('listStorageRundowns', meta.id);
  });

  // ─ Radio relay
  test('GET /api/v1/radio-relay → 200', async () => {
    const { res } = await pgGet('/api/v1/radio-relay');
    assert.equal(res.status, 200);
    op('getRadioRelayConnection', meta.id);
  });

  test('GET /api/v1/radio-relay/stream → 200', async () => {
    const { res } = await pgGet('/api/v1/radio-relay/stream');
    assert.equal(res.status, 200);
    op('getRadioRelayStream', meta.id);
  });

  // ─ Spatial zones / occluders
  test('GET /api/v1/spatial/zones → 200', async () => {
    const { res } = await pgGet('/api/v1/spatial/zones');
    assert.equal(res.status, 200);
    op('listSpatialZones', meta.id);
  });

  test('GET /api/v1/spatial/occluders → 200', async () => {
    const { res } = await pgGet('/api/v1/spatial/occluders');
    assert.equal(res.status, 200);
    op('listSpatialOccluders', meta.id);
  });

  // ─ Perception extra
  test('GET /api/v1/perception/pusher → 200', async () => {
    const { res } = await pgGet('/api/v1/perception/pusher');
    assert.equal(res.status, 200);
    op('getPerceptionPusher', meta.id);
  });

  test('GET /api/v1/perception/screen-tracks → 200', async () => {
    const { res } = await pgGet('/api/v1/perception/screen-tracks');
    assert.equal(res.status, 200);
    op('getPerceptionScreenTracks', meta.id);
  });

  test('GET /api/v1/perception/telemetry/udp → 200', async () => {
    const { res } = await pgGet('/api/v1/perception/telemetry/udp');
    assert.equal(res.status, 200);
    op('getPerceptionUdpTelemetry', meta.id);
  });

  // ─ UI modules
  test('GET /api/v1/ui/modules → 200', async () => {
    const { res } = await pgGet('/api/v1/ui/modules');
    assert.equal(res.status, 200);
    op('getUiModules', meta.id);
  });
});
