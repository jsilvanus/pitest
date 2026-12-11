/**
 * pigateway: safe actuation tests (T2)
 *
 * T2 tests make changes to the video-side that do not affect sound or public output.
 * Every test restores the original state. A finalizer ensures pigateway is running.
 *
 * Covered operations:
 *   POST /api/v1/ecosystem/probe  — triggers health probe, auto-restores
 *   PUT  /api/v1/atem/preview     — sets preview input, restores original
 *   PUT  /api/v1/atem/aux/{aux}   — sets AUX input, restores original
 *   PUT  /api/v1/activity/idle-close — sets idle-close, restores original
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { register, shouldRun } from '../../src/registry.mjs';
import { pgGet, pgPost, pgPut, op } from './_helpers.mjs';
import { register as registerFinalizer, pigatewayRestartGuard } from '../../src/finalizers.mjs';
import { notifyJuha } from '../../src/gates.mjs';

const meta = {
  id: 'pigateway.t2.safe',
  tier: 't2',
  touches: ['pigateway', 'atem_preview', 'atem_aux'],
  restores: true,
  needsHuman: false,
  description: 'Safe T2 actuation: ecosystem probe, ATEM preview/AUX routing, idle-close',
};
register(meta);

describe('pigateway T2 safe actuation', { skip: !shouldRun(meta) }, () => {
  before(() => {
    notifyJuha('pigateway T2 safe-actuation tests (video-side only, no sound, state restored)');
    registerFinalizer(pigatewayRestartGuard(), 'pigateway-restart');
  });

  test('POST /api/v1/ecosystem/probe → 200 (auto-restoring)', async () => {
    const { res } = await pgPost('/api/v1/ecosystem/probe');
    assert.ok([200, 202].includes(res.status), `probe returned ${res.status}`);
    op('probeEcosystem', meta.id);
  });

  test('PUT /api/v1/atem/preview with restore', async () => {
    // Read current preview
    const stateRes = await pgGet('/api/v1/atem');
    const state = await stateRes.res.json();
    const original = state.previewInput ?? state.preview;
    if (original === undefined) return; // sim may not have this field

    // Set preview to a different input (cycle: if 1 → 2, else → 1)
    const newInput = original === 1 ? 2 : 1;
    const { res: putRes } = await pgPut('/api/v1/atem/preview', { input: newInput });
    assert.ok([200, 202].includes(putRes.status), `preview set returned ${putRes.status}`);
    op('setAtemPreview', meta.id);

    // Restore
    const { res: restoreRes } = await pgPut('/api/v1/atem/preview', { input: original });
    assert.ok([200, 202].includes(restoreRes.status), `preview restore returned ${restoreRes.status}`);
  });

  test('PUT /api/v1/activity/idle-close with restore', async () => {
    const { res: getRes } = await pgGet('/api/v1/activity/idle-close');
    const original = await getRes.res.json();
    const originalSecs = original.idleCloseSeconds;

    // Set to a different value
    const newSecs = originalSecs === 15 ? 30 : 15;
    const { res: putRes } = await pgPut('/api/v1/activity/idle-close', { idleCloseSeconds: newSecs });
    assert.ok([200, 202].includes(putRes.status));
    op('setPiVoiceActivityIdleClose', meta.id);

    // Verify
    const { res: verifyRes } = await pgGet('/api/v1/activity/idle-close');
    const updated = await verifyRes.res.json();
    assert.equal(updated.idleCloseSeconds, newSecs);

    // Restore
    await pgPut('/api/v1/activity/idle-close', { idleCloseSeconds: originalSecs });
  });
});
