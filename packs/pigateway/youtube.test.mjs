/**
 * pigateway: YouTube / broadcast read operations (T1)
 *
 * Covers GET operations for broadcast state and YouTube quota.
 * Write operations (create/start/stop broadcast) are T3.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { pgGet, op } from './_helpers.mjs';
import { loadManifest } from '../../src/loader.mjs';

const meta = {
  id: 'pigateway.youtube',
  tier: 't1',
  touches: ['pigateway'],
  restores: false,
  needsHuman: false,
  description: 'YouTube/broadcast read: state, quota, streams, auth health',
};
register(meta);

describe('pigateway YouTube read', { skip: !shouldRun(meta) }, () => {
  test('GET /api/v1/youtube → 200', async () => {
    const { res } = await pgGet('/api/v1/youtube');
    assert.equal(res.status, 200);
    op('getYoutube', meta.id);
  });

  test('GET /api/v1/youtube/quota → 200 with counter', async () => {
    const { res } = await pgGet('/api/v1/youtube/quota');
    assert.equal(res.status, 200);
    const b = await res.json();
    assert.ok(typeof b === 'object', 'quota response must be an object');
    op('getYoutubeQuota', meta.id);
  });

  test('GET /api/v1/auth/health → 200', async () => {
    const { res } = await pgGet('/api/v1/auth/health');
    assert.equal(res.status, 200);
    op('getYoutubeAuthHealth', meta.id);
  });

  test('GET /api/v1/broadcasts → 200', async () => {
    const { res } = await pgGet('/api/v1/broadcasts');
    assert.equal(res.status, 200);
    op('getBroadcasts', meta.id);
  });

  test('GET /api/v1/broadcasts/current → 200 or 404', async () => {
    const { res } = await pgGet('/api/v1/broadcasts/current');
    assert.ok([200, 404].includes(res.status));
    op('getCurrentBroadcast', meta.id);
  });

  test('GET /api/v1/broadcasts/url → 200 or 404', async () => {
    const { res } = await pgGet('/api/v1/broadcasts/url');
    assert.ok([200, 404].includes(res.status));
    op('getBroadcastUrl', meta.id);
  });

  test('GET /api/v1/streams → 200', async () => {
    const { res } = await pgGet('/api/v1/streams');
    assert.equal(res.status, 200);
    op('getYoutubeStreams', meta.id);
  });

  test('quota does not exceed manifest ceiling', async () => {
    const { manifest } = await loadManifest();
    const ceiling = manifest?.youtube?.quota_ceiling;
    if (!ceiling) return; // no ceiling configured

    const { res } = await pgGet('/api/v1/youtube/quota');
    if (res.status !== 200) return;
    const b = await res.json();
    const used = b.used ?? b.quotaUsed ?? b.units;
    if (typeof used !== 'number') return;
    assert.ok(
      used <= ceiling,
      `YouTube quota used (${used}) exceeds manifest ceiling (${ceiling})`,
    );
  });
});
