/**
 * pigateway: voice / caption read operations (T1)
 *
 * Covers voice status, captions, config, transcripts, radio, idle-close config.
 * Write operations (start/stop capture) are T2+.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { pgGet, op } from './_helpers.mjs';

const meta = {
  id: 'pigateway.voice',
  tier: 't1',
  touches: ['pigateway'],
  restores: false,
  needsHuman: false,
  description: 'Voice/caption read: status, captions, config, transcripts, radio, idle-close',
};
register(meta);

describe('pigateway voice read', { skip: !shouldRun(meta) }, () => {
  test('GET /api/v1/voice/status → 200', async () => {
    const { res } = await pgGet('/api/v1/voice/status');
    assert.equal(res.status, 200);
    op('getVoiceStatus', meta.id);
  });

  test('GET /api/v1/voice/captions → 200', async () => {
    const { res } = await pgGet('/api/v1/voice/captions');
    assert.equal(res.status, 200);
    op('getVoiceCaptionsStatus', meta.id);
  });

  test('GET /api/v1/voice/config → 200', async () => {
    const { res } = await pgGet('/api/v1/voice/config');
    assert.equal(res.status, 200);
    op('getVoiceConfig', meta.id);
  });

  test('GET /api/v1/voice/transcripts → 200', async () => {
    const { res } = await pgGet('/api/v1/voice/transcripts');
    assert.equal(res.status, 200);
    op('getVoiceTranscripts', meta.id);
  });

  test('GET /api/v1/voice/radio → 200', async () => {
    const { res } = await pgGet('/api/v1/voice/radio');
    assert.equal(res.status, 200);
    op('getVoiceRadio', meta.id);
  });

  test('GET /api/v1/activity/idle-close → 200 with idleCloseSeconds', async () => {
    const { res } = await pgGet('/api/v1/activity/idle-close');
    assert.equal(res.status, 200);
    const b = await res.json();
    assert.ok('idleCloseSeconds' in b, `missing idleCloseSeconds in ${JSON.stringify(b)}`);
    assert.ok(typeof b.idleCloseSeconds === 'number');
    op('getPiVoiceActivityIdleClose', meta.id);
  });

  test('GET /api/v1/transcripts → 200', async () => {
    const { res } = await pgGet('/api/v1/transcripts');
    assert.equal(res.status, 200);
    op('listTranscripts', meta.id);
  });

  test('GET /api/v1/translations → 200', async () => {
    const { res } = await pgGet('/api/v1/translations');
    assert.equal(res.status, 200);
    op('listTranslations', meta.id);
  });
});
